import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { socialAccountRpc, type Overview } from "../../shared/contracts";
import { BLOCKS } from "../palette";
import { Display, Panel, type Theme } from "./ui";

type Platform = Overview["home"]["social"]["platforms"][number];

/** Badge colours and how each platform's numbers can reach the workbench. */
export const PLATFORM_META: Record<string, { badge: string; bg: string; fg: string; how: string; handleHint: string }> = {
  github: { badge: "GH", bg: "#24292F", fg: "#fff", how: "每 6 小时自动同步", handleHint: "@用户名" },
  x: { badge: "X", bg: "#0F1419", fg: "#fff", how: "填 handle 后每 6 小时自动同步", handleHint: "@handle" },
  wechat: { badge: "公", bg: "#07C160", fg: "#fff", how: "公众号后台看了手动填", handleHint: "公众号名称" },
  xiaohongshu: { badge: "红", bg: "#FF2442", fg: "#fff", how: "手动填 · 以后用浏览器读", handleHint: "小红书号" },
  zhihu: { badge: "知", bg: "#0066FF", fg: "#fff", how: "填主页链接后每 6 小时自动同步（要有 1 条公开想法）", handleHint: "主页链接里 /people/ 后面那段" },
  bilibili: { badge: "B", bg: "#FB7299", fg: "#fff", how: "填 UID 或空间链接后每 6 小时自动同步", handleHint: "UID（空间链接里的数字）" },
};

const meta = (id: string) => PLATFORM_META[id] ?? { badge: id.slice(0, 1).toUpperCase(), bg: "#6B6553", fg: "#fff", how: "手动填", handleHint: "账号" };

function Spark({ history, color }: { history: Platform["history"]; color: string }) {
  const counts = history.map((h) => h.count);
  const max = Math.max(...counts);
  const min = Math.min(...counts);
  if (counts.length < 2 || max === min) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 22 }}>
      {counts.slice(-14).map((c, i) => (
        <View key={i} style={{ width: 4, borderRadius: 2, backgroundColor: color, height: max === min ? 8 : 4 + ((c - min) / (max - min)) * 18, opacity: 0.75 }} />
      ))}
    </View>
  );
}

export function AccountForm({ platform, theme, onSaved }: { platform: Platform; theme: Theme; onSaved?: () => void }) {
  const rpc = useRpc(socialAccountRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  const m = meta(platform.id);
  const [handle, setHandle] = useState(platform.handle.startsWith("待填写") ? "" : platform.handle);
  const [url, setUrl] = useState(platform.profileUrl);
  const [count, setCount] = useState(platform.followers ? String(platform.followers) : "");
  const save = useMutation({
    mutationFn: () => {
      const n = Number(count.replace(/[,，\s]/g, ""));
      return rpc({ id: platform.id, handle: handle.trim(), profileUrl: url.trim(), ...(count.trim() && Number.isFinite(n) ? { followers: n } : {}) });
    },
    onSuccess(res) {
      toast.show(res.message, { variant: res.ok ? "success" : "error" });
      if (res.ok) {
        void queryClient.invalidateQueries({ queryKey: ["haoceanlab", "overview"] });
        onSaved?.();
      }
    },
  });
  const input = (value: string, set: (v: string) => void, placeholder: string, label: string) => (
    <View style={{ gap: 4 }}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5, fontWeight: "700" }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.foregroundMuted}
        style={{ color: theme.colors.foreground, fontSize: 13.5, backgroundColor: theme.colors.surface0, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, paddingVertical: 9 }}
      />
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      {input(handle, setHandle, m.handleHint, "账号")}
      {input(url, setUrl, "https://…", "主页链接")}
      {platform.id !== "github" ? input(count, setCount, "现在的粉丝数（手动）", "粉丝数") : null}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Pressable accessibilityRole="button" disabled={save.isPending} onPress={() => save.mutate()} style={{ backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingHorizontal: 18, height: 36, justifyContent: "center" }}>
          <Text style={{ color: BLOCKS.lemon.ink, fontSize: 12.5, fontWeight: "700" }}>{save.isPending ? "保存中" : "保存"}</Text>
        </Pressable>
        <Text style={{ flex: 1, color: theme.colors.foregroundMuted, fontSize: 11.5 }}>{m.how}</Text>
      </View>
    </View>
  );
}

