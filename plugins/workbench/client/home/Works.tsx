import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { WORK_STAGES, workActionRpc, type Overview, type Work } from "../../shared/contracts";
import { go } from "../nav";
import { BLOCKS } from "../palette";
import { PLATFORM_META } from "./Social";
import { Panel, type Theme } from "./ui";

type Stage = (typeof WORK_STAGES)[number];
const STAGE_COLOR: Record<Stage, { bg: string; ink: string }> = {
  灵感池: { bg: "#ECE5D5", ink: "#6B6553" },
  撰写中: BLOCKS.lilac,
  待发布: BLOCKS.tangerine,
  已发布: BLOCKS.mint,
};

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dayLabel(date: string, today: string) {
  if (date === today) return "今天";
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const diff = Math.round((dt.getTime() - new Date(today).getTime()) / 864e5);
  if (diff === 1) return "明天";
  return `${m}/${d} 周${"日一二三四五六"[dt.getDay()]}`;
}

export function PlatformBadges({ ids, size = 20 }: { ids: string[]; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 3 }}>
      {ids.map((id) => {
        const m = PLATFORM_META[id];
        return (
          <View key={id} style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: m?.bg ?? "#6B6553", alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: "#fff", fontSize: size * 0.45, fontWeight: "800" }}>{m?.badge ?? id.slice(0, 1)}</Text>
          </View>
        );
      })}
    </View>
  );
}

function StagePill({ stage }: { stage: Stage }) {
  const c = STAGE_COLOR[stage];
  return <Text style={{ color: c.ink, backgroundColor: c.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, fontSize: 11, fontWeight: "700", overflow: "hidden" }}>{stage}</Text>;
}

function useWorkAction() {
  const rpc = useRpc(workActionRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: rpc,
    onSuccess(res) {
      toast.show(res.message, { variant: res.ok ? "success" : "error" });
      if (res.ok) {
        void queryClient.invalidateQueries({ queryKey: ["haoceanlab", "overview"] });
        void queryClient.invalidateQueries({ queryKey: ["haoceanlab", "calendar"] });
      }
    },
  });
}

/** Add or edit one work: title, platforms (一稿多发), stage, planned date, link and notes. */
export function WorkModal({ work, data, theme, onClose }: { work: Work | null; data: Overview; theme: Theme; onClose: () => void }) {
  const act = useWorkAction();
  const [title, setTitle] = useState(work?.title ?? "");
  const [platforms, setPlatforms] = useState<string[]>(work?.platforms ?? []);
  const [stage, setStage] = useState<Stage>(work?.stage ?? "灵感池");
  const [date, setDate] = useState(work?.scheduledDate ?? "");
  const [url, setUrl] = useState(work?.url ?? "");
  const [notes, setNotes] = useState(work?.notes ?? "");
  const dateOk = !date || /^\d{4}-\d{2}-\d{2}$/.test(date);
  const field = (value: string, set: (v: string) => void, placeholder: string, multiline = false) => (
    <TextInput
      value={value}
      onChangeText={set}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.foregroundMuted}
      multiline={multiline}
      style={{ color: theme.colors.foreground, fontSize: 13.5, backgroundColor: theme.colors.surface0, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, paddingVertical: 9, minHeight: multiline ? 80 : undefined, textAlignVertical: multiline ? "top" : "center" }}
    />
  );
  const label = (t: string) => <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "700" }}>{t}</Text>;
  const save = () =>
    act.mutate(
      { action: work ? "update" : "add", id: work?.id, title: title.trim(), platforms, stage, scheduledDate: date.trim(), url: url.trim(), notes },
      { onSuccess: (r) => r.ok && onClose() }
    );
  return (
    <Modal title={work ? "编辑作品" : "新作品"} open onOpenChange={(v) => !v && onClose()}>
      <Modal.Content style={{ backgroundColor: theme.colors.surface1 }}>
        {label("标题")}
        {field(title, setTitle, "作品标题 / 选题")}
        {label("发在哪些平台（可多选）")}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {data.home.social.platforms.map((p) => {
            const on = platforms.includes(p.id);
            const m = PLATFORM_META[p.id];
            return (
              <Pressable
                key={p.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => setPlatforms((xs) => (on ? xs.filter((x) => x !== p.id) : [...xs, p.id]))}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: on ? m?.bg ?? theme.colors.foreground : theme.colors.surface2 }}
              >
                <Text style={{ color: on ? "#fff" : theme.colors.foreground, fontSize: 12.5, fontWeight: "600" }}>{p.name}</Text>
              </Pressable>
            );
          })}
        </View>
        {label("阶段")}
        <View style={{ flexDirection: "row", backgroundColor: theme.colors.surface2, borderRadius: 999, padding: 3, alignSelf: "flex-start" }}>
          {WORK_STAGES.map((s) => (
            <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: stage === s }} onPress={() => setStage(s)} style={{ paddingHorizontal: 14, height: 30, borderRadius: 15, justifyContent: "center", backgroundColor: stage === s ? BLOCKS.onyx.bg : "transparent" }}>
              <Text style={{ color: stage === s ? BLOCKS.onyx.ink : theme.colors.foregroundMuted, fontSize: 12.5, fontWeight: "600" }}>{s}</Text>
            </Pressable>
          ))}
        </View>
        {label(stage === "已发布" ? "发布日期" : "计划发布日期（排进发布计划和日历）")}
        {field(date, setDate, "YYYY-MM-DD，不排期就留空")}
        {!dateOk ? <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>日期写成 2026-12-05 这样</Text> : null}
        {label("链接（草稿 / 已发布地址）")}
        {field(url, setUrl, "https://…")}
        {label("备注")}
        {field(notes, setNotes, "素材、要点、一稿多发怎么改……", true)}
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Pressable disabled={!title.trim() || !dateOk || act.isPending} onPress={save} style={{ backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingHorizontal: 18, height: 36, justifyContent: "center", opacity: !title.trim() || !dateOk ? 0.5 : 1 }}>
            <Text style={{ color: BLOCKS.lemon.ink, fontSize: 13, fontWeight: "700" }}>{act.isPending ? "保存中" : "保存"}</Text>
          </Pressable>
          {work?.url ? (
            <Pressable onPress={() => void openExternalUrl(work.url)} style={{ backgroundColor: theme.colors.surface2, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: "center" }}>
              <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>打开链接</Text>
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }} />
          {work ? (
            <Pressable onPress={() => act.mutate({ action: "remove", id: work.id }, { onSuccess: (r) => r.ok && onClose() })} hitSlop={6}>
              <Text style={{ color: theme.colors.statusDanger, fontSize: 13, fontWeight: "600" }}>删除</Text>
            </Pressable>
          ) : null}
        </View>
      </Modal.Content>
    </Modal>
  );
}

