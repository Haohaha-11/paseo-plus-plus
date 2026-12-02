import { useSettings, type PluginClientContext, type PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef } from "react";
import { captureRpc, connectionSettings, quickMoneyRpc } from "./shared/contracts";
import { HaoScreen } from "./client/HaoScreen";
import { SettingsScreen } from "./client/SettingsScreen";
import { setFlash, useFlash } from "./client/flash";
import { setOpener, VIEW_TITLES, viewOf } from "./client/nav";
import {
  attachSidebarContextMenu,
  consumeNewWindowHandoff,
  onFirstUserInteraction,
  openWebPath,
  openWorkbenchInNewWindow,
} from "./client/web";

const TITLE = "我的工作台";

function WorkbenchItem({ theme, currentScreen, openScreen }: PluginSidebarItemProps) {
  const flash = useFlash();
  const toast = useToast();
  const settings = useSettings(connectionSettings);
  const baseUrl = settings.status === "ready" ? settings.values.baseUrl : "";

  const themeRef = useRef(theme);
  themeRef.current = theme;
  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const openScreenRef = useRef(openScreen);
  openScreenRef.current = openScreen;
  const currentScreenRef = useRef(currentScreen);
  currentScreenRef.current = currentScreen;
  const toastRef = useRef(toast);
  toastRef.current = toast;

  // If this Paseo window was just spawned via "在新窗口打开", navigate straight into 我的工作台.
  useEffect(() => {
    const handoff = consumeNewWindowHandoff();
    if (!handoff) return;

    const navigate = () => {
      openScreenRef.current({ screenId: handoff.screenId, params: handoff.params });
    };
    navigate();

    // Guard against Paseo's initial index route redirect firing right after sidebar mount.
    let userActed = false;
    const stopInteractionWatch = onFirstUserInteraction(() => {
      userActed = true;
    });
    const timers = [200, 650].map((ms) =>
      setTimeout(() => {
        if (!userActed && currentScreenRef.current?.screenId !== handoff.screenId) {
          navigate();
        }
      }, ms),
    );
    return () => {
      stopInteractionWatch();
      for (const timer of timers) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    return attachSidebarContextMenu({
      getThemeColors: () => ({
        surface1: themeRef.current.colors.surface1,
        surface2: themeRef.current.colors.surface2,
        border: themeRef.current.colors.border,
        foreground: themeRef.current.colors.foreground,
        foregroundMuted: themeRef.current.colors.foregroundMuted,
      }),
      getBaseUrl: () => baseUrlRef.current,
      onOpenHere: () => openScreenRef.current({ screenId: "home" }),
      onOpenNewWindow: () => {
        void openWorkbenchInNewWindow().then((ok) => {
          if (!ok) toastRef.current.error("无法打开新窗口");
        });
      },
      onOpenInBrowser: (url) => openWebPath(url, "/"),
    });
  }, []);

  return (
    <SidebarRow
      icon="Waves"
      label={flash ? `${flash.ok ? "✓" : "✗"} ${flash.text}` : TITLE}
      active={currentScreen?.screenId === "home"}
      onPress={() => openScreen({ screenId: "home" })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  // Lets the screen move between its own pages (brief, IELTS, music, settings) inside Paseo.
  setOpener((input) => client.openScreen(input));
  const cleanups = [
    client.addScreen({ id: "home", title: (params) => VIEW_TITLES[viewOf(params)], Component: HaoScreen }),
    client.addSidebarHeaderItem({ id: "home", title: TITLE, Component: WorkbenchItem }),
    client.addSettingsScreen({ id: "connection", title: "Haoceanlab", icon: "Waves", Component: SettingsScreen }),
    client.addCommandCenterItem({
      id: "open",
      title: "打开 我的工作台",
      icon: "Waves",
      keywords: ["haoceanlab", "工作台", "日记", "记账", "理财"],
      context: "global",
      onSelect({ openScreen }) {
        openScreen({ screenId: "home" });
      },
    }),
    client.addCommandCenterItem({
      id: "open-new-window",
      title: "在新窗口打开 我的工作台",
      icon: "Waves",
      keywords: ["haoceanlab", "工作台", "新窗口", "new window", "window"],
      context: "global",
      onSelect() {
        void openWorkbenchInNewWindow();
      },
    }),
  ];

  const money = (type: "expense" | "income", name: string, description: string, hint: string) =>
    client.addSlashCommand({
      name,
      description,
      argumentHint: hint,
      context: "workspace",
      async onSubmit({ args, rpc }) {
        if (!args.trim()) throw new Error(`用法：/${name} ${hint}`);
        const res = await rpc(quickMoneyRpc, { type, text: args.trim() });
        setFlash(res.message, res.ok);
        if (!res.ok) throw new Error(res.message);
      },
    });

  const capture = (mode: "diary" | "distill", name: string, description: string) =>
    client.addSlashCommand({
      name,
      description,
      argumentHint: mode === "diary" ? "今天的一个想法" : "论文 / 链接 / 线索",
      context: "workspace",
      async onSubmit({ args, rpc }) {
        if (!args.trim()) throw new Error(`/${name} 后面要跟内容`);
        const res = await rpc(captureRpc, { mode, text: args.trim() });
        setFlash(res.message, res.ok);
        if (!res.ok) throw new Error(res.message);
      },
    });

  cleanups.push(
    money("expense", "spend", "我的工作台：记一笔支出（不会发给 agent）", "38 午饭 微信"),
    money("income", "income", "我的工作台：记一笔收入（不会发给 agent）", "2500 生活费 银行卡"),
    capture("diary", "note", "我的工作台：闪记进日记（不会发给 agent）"),
    capture("distill", "clue", "我的工作台：一条线索进蒸馏（不会发给 agent）")
  );

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
