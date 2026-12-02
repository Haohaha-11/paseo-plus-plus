import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { projectsRpc, type FeishuProject, type ProjectSection } from "../../shared/contracts";
import { BLOCKS } from "../palette";
import { Panel, type Theme } from "./ui";

const QUERY = ["haoceanlab", "projects"] as const;

export function useProjects() {
  const read = useRpc(projectsRpc);
  return useQuery({ queryKey: QUERY, queryFn: () => read({}), refetchInterval: 10 * 60_000 });
}

function ago(iso: string) {
  if (!iso) return "还没同步";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "刚刚同步";
  if (m < 60) return `${m} 分钟前同步`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} 小时前同步` : `${Math.round(h / 24)} 天前同步`;
}

/** "11.25理一下" → 1125, for picking the newest section whatever order the page uses. */
function sectionKey(s: ProjectSection) {
  const m = s.title.match(/(\d{1,2})[.\-/月](\d{1,2})/);
  return m ? Number(m[1]) * 100 + Number(m[2]) : -1;
}

function blockFor(stars: number) {
  if (stars >= 4) return BLOCKS.tangerine;
  if (stars === 3) return BLOCKS.lilac;
  if (stars === 2) return BLOCKS.mint;
  return null;
}

function ProjectCard({ p, theme }: { p: FeishuProject; theme: Theme }) {
  const b = p.done ? null : blockFor(p.stars);
  const ink = b?.ink ?? theme.colors.foreground;
  const muted = b?.muted ?? theme.colors.foregroundMuted;
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: "31%",
        minWidth: 230,
        backgroundColor: b?.bg ?? theme.colors.surface1,
        borderRadius: 24,
        borderWidth: b ? 0 : 1,
        borderColor: theme.colors.border,
        padding: 18,
        gap: 10,
        opacity: p.done ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ color: ink, fontSize: 15, letterSpacing: 1 }}>{"★".repeat(p.stars) || "·"}</Text>
        <View style={{ flex: 1 }} />
        {p.done ? <Icon name="CircleCheck" size={16} color={theme.colors.statusSuccess} /> : null}
      </View>
      <Text style={{ color: ink, fontSize: 17, fontWeight: "700", lineHeight: 24, textDecorationLine: p.done ? "line-through" : "none" }}>{p.name}</Text>
      {p.notes.map((n, i) => (
        <Text key={i} style={{ color: muted, fontSize: 12.5, lineHeight: 18 }}>
          {n}
        </Text>
      ))}
    </View>
  );
}

/** Header controls for the Projects section title: sync time, refresh, edit in Feishu. */
export function ProjectsTitleRight({ theme }: { theme: Theme }) {
  const q = useProjects();
  const read = useRpc(projectsRpc);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const data = q.data?.ok ? q.data : null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="从飞书重新同步项目"
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          try {
            queryClient.setQueryData(QUERY, await read({ refresh: true }));
          } finally {
            setBusy(false);
          }
        }}
        style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
      >
        <Icon name="RefreshCw" size={12} color={theme.colors.foregroundMuted} />
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{busy ? "同步中" : data ? ago(data.syncedAt) : "同步"}</Text>
      </Pressable>
      {data?.url ? (
        <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(data.url)} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Text style={{ color: theme.colors.accent, fontSize: 12.5, fontWeight: "600" }}>在飞书编辑</Text>
          <Icon name="ArrowUpRight" size={13} color={theme.colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** 《我的Projects》: the newest section as priority-coloured cards, older sections folded below. */
export function ProjectsSection({ theme }: { theme: Theme }) {
  const q = useProjects();
  const [showOld, setShowOld] = useState(false);
  const data = q.data?.ok ? q.data : null;
  if (q.isLoading) return <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, paddingHorizontal: 4 }}>从飞书读取《我的Projects》…</Text>;
  if (q.data && !q.data.ok) return <Text style={{ color: theme.colors.statusDanger, fontSize: 13, paddingHorizontal: 4 }}>{q.data.message}</Text>;
  if (!data) return null;
  const sections = [...data.sections];
  const latestIdx = sections.reduce((best, s, i) => (sectionKey(s) > sectionKey(sections[best]) ? i : best), 0);
  const latest = sections[latestIdx];
  const older = sections.filter((_, i) => i !== latestIdx);
  const items = latest ? [...latest.items].sort((a, b) => Number(a.done) - Number(b.done) || b.stars - a.stars) : [];
  return (
    <View style={{ gap: 12 }}>
      {data.error ? <Text style={{ color: theme.colors.statusWarning, fontSize: 12, paddingHorizontal: 4 }}>这次没同步上，显示的是上一份：{data.error}</Text> : null}
      {latest ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, paddingHorizontal: 4 }}>
          {latest.title} · {items.filter((p) => !p.done).length} 个在做{items.some((p) => p.done) ? ` · ${items.filter((p) => p.done).length} 个完成` : ""}
        </Text>
      ) : (
        <Panel theme={theme}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>文档里还没有项目清单。在飞书里按「### 日期」+ 勾选清单写，⭐ 表示优先级。</Text>
        </Panel>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        {items.map((p, i) => (
          <ProjectCard key={`${p.name}-${i}`} p={p} theme={theme} />
        ))}
      </View>
      {latest?.notes.length ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, lineHeight: 19, paddingHorizontal: 4 }}>{latest.notes.join("\n")}</Text> : null}
      {older.length ? (
        <Panel theme={theme} style={{ paddingVertical: 14, gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showOld }} onPress={() => setShowOld((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 13.5, fontWeight: "600" }}>之前的整理 {older.length}</Text>
            <Icon name={showOld ? "ChevronUp" : "ChevronDown"} size={15} color={theme.colors.foregroundMuted} />
          </Pressable>
          {showOld
            ? older.map((s) => (
                <View key={s.title} style={{ gap: 4, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 8 }}>
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "700" }}>{s.title}</Text>
                  {s.items.map((p, i) => (
                    <Text key={i} style={{ color: p.done ? theme.colors.foregroundMuted : theme.colors.foreground, fontSize: 13, textDecorationLine: p.done ? "line-through" : "none" }}>
                      {"★".repeat(p.stars)} {p.name}
                    </Text>
                  ))}
                </View>
              ))
            : null}
        </Panel>
      ) : null}
    </View>
  );
}
