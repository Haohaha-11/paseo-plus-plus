import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { READING_STATUSES, inputRunRpc, readingActionRpc, readingImportXhsRpc, readingListRpc, type ReadingEntry, type ReadingPlatform, type ReadingStatus } from "../../shared/input";
import { go } from "../nav";
import { BLOCKS } from "../palette";
import { Panel, type Theme } from "../home/ui";
import { Thumb } from "./Thumb";

export const READING: Record<Exclude<ReadingPlatform, "other">, { name: string; badge: string; brand: string; bg: string; ink: string; muted: string; hint: string }> = {
  wechat: { name: "公众号", badge: "公", brand: "#07C160", bg: "#DDF4E6", ink: "#0B4D2B", muted: "rgba(11,77,43,0.62)", hint: "文章能自动抓标题和摘要" },
  xhs: { name: "小红书", badge: "红", brand: "#FF2442", bg: "#FFE2E6", ink: "#7A0E1E", muted: "rgba(122,14,30,0.62)", hint: "粘贴分享文本就行，标题抓不到就自己补" },
  zhihu: { name: "知乎", badge: "知", brand: "#0066FF", bg: "#DDE9FF", ink: "#0B377E", muted: "rgba(11,55,126,0.62)", hint: "知乎要登录才能读内容，记下链接和学到的一句" },
};
const PLATFORMS = ["wechat", "xhs", "zhihu"] as const;

const QUERY = ["haoceanlab", "reading"] as const;

export function useReading() {
  const read = useRpc(readingListRpc);
  return useQuery({ queryKey: QUERY, queryFn: () => read({}), refetchInterval: 5 * 60_000 });
}

/** Synced subscriptions still unread and imported favourites are not "today's reading". */
export function countsAsRead(e: ReadingEntry) {
  if (e.source === "xhs-fav") return false;
  if (e.source === "weread" && e.status === "待读") return false;
  return true;
}