function WorkCard({ w, theme, onPress, today }: { w: Work; theme: Theme; onPress: () => void; today: string }) {
  const late = w.stage !== "已发布" && w.scheduledDate && w.scheduledDate < today;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`编辑作品：${w.title}`} onPress={onPress}>
      <View style={{ backgroundColor: theme.colors.surface1, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 12, gap: 8 }}>
        <Text numberOfLines={3} style={{ color: theme.colors.foreground, fontSize: 13.5, fontWeight: "600", lineHeight: 19 }}>
          {w.title}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <PlatformBadges ids={w.platforms} />
          <View style={{ flex: 1 }} />
          {w.scheduledDate ? (
            <Text style={{ color: late ? theme.colors.statusDanger : theme.colors.foregroundMuted, fontSize: 11.5 }}>
              {late ? "已过期 · " : ""}
              {dayLabel(w.scheduledDate, today)}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Home: the next two weeks of 发布计划 beside a stage summary of all works. */
export function WorksSummary({ data, theme, compact }: { data: Overview; theme: Theme; compact: boolean }) {
  const [editing, setEditing] = useState<Work | "new" | null>(null);
  const today = ymd(new Date());
  const until = ymd(new Date(Date.now() + 14 * 864e5));
  const works = data.home.social.works;
  const plan = works.filter((w) => w.stage !== "已发布" && w.scheduledDate && w.scheduledDate <= until).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  return (
    <View style={{ flexDirection: compact ? "column" : "row", gap: 16 }}>
      <Panel theme={theme} style={{ flex: 1.3, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name="CalendarRange" size={16} color={BLOCKS.tangerine.bg} />
          <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>发布计划</Text>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>接下来两周</Text>
        </View>
        {plan.map((w) => (
          <Pressable key={w.id} accessibilityRole="button" onPress={() => setEditing(w)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
            <Text style={{ width: 70, color: w.scheduledDate < today ? theme.colors.statusDanger : theme.colors.foreground, fontSize: 12.5, fontWeight: "700" }}>{w.scheduledDate < today ? "已过期" : dayLabel(w.scheduledDate, today)}</Text>
            <Text numberOfLines={1} style={{ flex: 1, color: theme.colors.foreground, fontSize: 13.5 }}>
              {w.title}
            </Text>
            <PlatformBadges ids={w.platforms} size={18} />
            <StagePill stage={w.stage} />
          </Pressable>
        ))}
        {plan.length === 0 ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>接下来两周还没排期。给作品填上计划日期，就会出现在这里和顶部日历上。</Text> : null}
      </Panel>
      <Panel theme={theme} style={{ flex: 1, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name="LayoutGrid" size={16} color={BLOCKS.lilac.ink} />
          <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>作品</Text>
          <Pressable accessibilityRole="button" onPress={() => go("works")} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text style={{ color: theme.colors.accent, fontSize: 12.5, fontWeight: "600" }}>管理作品</Text>
            <Icon name="ArrowRight" size={13} color={theme.colors.accent} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {WORK_STAGES.map((s) => (
            <View key={s} style={{ flex: 1, backgroundColor: STAGE_COLOR[s].bg, borderRadius: 14, paddingVertical: 10, alignItems: "center" }}>
              <Text style={{ color: STAGE_COLOR[s].ink, fontSize: 22, fontWeight: "300" }}>{works.filter((w) => w.stage === s).length}</Text>
              <Text style={{ color: STAGE_COLOR[s].ink, fontSize: 11.5, fontWeight: "600" }}>{s}</Text>
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={() => setEditing("new")} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, height: 38 }}>
          <Icon name="Plus" size={14} color={BLOCKS.lemon.ink} />
          <Text style={{ color: BLOCKS.lemon.ink, fontSize: 13, fontWeight: "700" }}>新作品</Text>
        </Pressable>
      </Panel>
      {editing ? <WorkModal work={editing === "new" ? null : editing} data={data} theme={theme} onClose={() => setEditing(null)} /> : null}
    </View>
  );
}

/** Kanban of all works by stage, with a two-week plan strip on top. */
export function WorksPage({ data, theme, compact }: { data: Overview | null; theme: Theme; compact: boolean }) {
  const [editing, setEditing] = useState<Work | "new" | null>(null);
  const [filter, setFilter] = useState<string>("");
  if (!data) return <Text style={{ color: theme.colors.foregroundMuted }}>读取中…</Text>;
  const today = ymd(new Date());
  const works = data.home.social.works.filter((w) => !filter || w.platforms.includes(filter));
  const days = Array.from({ length: 14 }, (_, i) => ymd(new Date(Date.now() + i * 864e5)));
  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Pressable onPress={() => setFilter("")} style={{ paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: "center", backgroundColor: !filter ? theme.colors.foreground : theme.colors.surface2 }}>
          <Text style={{ color: !filter ? theme.colors.surface1 : theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>全部</Text>
        </Pressable>
        {data.home.social.platforms.map((p) => (
          <Pressable key={p.id} onPress={() => setFilter(p.id)} style={{ paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: "center", backgroundColor: filter === p.id ? PLATFORM_META[p.id]?.bg ?? theme.colors.foreground : theme.colors.surface2 }}>
            <Text style={{ color: filter === p.id ? "#fff" : theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>{p.name}</Text>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" onPress={() => setEditing("new")} style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingHorizontal: 16, height: 34 }}>
          <Icon name="Plus" size={14} color={BLOCKS.lemon.ink} />
          <Text style={{ color: BLOCKS.lemon.ink, fontSize: 12.5, fontWeight: "700" }}>新作品</Text>
        </Pressable>
      </View>

      <Panel theme={theme} style={{ padding: 14, gap: 10 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "700", paddingHorizontal: 4 }}>发布计划 · 两周</Text>
        <View style={{ flexDirection: "row", flexWrap: compact ? "wrap" : "nowrap", gap: 6 }}>
          {days.map((d) => {
            const items = works.filter((w) => w.scheduledDate === d);
            const [, m, dd] = d.split("-").map(Number);
            const dow = new Date(d).getDay();
            return (
              <View key={d} style={{ flex: compact ? undefined : 1, width: compact ? "13%" : undefined, minHeight: 96, borderRadius: 12, padding: 6, gap: 4, backgroundColor: d === today ? BLOCKS.lemon.bg : dow === 0 || dow === 6 ? theme.colors.surface2 : theme.colors.surface0 }}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10.5, fontWeight: "700" }}>
                  {m}/{dd} {"日一二三四五六"[dow]}
                </Text>
                {items.map((w) => (
                  <Pressable key={w.id} onPress={() => setEditing(w)} style={{ backgroundColor: STAGE_COLOR[w.stage].bg, borderRadius: 7, padding: 4 }}>
                    <Text numberOfLines={3} style={{ color: STAGE_COLOR[w.stage].ink, fontSize: 10.5, fontWeight: "600", lineHeight: 13 }}>
                      {w.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            );
          })}
        </View>
      </Panel>

      <View style={{ flexDirection: compact ? "column" : "row", gap: 12, alignItems: "flex-start" }}>
        {WORK_STAGES.map((s) => {
          const list = works.filter((w) => w.stage === s).sort((a, b) => (a.scheduledDate || "9").localeCompare(b.scheduledDate || "9"));
          return (
            <View key={s} style={{ flex: 1, alignSelf: "stretch", backgroundColor: theme.colors.surface2, borderRadius: 20, padding: 10, gap: 8, minHeight: 200 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingVertical: 2 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: s === "灵感池" ? "#B8AE96" : STAGE_COLOR[s].bg }} />
                <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 14, fontWeight: "700" }}>{s}</Text>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{list.length}</Text>
              </View>
              {list.map((w) => (
                <WorkCard key={w.id} w={w} theme={theme} today={today} onPress={() => setEditing(w)} />
              ))}
            </View>
          );
        })}
      </View>
      {editing ? <WorkModal work={editing === "new" ? null : editing} data={data} theme={theme} onClose={() => setEditing(null)} /> : null}
    </View>
  );
}
