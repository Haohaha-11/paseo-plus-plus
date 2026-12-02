import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { calendarRpc, type CalendarDay, type CalendarEvent } from "../../shared/contracts";
import { BLOCKS } from "../palette";
import type { Theme } from "./ui";

const WEEK = ["一", "二", "三", "四", "五", "六", "日"];
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** The six-week grid around a month, and Feishu events + diary to-dos for it. */
export function useCalendarMonth(now: Date, offset: number) {
  const read = useRpc(calendarRpc);
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const gridStart = addDays(first, -((first.getDay() + 6) % 7));
  const from = ymd(gridStart);
  const to = ymd(addDays(gridStart, 41));
  const query = useQuery({
    queryKey: ["haoceanlab", "calendar", from, to],
    queryFn: () => read({ from, to }),
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
  });
  return { ...query, first, gridStart, from, to };
}

function label(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return `${m}月${d}日 星期${WEEKDAYS[new Date(y, m - 1, d).getDay()]}`;
}

/** One day's schedule: Feishu events first, then the diary's to-dos and notes. */
export function AgendaList({
  theme,
  date,
  events,
  day,
  today,
  works = [],
  empty = "这天没有日程，也没写待办",
}: {
  theme: Theme;
  date: string;
  events: CalendarEvent[];
  day: CalendarDay | undefined;
  today: string;
  works?: Array<{ id: string; date: string; title: string; stage: string; platforms: string[] }>;
  empty?: string;
}) {
  const list = events.filter((e) => e.date === date);
  const planned = works.filter((w) => w.date === date);
  const tasks = day?.tasks ?? [];
  return (
    <View style={{ gap: 14 }}>
      {list.length ? (
        <View style={{ gap: 2 }}>
          {list.map((e) => {
            const past = date < today || (date === today && e.end && e.end < new Date().toTimeString().slice(0, 5));
            return (
              <Pressable
                key={e.id}
                accessibilityRole="link"
                accessibilityLabel={`在飞书打开：${e.title}`}
                disabled={!e.appLink}
                onPress={() => void openExternalUrl(e.appLink)}
                style={{ flexDirection: "row", alignItems: "stretch", gap: 12, paddingVertical: 8, opacity: past || e.declined ? 0.5 : 1 }}
              >
                <View style={{ width: 46, alignItems: "flex-end" }}>
                  <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "700" }}>{e.allDay ? "全天" : e.start}</Text>
                  {!e.allDay && e.end ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>{e.end}</Text> : null}
                </View>
                <View style={{ width: 4, borderRadius: 2, backgroundColor: e.allDay ? BLOCKS.tangerine.bg : theme.colors.accent }} />
                <View style={{ flex: 1, gap: 2, justifyContent: "center" }}>
                  <Text style={{ color: theme.colors.foreground, fontSize: 14, fontWeight: "600", textDecorationLine: e.declined ? "line-through" : "none" }}>{e.title}</Text>
                  {e.organizer || e.location ? (
                    <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>
                      {[e.location, e.organizer && `${e.organizer} 发起`].filter(Boolean).join(" · ")}
                    </Text>
                  ) : null}
                </View>
                {e.meetingUrl ? (
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel="进入视频会议"
                    onPress={() => void openExternalUrl(e.meetingUrl)}
                    style={{ alignSelf: "center", width: 34, height: 34, borderRadius: 17, backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center" }}
                  >
                    <Icon name="Video" size={15} color={theme.colors.accent} />
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {planned.length ? (
        <View style={{ gap: 7 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>发布计划</Text>
          {planned.map((w) => (
            <View key={w.id} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <Icon name={w.stage === "已发布" ? "CircleCheck" : "Send"} size={15} color={w.stage === "已发布" ? theme.colors.statusSuccess : "#1E8A4C"} />
              <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 13, lineHeight: 19 }}>{w.title}</Text>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>{w.stage}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {tasks.length ? (
        <View style={{ gap: 7 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>
            飞书日记 · {tasks.filter((t) => t.done).length}/{tasks.length}
          </Text>
          {tasks.map((t, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Icon name={t.done ? "CircleCheck" : "Circle"} size={16} color={t.done ? theme.colors.statusSuccess : theme.colors.foregroundMuted} />
              <Text style={{ flex: 1, color: t.done ? theme.colors.foregroundMuted : theme.colors.foreground, fontSize: 13, lineHeight: 19, textDecorationLine: t.done ? "line-through" : "none" }}>
                {t.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {day?.notes.length ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, lineHeight: 19 }}>{day.notes.join("\n")}</Text>
      ) : null}

      {!list.length && !tasks.length && !planned.length && !day?.notes.length ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, paddingVertical: 8 }}>{empty}</Text>
      ) : null}
    </View>
  );
}

/** Phone-style month view: dots under days that have something, the chosen day's agenda beside it. */
export function CalendarPanel({ theme, compact, now }: { theme: Theme; compact: boolean; now: Date }) {
  const [offset, setOffset] = useState(0);
  const today = ymd(now);
  const [selected, setSelected] = useState(today);
  const month = useCalendarMonth(now, offset);
  const queryClient = useQueryClient();
  const read = useRpc(calendarRpc);
  const [refreshing, setRefreshing] = useState(false);
  const data = month.data?.ok ? month.data : null;

  const marks = useMemo(() => {
    const m = new Map<string, { events: number; tasks: number; works: number }>();
    const get = (k: string) => m.get(k) ?? { events: 0, tasks: 0, works: 0 };
    for (const e of data?.events ?? []) if (!e.declined) m.set(e.date, { ...get(e.date), events: get(e.date).events + 1 });
    for (const d of data?.days ?? []) if (d.tasks.length || d.notes.length) m.set(d.date, { ...get(d.date), tasks: d.tasks.length || 1 });
    for (const w of data?.works ?? []) m.set(w.date, { ...get(w.date), works: get(w.date).works + 1 });
    return m;
  }, [data]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      const fresh = await read({ from: month.from, to: month.to, refresh: true });
      queryClient.setQueryData(["haoceanlab", "calendar", month.from, month.to], fresh);
    } finally {
      setRefreshing(false);
    }
  };

  const round = (icon: string, a11y: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name={icon} size={15} color={theme.colors.foreground} />
    </Pressable>
  );

  const thisMonth = month.first.getMonth();
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(month.gridStart, w * 7 + i)));

  const grid = (
    <View style={{ flex: compact ? undefined : 1, maxWidth: compact ? undefined : 420, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 18, fontWeight: "700" }}>
          {month.first.getFullYear()}年{month.first.getMonth() + 1}月
        </Text>
        {offset !== 0 || selected !== today ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setOffset(0);
              setSelected(today);
            }}
            style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: BLOCKS.lemon.bg, justifyContent: "center" }}
          >
            <Text style={{ color: BLOCKS.lemon.ink, fontSize: 12, fontWeight: "700" }}>今天</Text>
          </Pressable>
        ) : null}
        {round("ChevronLeft", "上个月", () => setOffset((o) => o - 1))}
        {round("ChevronRight", "下个月", () => setOffset((o) => o + 1))}
      </View>
      <View style={{ flexDirection: "row" }}>
        {WEEK.map((w) => (
          <Text key={w} style={{ flex: 1, textAlign: "center", color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600" }}>
            {w}
          </Text>
        ))}
      </View>
      {weeks.map((week, wi) => (
        <View key={wi} style={{ flexDirection: "row" }}>
          {week.map((d) => {
            const key = ymd(d);
            const inMonth = d.getMonth() === thisMonth;
            const isToday = key === today;
            const isSel = key === selected;
            const mark = marks.get(key);
            return (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={label(key)} onPress={() => setSelected(key)} style={{ flex: 1, alignItems: "center", paddingVertical: 2 }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isSel ? (isToday ? BLOCKS.tangerine.bg : theme.colors.foreground) : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: isToday || isSel ? "700" : "500",
                      color: isSel ? (isToday ? BLOCKS.tangerine.ink : theme.colors.surface1) : isToday ? BLOCKS.tangerine.bg : inMonth ? theme.colors.foreground : theme.colors.foregroundMuted,
                      opacity: inMonth || isSel ? 1 : 0.45,
                    }}
                  >
                    {d.getDate()}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", gap: 3, height: 6, marginTop: 1 }}>
                  {mark?.events ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: theme.colors.accent }} /> : null}
                  {mark?.tasks ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: BLOCKS.tangerine.bg }} /> : null}
                  {mark?.works ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: "#1E8A4C" }} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: "row", gap: 14, paddingLeft: 4, marginTop: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.accent }} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>飞书日程</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: BLOCKS.tangerine.bg }} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>日记待办</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#1E8A4C" }} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>发布计划</Text>
        </View>
      </View>
    </View>
  );

  const agenda = (
    <View style={{ flex: compact ? undefined : 1.3, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>
          {label(selected)}
          {selected === today ? <Text style={{ color: BLOCKS.tangerine.bg }}>  今天</Text> : null}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="从飞书重新读取" disabled={refreshing} onPress={() => void refresh()} hitSlop={8}>
          <Icon name="RefreshCw" size={14} color={theme.colors.foregroundMuted} />
        </Pressable>
      </View>
      {month.isLoading ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>读取飞书日历…</Text> : null}
      {month.data && !month.data.ok ? <Text style={{ color: theme.colors.statusDanger, fontSize: 12.5 }}>{month.data.message}</Text> : null}
      {data?.eventsError ? <Text style={{ color: theme.colors.statusWarning, fontSize: 12 }}>飞书日程读不到：{data.eventsError}</Text> : null}
      {data ? <AgendaList theme={theme} date={selected} events={data.events} day={data.days.find((d) => d.date === selected)} today={today} works={data.works} /> : null}
    </View>
  );

  return <View style={{ flexDirection: compact ? "column" : "row", gap: compact ? 18 : 32 }}>{grid}{agenda}</View>;
}
