import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { blogListRpc, type BlogDraftMeta, type BlogPost } from "../../shared/contracts";
import { go } from "../nav";
import { BLOCKS } from "../palette";
import { Panel, type Theme } from "./ui";

export const BLOG_QUERY = ["haoceanlab", "blog"] as const;

export function useBlogList() {
  const read = useRpc(blogListRpc);
  return useQuery({ queryKey: BLOG_QUERY, queryFn: () => read({}), refetchInterval: (q) => (q.state.data?.ok && q.state.data.deploy?.status !== "completed" ? 10_000 : 5 * 60_000) });
}

export function ago(iso: string) {
  if (!iso) return "";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} 小时前` : `${Math.round(h / 24)} 天前`;
}

export function DeployBadge({ deploy, theme }: { deploy: { status: string; conclusion: string; url: string; at: string } | null; theme: Theme }) {
  if (!deploy) return null;
  const running = deploy.status !== "completed";
  const ok = deploy.conclusion === "success";
  const color = running ? theme.colors.statusWarning : ok ? theme.colors.statusSuccess : theme.colors.statusDanger;
  return (
    <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(deploy.url)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{running ? "网站正在部署…" : ok ? `网站 ${ago(deploy.at)}部署成功` : "上次部署失败，点开看日志"}</Text>
    </Pressable>
  );
}

export function DraftRow({ d, theme }: { d: BlogDraftMeta; theme: Theme }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`继续写：${d.title || "无标题"}`} onPress={() => go("blog-edit", { id: d.id })} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
      <Icon name="PencilLine" size={15} color={BLOCKS.tangerine.bg} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: 14, fontWeight: "600" }}>
          {d.title || "无标题草稿"}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>
          {d.sourceFile ? "修改已发布文章 · " : ""}
          {d.words} 字 · {ago(d.updatedAt)}保存
        </Text>
      </View>
      <Icon name="ChevronRight" size={15} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

export function PostRow({ p, theme, showSummary }: { p: BlogPost; theme: Theme; showSummary?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
      <Text style={{ width: 46, color: theme.colors.foregroundMuted, fontSize: 12, marginTop: 2 }}>{p.date.slice(5).replace("-", "/")}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`修改：${p.title}`} onPress={() => go("blog-edit", { id: p.id })} style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={showSummary ? 2 : 1} style={{ color: theme.colors.foreground, fontSize: 14, fontWeight: "600" }}>
          {p.title}
        </Text>
        {showSummary && p.summary ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, lineHeight: 18 }}>{p.summary}</Text> : null}
        {showSummary && p.tags.length ? <Text style={{ color: theme.colors.accent, fontSize: 11.5 }}>{p.tags.map((t) => `#${t}`).join("  ")}</Text> : null}
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel={`在网站上打开：${p.title}`} hitSlop={8} onPress={() => void openExternalUrl(p.url)}>
        <Icon name="ArrowUpRight" size={15} color={theme.colors.foregroundMuted} />
      </Pressable>
    </View>
  );
}

/** Home page section: drafts on the left (with a big "write" button), published posts on the right. */
export function BlogSection({ theme, compact }: { theme: Theme; compact: boolean }) {
  const list = useBlogList();
  const data = list.data?.ok ? list.data : null;
  return (
    <View style={{ flexDirection: compact ? "column" : "row", gap: 16 }}>
      <Panel theme={theme} style={{ flex: 1, gap: 6 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="写一篇新文章"
          onPress={() => go("blog-edit")}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: BLOCKS.lemon.bg, borderRadius: 18, padding: 16, marginBottom: 8 }}
        >
          <Icon name="PenLine" size={18} color={BLOCKS.lemon.ink} />
          <Text style={{ flex: 1, color: BLOCKS.lemon.ink, fontSize: 15, fontWeight: "700" }}>写一篇</Text>
          <Icon name="ArrowRight" size={16} color={BLOCKS.lemon.ink} />
        </Pressable>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>草稿 {data?.drafts.length ?? ""}</Text>
        {data?.drafts.slice(0, 3).map((d) => <DraftRow key={d.id} d={d} theme={theme} />)}
        {data && data.drafts.length === 0 ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, paddingVertical: 6 }}>没有草稿。草稿只存在工作台里，不会公开。</Text> : null}
      </Panel>
      <Panel theme={theme} style={{ flex: 1.3, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
          <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>已发布 {data?.posts.length ?? ""}</Text>
          <Pressable accessibilityRole="button" onPress={() => go("blog")} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text style={{ color: theme.colors.accent, fontSize: 12.5, fontWeight: "600" }}>全部文章</Text>
            <Icon name="ArrowRight" size={13} color={theme.colors.accent} />
          </Pressable>
        </View>
        {list.isLoading ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>读取博客…</Text> : null}
        {list.data && !list.data.ok ? <Text style={{ color: theme.colors.statusDanger, fontSize: 12.5 }}>{list.data.message}</Text> : null}
        {data?.posts.slice(0, 4).map((p) => <PostRow key={p.id} p={p} theme={theme} />)}
        <View style={{ marginTop: 8 }}>{data ? <DeployBadge deploy={data.deploy} theme={theme} /> : null}</View>
      </Panel>
    </View>
  );
}