function PlatformTile({ p, theme, compact, onPress }: { p: Platform; theme: Theme; compact: boolean; onPress: () => void }) {
  const m = meta(p.id);
  const pending = !p.connected;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}：${pending ? "待接入" : `${p.followers} 粉丝`}`} onPress={onPress} style={{ flexGrow: 1, flexBasis: compact ? "46%" : "31%", minWidth: 170 }}>
      <View style={{ backgroundColor: theme.colors.surface1, borderRadius: 22, borderWidth: 1, borderColor: theme.colors.border, borderStyle: pending ? "dashed" : "solid", padding: 16, gap: 10, minHeight: 132 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: m.bg, alignItems: "center", justifyContent: "center", opacity: pending ? 0.55 : 1 }}>
            <Text style={{ color: m.fg, fontSize: 12.5, fontWeight: "800" }}>{m.badge}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 13.5, fontWeight: "700" }}>{p.name}</Text>
            <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              {pending ? "待接入" : p.handle}
            </Text>
          </View>
          {p.profileUrl ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`打开 ${p.name} 主页`} hitSlop={8} onPress={() => void openExternalUrl(p.profileUrl)}>
              <Icon name="ArrowUpRight" size={15} color={theme.colors.foregroundMuted} />
            </Pressable>
          ) : null}
        </View>
        {pending ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>{m.how}。点这里填账号。</Text>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
            <View>
              <Display size={30} color={theme.colors.foreground} weight="400">
                {p.followers.toLocaleString("zh-CN")}
              </Display>
              <Text style={{ color: p.delta7d > 0 ? theme.colors.statusSuccess : theme.colors.foregroundMuted, fontSize: 11 }}>
                粉丝 · 7 天 {p.delta7d >= 0 ? "+" : ""}
                {p.delta7d}
              </Text>
            </View>
            <Spark history={p.history} color={m.bg} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

export function SocialSection({ data, theme, compact }: { data: Overview; theme: Theme; compact: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const platforms = data.home.social.platforms;
  const current = platforms.find((p) => p.id === editing);
  const total = platforms.reduce((s, p) => s + p.followers, 0);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {platforms.map((p) => (
          <PlatformTile key={p.id || p.name} p={p} theme={theme} compact={compact} onPress={() => setEditing(p.id)} />
        ))}
      </View>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5, paddingHorizontal: 4 }}>
        合计 {total} 粉丝 · {platforms.filter((p) => p.connected).length}/{platforms.length} 个平台已接入 · {data.home.social.posts} 篇内容在选题池
      </Text>
      {current ? (
        <Modal title={`${current.name} 账号`} open onOpenChange={(v) => !v && setEditing(null)}>
          <Modal.Content style={{ backgroundColor: theme.colors.surface1 }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, lineHeight: 18 }}>{current.role}</Text>
            <AccountForm platform={current} theme={theme} onSaved={() => setEditing(null)} />
          </Modal.Content>
        </Modal>
      ) : null}
    </View>
  );
}

export function ProjectsPlaceholder({ theme }: { theme: Theme }) {
  return (
    <Panel theme={theme} style={{ borderStyle: "dashed", backgroundColor: "transparent", alignItems: "center", paddingVertical: 34, gap: 6 }}>
      <Icon name="Compass" size={22} color={theme.colors.foregroundMuted} />
      <Text style={{ color: theme.colors.foreground, fontSize: 14.5, fontWeight: "600" }}>项目区留给你来定</Text>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5 }}>已经不再绑定 GitHub 仓库列表</Text>
    </Panel>
  );
}
