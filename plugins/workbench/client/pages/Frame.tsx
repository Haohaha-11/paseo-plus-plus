import { useRpc } from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { inputRunRpc, type InputState } from "../../shared/input";
import { go, type View as Page } from "../nav";
import { BLOCKS } from "../palette";
import { Panel, SectionTitle, type Theme } from "../home/ui";
import { INPUT_QUERY, useInputState } from "../input/InputView";

export function BackButton({ theme, to = "home", label = "工作台" }: { theme: Theme; to?: Page; label?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`回到${label}`}
      onPress={() => go(to)}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingLeft: 8, paddingRight: 14, height: 34, borderRadius: 17, backgroundColor: theme.colors.surface2 }}
    >
      <Icon name="ChevronLeft" size={16} color={theme.colors.foreground} />
      <Text style={{ color: theme.colors.foreground, fontSize: 12.5, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

/** A sub-page: back to the workbench, a handwritten title, then the content. */
export function PageFrame({
  theme,
  en,
  quote,
  marker,
  right,
  children,
  backTo,
  backLabel,
}: {
  theme: Theme;
  en: string;
  quote: string;
  marker?: string;
  right?: ReactNode;
  children: ReactNode;
  backTo?: Page;
  backLabel?: string;
}) {
  return (
    <View style={{ gap: 20 }}>
      <BackButton theme={theme} to={backTo} label={backLabel} />
      <SectionTitle en={en} quote={quote} theme={theme} marker={marker} right={right} />
      {children}
    </View>
  );
}

function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${m} 分钟前` : m < 48 * 60 ? `${Math.round(m / 60)} 小时前` : `${Math.round(m / 1440)} 天前`;
}

/** Shared shell for the three input pages: state, the "run now" button, warnings and the footer. */
export function InputPage({
  theme,
  en,
  quote,
  marker,
  task,
  runLabel,
  briefDate,
  extra,
  children,
}: {
  theme: Theme;
  en: string;
  quote: string;
  marker: string;
  task: "brief" | "ielts" | "music";
  runLabel: string;
  briefDate?: string;
  extra?: ReactNode | ((state: InputState | undefined, run: (task: "brief" | "ielts" | "music" | "projects") => void, busy: boolean) => ReactNode);
  children: (state: InputState, refresh: () => void) => ReactNode;
}) {
  const query = useInputState(briefDate);
  const queryClient = useQueryClient();
  const run = useRpc(inputRunRpc);
  const toast = useToast();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: INPUT_QUERY });
  const start = useMutation({
    mutationFn: run,
    onSuccess(r) {
      toast.show(r.message, { variant: r.ok ? "success" : "error" });
      refresh();
    },
  });
  const state = query.data;
  const busy = Boolean(state?.running) || start.isPending;
  return (
    <PageFrame
      theme={theme}
      en={en}
      quote={quote}
      marker={marker}
      right={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {typeof extra === "function" ? extra(state, (t) => start.mutate({ task: t }), busy) : extra}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => start.mutate({ task })}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingHorizontal: 14, height: 34, opacity: busy ? 0.6 : 1 }}
          >
            <Icon name="RefreshCw" size={13} color={BLOCKS.lemon.ink} />
            <Text style={{ color: BLOCKS.lemon.ink, fontSize: 12, fontWeight: "700" }}>{state?.running ? `运行中：${state.running}` : start.isPending ? "启动中" : runLabel}</Text>
          </Pressable>
        </View>
      }
    >
      {query.isLoading ? <Text style={{ color: theme.colors.foregroundMuted }}>读取中…</Text> : null}
      {query.error ? <Text style={{ color: theme.colors.statusDanger }}>{String(query.error)}</Text> : null}
      {state && !state.keyFound ? (
        <Panel theme={theme} style={{ borderColor: theme.colors.statusWarning }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 14 }}>没有可用的 API Key，自动更新暂停。点右上角齿轮进设置填一个。</Text>
        </Panel>
      ) : null}
      {state?.lastError ? <Text style={{ color: theme.colors.statusWarning, fontSize: 12 }}>最近一次出错：{state.lastError}</Text> : null}
      {state ? children(state, refresh) : null}
      {state ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>
          数据在 {state.folder} · {state.autoUpdate ? "自动更新开" : "自动更新关"}
          {state.log[0] ? ` · 上次运行 ${ago(state.log[0].at)}（${state.log[0].task}${state.log[0].ok ? "" : "，失败"}）` : ""}
        </Text>
      ) : null}
    </PageFrame>
  );
}
