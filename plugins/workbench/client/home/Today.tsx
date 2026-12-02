import { openExternalUrl } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { Overview } from "../../shared/contracts";
import { BLOCKS } from "../palette";
import { AgendaList, useCalendarMonth, ymd } from "./Calendar";
import { Panel, type Theme } from "./ui";

function ago(iso: string) {
  if (!iso) return "从未同步";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "刚刚同步";
  if (m < 60) return `${m} 分钟前同步`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} 小时前同步` : `${Math.round(h / 24)} 天前同步`;
}

function CardHead({ theme, icon, color, title, right }: { theme: Theme; icon: string; color: string; title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={15} color="#1F1C15" />
      </View>
      <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 16, fontWeight: "700" }}>{title}</Text>
      {right}
    </View>
  );
}

function short(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return `${m}/${d} 周${"日一二三四五六"[new Date(y, m - 1, d).getDay()]}`;
}

/** The next few events after today, so an empty day still says what is coming. */
function Upcoming({ theme, events }: { theme: Theme; events: Array<{ id: string; date: string; start: string; allDay: boolean; title: string; appLink: string }> }) {
  if (!events.length) return null;
  return (
    <View style={{ marginTop: 14, gap: 8, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 12 }}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>接下来</Text>
      {events.map((e) => (
        <Pressable key={e.id} accessibilityRole="link" disabled={!e.appLink} onPress={() => void openExternalUrl(e.appLink)} style={{ flexDirection: "row", gap: 10 }}>
          <Text style={{ width: 92, color: theme.colors.foregroundMuted, fontSize: 12.5 }}>
            {short(e.date)} {e.allDay ? "全天" : e.start}
          </Text>
          <Text numberOfLines={1} style={{ flex: 1, color: theme.colors.foreground, fontSize: 13 }}>
            {e.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Today's plan from the Feishu diary, and today's Feishu events beside it. */
export function TodaySection({ data, theme, now, compact, onSync, syncing }: { data: Overview; theme: Theme; now: Date; compact: boolean; onSync: () => void; syncing: boolean }) {
  const plan = data.plan;
  const tasks = plan?.tasks ?? [];
  const today = ymd(now);
  const month = useCalendarMonth(now, 0);
  const cal = month.data?.ok ? month.data : null;

  return (
    <View style={{ flexDirection: compact ? "column" : "row", gap: 16 }}>
      <Panel theme={theme} style={{ flex: 1.2 }}>
        <CardHead
          theme={theme}
          icon="ListTodo"
          color={BLOCKS.tangerine.bg}
          title={plan && !plan.isToday ? `计划 · ${plan.date.slice(5).replace("-", ".")}` : "今日计划"}
          right={
            <Pressable accessibilityRole="button" accessibilityLabel="从飞书重新同步" disabled={syncing} onPress={onSync} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Icon name="RefreshCw" size={12} color={theme.colors.foregroundMuted} />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>{syncing ? "同步中" : ago(data.diary.syncedAt)}</Text>
            </Pressable>
          }
        />
        <View style={{ gap: 8 }}>
          {tasks.map((t, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Icon name={t.done ? "CircleCheck" : "Circle"} size={17} color={t.done ? theme.colors.statusSuccess : theme.colors.foregroundMuted} />
              <Text style={{ flex: 1, color: t.done ? theme.colors.foregroundMuted : theme.colors.foreground, fontSize: 13.5, lineHeight: 20, textDecorationLine: t.done ? "line-through" : "none" }}>
                {t.text}
              </Text>
            </View>
          ))}
          {plan && tasks.length === 0 ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>这天只写了随笔。</Text> : null}
          {!plan ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>还没同步过飞书日记，点右上角同步。</Text> : null}
        </View>
        {data.diary.url ? (
          <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(data.diary.url)} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 16 }}>
            <Text style={{ color: theme.colors.accent, fontSize: 12.5, fontWeight: "600" }}>{plan?.isToday ? "在飞书里勾选、改计划" : "今天还没写，去飞书写今日计划"}</Text>
            <Icon name="ArrowUpRight" size={13} color={theme.colors.accent} />
          </Pressable>
        ) : null}
        {data.diary.error ? <Text style={{ color: theme.colors.statusDanger, fontSize: 11.5, marginTop: 6 }}>上次同步失败：{data.diary.error}</Text> : null}
      </Panel>

      <Panel theme={theme} style={{ flex: 1 }}>
        <CardHead theme={theme} icon="CalendarClock" color={BLOCKS.lilac.bg} title="今日日程" />
        {month.isLoading ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>读取飞书日历…</Text> : null}
        {month.data && !month.data.ok ? <Text style={{ color: theme.colors.statusDanger, fontSize: 12.5 }}>{month.data.message}</Text> : null}
        {cal?.eventsError ? <Text style={{ color: theme.colors.statusWarning, fontSize: 12 }}>飞书日程读不到：{cal.eventsError}</Text> : null}
        {cal ? <AgendaList theme={theme} date={today} events={cal.events} day={undefined} today={today} works={cal.works} empty="今天飞书日历上没有安排" /> : null}
        {cal ? <Upcoming theme={theme} events={cal.events.filter((e) => e.date > today && !e.declined).slice(0, 5)} /> : null}
      </Panel>
    </View>
  );
}
