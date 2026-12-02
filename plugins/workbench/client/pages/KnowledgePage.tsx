import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { kbDocRpc, kbTreeRpc } from "../../shared/contracts";
import { BLOCKS } from "../palette";
import { useKbTree } from "../home/Distill";
import { HtmlView } from "../home/HtmlView";
import { Panel, type Theme } from "../home/ui";
import { PageFrame } from "./Frame";

/** Reads 《我的知识库》 (Feishu wiki) inside the app: page tree on the left, the page on the right. */
export function KnowledgePage({ theme, compact }: { theme: Theme; compact: boolean }) {
  const tree = useKbTree();
  const readDoc = useRpc(kbDocRpc);
  const readTree = useRpc(kbTreeRpc);
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState("");
  const [filter, setFilter] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const data = tree.data?.ok ? tree.data : null;
  const nodes = data?.nodes ?? [];
  const token = selected || nodes[0]?.token || "";
  const doc = useQuery({ queryKey: ["haoceanlab", "kb-doc", token], queryFn: () => readDoc({ token }), enabled: Boolean(token), staleTime: 10 * 60_000 });
  const page = doc.data?.ok ? doc.data : null;
  const shown = filter.trim() ? nodes.filter((n) => n.title.toLowerCase().includes(filter.trim().toLowerCase())) : nodes;

  async function refresh() {
    setRefreshing(true);
    try {
      queryClient.setQueryData(["haoceanlab", "kb-tree"], await readTree({ refresh: true }));
      if (token) queryClient.setQueryData(["haoceanlab", "kb-doc", token], await readDoc({ token, refresh: true }));
    } finally {
      setRefreshing(false);
    }
  }

  const list = (
    <Panel theme={theme} style={{ width: compact ? undefined : 300, padding: 14, gap: 8 }}>
      <TextInput
        value={filter}
        onChangeText={setFilter}
        placeholder="搜索标题"
        placeholderTextColor={theme.colors.foregroundMuted}
        style={{ color: theme.colors.foreground, fontSize: 13, backgroundColor: theme.colors.surface0, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 10, paddingVertical: 8 }}
      />
      {tree.isLoading ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, padding: 6 }}>读取飞书知识库…</Text> : null}
      {tree.data && !tree.data.ok ? <Text style={{ color: theme.colors.statusDanger, fontSize: 12.5, padding: 6 }}>{tree.data.message}</Text> : null}
      {shown.map((n) => {
        const active = n.token === token;
        return (
          <Pressable
            key={n.token}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => setSelected(n.token)}
            style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 8, paddingRight: 8, paddingLeft: 8 + (filter ? 0 : n.depth * 14), borderRadius: 10, backgroundColor: active ? BLOCKS.mint.bg : "transparent" }}
          >
            <Icon name={n.depth === 0 ? "Library" : n.hasChild ? "FolderOpen" : "FileText"} size={15} color={active ? BLOCKS.mint.ink : theme.colors.foregroundMuted} />
            <Text numberOfLines={2} style={{ flex: 1, color: active ? BLOCKS.mint.ink : theme.colors.foreground, fontSize: 13, fontWeight: active || n.depth === 0 ? "700" : "500", lineHeight: 18 }}>
              {n.title}
            </Text>
          </Pressable>
        );
      })}
    </Panel>
  );

  const reader = (
    <Panel theme={theme} style={{ flex: 1, padding: compact ? 18 : 32, gap: 14, minHeight: 480 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: compact ? 22 : 28, fontWeight: "700", lineHeight: compact ? 30 : 36 }}>
          {page?.title ?? nodes.find((n) => n.token === token)?.title ?? ""}
        </Text>
        {page?.url ? (
          <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(page.url)} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: theme.colors.surface2 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "600" }}>在飞书编辑</Text>
            <Icon name="ArrowUpRight" size={13} color={theme.colors.foreground} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ height: 1, backgroundColor: theme.colors.border }} />
      {doc.isLoading ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>从飞书读取这一页…</Text> : null}
      {doc.data && !doc.data.ok ? <Text style={{ color: theme.colors.statusDanger, fontSize: 13 }}>{doc.data.message}</Text> : null}
      {page ? <HtmlView html={page.html} fallback={page.title} /> : null}
    </Panel>
  );

  return (
    <PageFrame
      theme={theme}
      en="Knowledge"
      quote="温故而知新，可以为师矣"
      marker={BLOCKS.mint.bg}
      right={
        <Pressable accessibilityRole="button" disabled={refreshing} onPress={() => void refresh()} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: theme.colors.surface2, opacity: refreshing ? 0.6 : 1 }}>
          <Icon name="RefreshCw" size={13} color={theme.colors.foreground} />
          <Text style={{ color: theme.colors.foreground, fontSize: 12.5, fontWeight: "600" }}>{refreshing ? "同步中" : "从飞书同步"}</Text>
        </Pressable>
      }
    >
      <View style={{ flexDirection: compact ? "column" : "row", gap: 16, alignItems: "flex-start" }}>
        {list}
        {reader}
      </View>
    </PageFrame>
  );
}
