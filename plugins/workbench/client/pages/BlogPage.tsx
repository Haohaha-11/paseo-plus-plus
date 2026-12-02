import { useRpc } from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { blogActionRpc } from "../../shared/contracts";
import { go } from "../nav";
import { BLOCKS } from "../palette";
import { BLOG_QUERY, DeployBadge, DraftRow, PostRow, useBlogList } from "../home/Blog";
import { Panel, type Theme } from "../home/ui";
import { PageFrame } from "./Frame";

export function BlogPage({ theme, compact }: { theme: Theme; compact: boolean }) {
  const list = useBlogList();
  const data = list.data?.ok ? list.data : null;
  const action = useRpc(blogActionRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  const remove = useMutation({
    mutationFn: (id: string) => action({ action: "delete", id }),
    onSuccess(r) {
      toast.show(r.message, { variant: r.ok ? "success" : "error" });
      void queryClient.invalidateQueries({ queryKey: BLOG_QUERY });
    },
  });
  return (
    <PageFrame
      theme={theme}
      en="Blog"
      quote="文章千古事，得失寸心知"
      marker={BLOCKS.lemon.bg}
      right={
        <Pressable accessibilityRole="button" onPress={() => go("blog-edit")} style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingHorizontal: 16, height: 36 }}>
          <Icon name="PenLine" size={14} color={BLOCKS.lemon.ink} />
          <Text style={{ color: BLOCKS.lemon.ink, fontSize: 12.5, fontWeight: "700" }}>写新文章</Text>
        </Pressable>
      }
    >
      {list.isLoading ? <Text style={{ color: theme.colors.foregroundMuted }}>读取博客…</Text> : null}
      {list.data && !list.data.ok ? <Text style={{ color: theme.colors.statusDanger }}>{list.data.message}</Text> : null}
      {data ? (
        <View style={{ flexDirection: compact ? "column" : "row", gap: 16, alignItems: "flex-start" }}>
          <Panel theme={theme} style={{ flex: 1, gap: 4, alignSelf: "stretch" }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "700", marginBottom: 4 }}>草稿 {data.drafts.length}</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, marginBottom: 6 }}>只存在工作台里；点「发布」才会推到个人主页。</Text>
            {data.drafts.map((d) => (
              <View key={d.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ flex: 1 }}>
                  <DraftRow d={d} theme={theme} />
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`删除草稿：${d.title || "无标题"}`} hitSlop={6} onPress={() => remove.mutate(d.id)}>
                  <Icon name="Trash2" size={15} color={theme.colors.foregroundMuted} />
                </Pressable>
              </View>
            ))}
            {data.drafts.length === 0 ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>没有草稿。</Text> : null}
          </Panel>
          <Panel theme={theme} style={{ flex: 1.6, gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
              <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>已发布 {data.posts.length}</Text>
              <DeployBadge deploy={data.deploy} theme={theme} />
            </View>
            {data.posts.map((p) => (
              <PostRow key={p.id} p={p} theme={theme} showSummary />
            ))}
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5, marginTop: 8 }}>点标题修改，修改同样先存成草稿，再发布覆盖原文。</Text>
          </Panel>
        </View>
      ) : null}
    </PageFrame>
  );
}