function weekStart(today: string) {
  const [y, m, d] = today.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/** Home: one card per platform with today's count and the latest thing read. */
export function ReadingCards({ compact }: { compact: boolean }) {
  const { data } = useReading();
  const entries = data?.entries ?? [];
  const today = data?.today ?? "";
  const monday = today ? weekStart(today) : "";
  return (
    <View style={{ flexDirection: compact ? "column" : "row", gap: 12 }}>
      {PLATFORMS.map((p) => {
        const c = READING[p];
        const mine = entries.filter((e) => e.platform === p);
        const todayN = mine.filter((e) => e.date === today && countsAsRead(e)).length;
        const weekN = mine.filter((e) => e.date >= monday && countsAsRead(e)).length;
        const latest = mine[0];
        return (
          <Pressable key={p} accessibilityRole="button" accessibilityLabel={`打开每日输入：${c.name}`} onPress={() => go("reading", { platform: p })} style={{ flex: compact ? undefined : 1 }}>
            <View style={{ backgroundColor: c.bg, borderRadius: 24, padding: 18, gap: 8, minHeight: 132 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 22, height: 22, borderRadius: 7, backgroundColor: c.brand, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{c.badge}</Text>
                </View>
                <Text style={{ flex: 1, color: c.ink, fontSize: 13, fontWeight: "700" }}>{c.name}</Text>
                <Text style={{ color: c.muted, fontSize: 11.5 }}>本周 {weekN} · 待读 {mine.filter((e) => e.status === "待读").length}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                <Text style={{ color: c.ink, fontSize: 30, fontWeight: "300" }}>{todayN}</Text>
                <Text style={{ color: c.muted, fontSize: 12 }}>今天读的</Text>
              </View>
              <Text numberOfLines={1} style={{ color: c.ink, fontSize: 13 }}>
                {latest ? latest.title || latest.url : "还没有记录，点进来贴一个链接"}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function useReadingAction() {
  const rpc = useRpc(readingActionRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: rpc,
    onSuccess(res) {
      if (!res.ok || res.message.startsWith("记下")) toast.show(res.message, { variant: res.ok ? "success" : "error" });
      if (res.ok) void queryClient.invalidateQueries({ queryKey: QUERY });
    },
  });
}

const STATUS_COLOR: Record<ReadingStatus, { bg: string; ink: string }> = {
  待读: { bg: "#ECE5D5", ink: "#6B6553" },
  已读: BLOCKS.lilac,
  已整理: BLOCKS.mint,
};

const splitTags = (v: string) => v.split(/[,，\s#]+/).map((t) => t.trim()).filter(Boolean);

function EditModal({ entry, theme, onClose }: { entry: ReadingEntry; theme: Theme; onClose: () => void }) {
  const act = useReadingAction();
  const [title, setTitle] = useState(entry.title);
  const [takeaway, setTakeaway] = useState(entry.takeaway);
  const [tags, setTags] = useState(entry.tags.join(", "));
  const [status, setStatus] = useState<ReadingStatus>(entry.status);
  const [platform, setPlatform] = useState<ReadingPlatform>(entry.platform);
  const style = { color: theme.colors.foreground, fontSize: 13.5, backgroundColor: theme.colors.surface0, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, paddingVertical: 9 };
  const label = (t: string) => <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "700" }}>{t}</Text>;
  const seg = <T extends string>(values: readonly T[], value: T, set: (v: T) => void, name: (v: T) => string) => (
    <View style={{ flexDirection: "row", backgroundColor: theme.colors.surface2, borderRadius: 999, padding: 3, alignSelf: "flex-start" }}>
      {values.map((v) => (
        <Pressable key={v} onPress={() => set(v)} style={{ paddingHorizontal: 14, height: 30, borderRadius: 15, justifyContent: "center", backgroundColor: value === v ? BLOCKS.onyx.bg : "transparent" }}>
          <Text style={{ color: value === v ? BLOCKS.onyx.ink : theme.colors.foregroundMuted, fontSize: 12.5, fontWeight: "600" }}>{name(v)}</Text>
        </Pressable>
      ))}
    </View>
  );
  return (
    <Modal title="编辑这条输入" open onOpenChange={(v) => !v && onClose()}>
      <Modal.Content style={{ backgroundColor: theme.colors.surface1 }}>
        {label("标题")}
        <TextInput value={title} onChangeText={setTitle} placeholder="读的是什么" placeholderTextColor={theme.colors.foregroundMuted} style={style} />
        {label("状态")}
        {seg(READING_STATUSES, status, setStatus, (v) => v)}
        {label("平台")}
        {seg(["wechat", "xhs", "zhihu", "other"] as const, platform, setPlatform, (v) => (v === "other" ? "其他" : READING[v].name))}
        {label("标签（逗号分开）")}
        <TextInput value={tags} onChangeText={setTags} placeholder="世界模型, 写作, 效率" placeholderTextColor={theme.colors.foregroundMuted} style={style} />
        {label("学到了什么")}
        <TextInput value={takeaway} onChangeText={setTakeaway} multiline placeholder="用自己的话写一两句" placeholderTextColor={theme.colors.foregroundMuted} style={[style, { minHeight: 90, textAlignVertical: "top" }]} />
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Pressable onPress={() => act.mutate({ action: "update", id: entry.id, title, takeaway, status, platform, tags: splitTags(tags) }, { onSuccess: (r) => r.ok && onClose() })} style={{ backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingHorizontal: 18, height: 36, justifyContent: "center" }}>
            <Text style={{ color: BLOCKS.lemon.ink, fontSize: 13, fontWeight: "700" }}>{act.isPending ? "保存中" : "保存"}</Text>
          </Pressable>
          {entry.url ? (
            <Pressable onPress={() => void openExternalUrl(entry.url)} style={{ backgroundColor: theme.colors.surface2, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: "center" }}>
              <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>打开原文 ↗</Text>
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => act.mutate({ action: "remove", id: entry.id }, { onSuccess: (r) => r.ok && onClose() })} hitSlop={6}>
            <Text style={{ color: theme.colors.statusDanger, fontSize: 13, fontWeight: "600" }}>删除</Text>
          </Pressable>
        </View>
      </Modal.Content>
    </Modal>
  );
}

/** One managed item: platform, title (opens the original page), tags, status (tap to change), date, edit. */
function Row({ e, theme, compact, onEdit, onStatus, onTag }: { e: ReadingEntry; theme: Theme; compact: boolean; onEdit: () => void; onStatus: (s: ReadingStatus) => void; onTag: (t: string) => void }) {
  const c = e.platform === "other" ? null : READING[e.platform];
  const next = READING_STATUSES[(READING_STATUSES.indexOf(e.status) + 1) % READING_STATUSES.length];
  const sc = STATUS_COLOR[e.status];
  return (
    <View style={{ flexDirection: "row", alignItems: compact ? "flex-start" : "center", gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
      <Thumb uri={e.image} size={compact ? 48 : 60} badge={c?.badge ?? "链"} brand={c?.brand ?? "#6B6553"} tint={c?.bg ?? theme.colors.surface2} />
      <View style={{ flex: 1, gap: 3 }}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`打开原文：${e.title || e.url}`}
          disabled={!e.url}
          onPress={() => {
            void openExternalUrl(e.url);
            if (e.status === "待读" && e.source === "weread") onStatus("已读");
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          <Text numberOfLines={1} style={{ flexShrink: 1, color: theme.colors.foreground, fontSize: 14, fontWeight: "600" }}>
            {e.title || e.url || "（无标题）"}
          </Text>
          {e.url ? <Icon name="ArrowUpRight" size={13} color={theme.colors.foregroundMuted} /> : null}
        </Pressable>
        {e.summary && !/^(视频|图文)笔记$/.test(e.summary.trim()) ? (
          <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
            {e.summary}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          {e.author ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>{e.author}</Text> : null}
          {e.tags.map((t) => (
            <Pressable key={t} onPress={() => onTag(t)} hitSlop={4}>
              <Text style={{ color: theme.colors.accent, fontSize: 11.5 }}>#{t}</Text>
            </Pressable>
          ))}
          {e.takeaway ? (
            <Text numberOfLines={1} style={{ flexShrink: 1, color: theme.colors.foreground, fontSize: 12, borderLeftWidth: 2, borderLeftColor: BLOCKS.lemon.bg, paddingLeft: 6 }}>
              {e.takeaway}
            </Text>
          ) : null}
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`状态：${e.status}，点一下改成${next}`} onPress={() => onStatus(next)} style={{ backgroundColor: sc.bg, borderRadius: 999, paddingHorizontal: 10, height: 26, justifyContent: "center" }}>
        <Text style={{ color: sc.ink, fontSize: 11.5, fontWeight: "700" }}>{e.status}</Text>
      </Pressable>
      {!compact ? <Text style={{ width: 44, color: theme.colors.foregroundMuted, fontSize: 11.5, textAlign: "right" }}>{e.date.slice(5).replace("-", "/")}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="编辑" onPress={onEdit} hitSlop={6}>
        <Icon name="PencilLine" size={15} color={theme.colors.foregroundMuted} />
      </Pressable>
    </View>
  );
}

function ago(iso: string) {
  if (!iso) return "还没同步过";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "刚刚";
  if (m < 60) return `${m} 分钟前`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} 小时前` : `${Math.round(h / 24)} 天前`;
}

type Sources = NonNullable<Awaited<ReturnType<ReturnType<typeof useReading>["refetch"]>>["data"]>["sources"];

/** Status of the three automatic sources, with a button each to run now. */
function SourcesBar({ theme, sources }: { theme: Theme; sources: Sources }) {
  const run = useRpc(inputRunRpc);
  const importXhs = useRpc(readingImportXhsRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  // A 公众号 sync waits several seconds between accounts and can outlast the RPC; it keeps running on
  // the daemon, so after starting one the list is refreshed every 5 s until its lastRunAt moves.
  const [waiting, setWaiting] = useState<{ key: "zhihu" | "weread"; from: string; until: number } | null>(null);
  const lastRun = (key: "zhihu" | "weread") => (key === "zhihu" ? sources?.zhihu.lastRunAt : sources?.weread.lastRunAt) ?? "";
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      if (Date.now() > waiting.until) setWaiting(null);
      else void queryClient.invalidateQueries({ queryKey: QUERY });
    }, 5000);
    return () => clearInterval(t);
  }, [waiting, queryClient]);
  useEffect(() => {
    if (waiting && lastRun(waiting.key) !== waiting.from) setWaiting(null);
  });
  const act = useMutation({
    mutationFn: async (what: "zhihu" | "weread" | "xhs") => (what === "xhs" ? importXhs({}) : run({ task: what })),
    onMutate(what) {
      if (what !== "xhs") setWaiting({ key: what, from: lastRun(what), until: Date.now() + 5 * 60_000 });
    },
    onSuccess(res) {
      toast.show(res.message, { variant: res.ok ? "success" : "error" });
      void queryClient.invalidateQueries({ queryKey: QUERY });
    },
    onError() {
      toast.show("还在后台同步，完成后列表会自己刷新", { variant: "success" });
    },
  });
  const busy = (key: "zhihu" | "weread" | "xhs") => (act.isPending && act.variables === key) || waiting?.key === key;
  const rows: Array<{ key: "zhihu" | "weread" | "xhs"; brand: string; name: string; line: string; error: string; button: string }> = [
    {
      key: "zhihu",
      brand: READING.zhihu.brand,
      name: "知乎收藏夹",
      line: !sources?.zhihu.collections ? "设置里还没填收藏夹" : `${sources.zhihu.collections} 个收藏夹 · ${ago(sources.zhihu.lastRunAt)} · 上次新增 ${sources.zhihu.added}`,
      error: sources?.zhihu.lastError ?? "",
      button: "同步知乎",
    },
    {
      key: "weread",
      brand: READING.wechat.brand,
      name: "公众号订阅（微信读书）",
      line: !sources?.weread.cookie
        ? "还没登录微信读书"
        : [
            `${sources.weread.accounts} 个号${sources.weread.latestOnly ? "（每号取最新一篇）" : ""}`,
            sources.weread.follow ? `关注清单已找到 ${sources.weread.resolved}/${sources.weread.follow}${sources.weread.searchError ? "，搜索受限，明天再试" : ""}` : "",
            ago(sources.weread.lastRunAt),
            `上次新增 ${sources.weread.added}`,
          ]
            .filter(Boolean)
            .join(" · "),
      error: sources?.weread.lastError ?? "",
      button: "同步公众号",
    },
    {
      key: "xhs",
      brand: READING.xhs.brand,
      name: "小红书收藏",
      line: sources?.xhs.lastResult || "用只读脚本导出后点导入",
      error: "",
      button: "导入小红书收藏",
    },
  ];
  return (
    <Panel theme={theme} style={{ gap: 4, paddingVertical: 12 }}>
      {rows.map((r, i) => (
        <View key={r.key} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: theme.colors.border }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.error ? theme.colors.statusDanger : r.brand }} />
          <Text style={{ width: 150, color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>{r.name}</Text>
          <Text numberOfLines={1} style={{ flex: 1, color: r.error ? theme.colors.statusDanger : theme.colors.foregroundMuted, fontSize: 12 }}>
            {r.error || r.line}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={act.isPending || !!waiting}
            onPress={() => act.mutate(r.key)}
            style={{ paddingHorizontal: 12, height: 28, borderRadius: 14, justifyContent: "center", backgroundColor: theme.colors.surface2, opacity: act.isPending || waiting ? 0.5 : 1 }}
          >
            <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "600" }}>{busy(r.key) ? "同步中…" : r.button}</Text>
          </Pressable>
        </View>
      ))}
    </Panel>
  );
}

/** In-app management of the daily reading input: capture, filter, mark, tag. Reading itself happens on the original page. */
export function ReadingPage({ theme, compact, initial }: { theme: Theme; compact: boolean; initial: string }) {
  const { data, isLoading } = useReading();
  const act = useReadingAction();
  const [platform, setPlatform] = useState<string>(PLATFORMS.includes(initial as never) ? initial : "all");
  const [status, setStatus] = useState<string>("all");
  const [tag, setTag] = useState("");
  const [q, setQ] = useState("");
  const [text, setText] = useState("");
  const [takeaway, setTakeaway] = useState("");
  const [toRead, setToRead] = useState(false);
  const [editing, setEditing] = useState<ReadingEntry | null>(null);
  const all = data?.entries ?? [];
  const today = data?.today ?? "";
  const monday = today ? weekStart(today) : "";
  const inPlatform = all.filter((e) => platform === "all" || e.platform === platform);
  const needle = q.trim().toLowerCase();
  const shown = inPlatform.filter(
    (e) =>
      (status === "all" || e.status === status) &&
      (!tag || e.tags.includes(tag)) &&
      (!needle || [e.title, e.author, e.takeaway, e.url, ...e.tags].join(" ").toLowerCase().includes(needle))
  );
  const tagCounts = new Map<string, number>();
  for (const e of inPlatform) for (const t of e.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const add = () =>
    text.trim() &&
    act.mutate(
      { action: "add", text: text.trim(), takeaway: takeaway.trim(), platform: platform === "all" ? undefined : (platform as ReadingPlatform), status: toRead ? "待读" : undefined },
      { onSuccess: (r) => r.ok && (setText(""), setTakeaway("")) }
    );
  const inputStyle = { color: theme.colors.foreground, fontSize: 13.5, backgroundColor: theme.colors.surface0, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, paddingVertical: 10 };
  const chip = (on: boolean, label: string, onPress: () => void, color?: string) => (
    <Pressable key={label} onPress={onPress} style={{ paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: "center", backgroundColor: on ? color ?? theme.colors.foreground : theme.colors.surface2 }}>
      <Text style={{ color: on ? "#fff" : theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ gap: 16 }}>
      <Panel theme={theme} style={{ gap: 10 }}>
        <View style={{ flexDirection: compact ? "column" : "row", gap: 10 }}>
          <View style={{ flex: 1.2 }}>
            <TextInput value={text} onChangeText={setText} onSubmitEditing={add} placeholder="粘贴公众号 / 小红书 / 知乎的链接或分享文本" placeholderTextColor={theme.colors.foregroundMuted} style={inputStyle} />
          </View>
          <View style={{ flex: 1 }}>
            <TextInput value={takeaway} onChangeText={setTakeaway} onSubmitEditing={add} placeholder="学到了什么（可以以后再写）" placeholderTextColor={theme.colors.foregroundMuted} style={inputStyle} />
          </View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: toRead }} onPress={() => setToRead((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 6 }}>
            <Icon name={toRead ? "SquareCheck" : "Square"} size={16} color={theme.colors.foreground} />
            <Text style={{ color: theme.colors.foreground, fontSize: 12.5 }}>稍后读</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={!text.trim() || act.isPending} onPress={add} style={{ backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingHorizontal: 18, height: 40, justifyContent: "center", opacity: !text.trim() || act.isPending ? 0.5 : 1 }}>
            <Text style={{ color: BLOCKS.lemon.ink, fontSize: 13, fontWeight: "700" }}>{act.isPending ? "记录中…" : "记下"}</Text>
          </Pressable>
        </View>
      </Panel>

      <SourcesBar theme={theme} sources={data?.sources} />

      <View style={{ flexDirection: compact ? "column" : "row", gap: 10 }}>
        {PLATFORMS.map((p) => {
          const mine = all.filter((e) => e.platform === p);
          return (
            <View key={p} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: READING[p].bg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
              <Text style={{ color: READING[p].ink, fontSize: 13, fontWeight: "700" }}>{READING[p].name}</Text>
              <Text style={{ flex: 1, color: READING[p].muted, fontSize: 12 }}>
                今天 {mine.filter((e) => e.date === today && countsAsRead(e)).length} · 本周 {mine.filter((e) => e.date >= monday && countsAsRead(e)).length} · 共 {mine.length}
              </Text>
              <Text style={{ color: READING[p].ink, fontSize: 12, fontWeight: "600" }}>待读 {mine.filter((e) => e.status === "待读").length}</Text>
            </View>
          );
        })}
      </View>

      <Panel theme={theme} style={{ gap: 10, paddingTop: 16 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {chip(platform === "all", `全部 ${all.length}`, () => setPlatform("all"))}
          {PLATFORMS.map((p) => chip(platform === p, `${READING[p].name} ${all.filter((e) => e.platform === p).length}`, () => setPlatform(p), READING[p].brand))}
          <View style={{ width: 1, height: 20, backgroundColor: theme.colors.border, marginHorizontal: 4 }} />
          {chip(status === "all", "全部状态", () => setStatus("all"))}
          {READING_STATUSES.map((s) => chip(status === s, `${s} ${inPlatform.filter((e) => e.status === s).length}`, () => setStatus(s)))}
          <View style={{ flex: 1, minWidth: 160 }}>
            <TextInput value={q} onChangeText={setQ} placeholder="搜索标题 / 作者 / 标签 / 学到的" placeholderTextColor={theme.colors.foregroundMuted} style={[inputStyle, { paddingVertical: 7 }]} />
          </View>
        </View>
        {topTags.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {topTags.map(([t, n]) => (
              <Pressable key={t} onPress={() => setTag(tag === t ? "" : t)} style={{ paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: "center", backgroundColor: tag === t ? BLOCKS.lemon.bg : "transparent", borderWidth: 1, borderColor: tag === t ? BLOCKS.lemon.bg : theme.colors.border }}>
                <Text style={{ color: tag === t ? BLOCKS.lemon.ink : theme.colors.accent, fontSize: 11.5 }}>
                  #{t} {n}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {isLoading ? <Text style={{ color: theme.colors.foregroundMuted }}>读取中…</Text> : null}
        {data && shown.length === 0 ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, paddingVertical: 8 }}>{all.length ? "没有符合筛选的记录" : "还没有记录。在上面贴一个链接试试。"}</Text> : null}
        {shown.map((e) => (
          <Row
            key={e.id}
            e={e}
            theme={theme}
            compact={compact}
            onEdit={() => setEditing(e)}
            onStatus={(s) => act.mutate({ action: "update", id: e.id, status: s })}
            onTag={(t) => setTag(t)}
          />
        ))}
      </Panel>
      {editing ? <EditModal entry={editing} theme={theme} onClose={() => setEditing(null)} /> : null}
    </View>
  );
}
