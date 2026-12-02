import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { ProxiedImage } from "./ProxiedImage";
import { go, type View as Page } from "../nav";
import { BLOCKS } from "../palette";
import { useInputState } from "./InputView";
import type { Theme } from "../home/ui";

/** The input module on the home page: one card per area; a card opens its page inside the app. */
export function TodayInputStrip({ theme, compact }: { theme: Theme; compact: boolean }) {
  const { data } = useInputState();
  if (!data) return <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>读取输入模块…</Text>;
  const plan = data.ielts.plan;
  const lessonIdx = data.music.curriculum.findIndex((l) => l.id === data.music.currentId);
  const lesson = data.music.curriculum[lessonIdx];
  const brief = data.ai.brief;
  const thumb = brief?.mustRead?.image || brief?.sections.flatMap((s) => s.items).find((i) => i.image)?.image || "";
  const cards: Array<{ key: Page; block: (typeof BLOCKS)[keyof typeof BLOCKS]; icon: string; label: string; text: string; foot: string; thumb?: string }> = [
    {
      key: "brief",
      block: BLOCKS.lemon,
      icon: "Newspaper",
      label: brief ? `AI 早报 · ${brief.date.slice(5)}` : "AI 早报",
      text: brief?.headline || "每天 08:00 生成",
      foot: brief ? `${brief.sections.reduce((n, s) => n + s.items.length, 0)} 条 · 图文版` : "打开",
      thumb,
    },
    {
      key: "ielts",
      block: BLOCKS.lilac,
      icon: "Languages",
      label: `雅思 · ${data.ielts.stats.daysToExam !== null ? `距考试 ${data.ielts.stats.daysToExam} 天` : "今日计划"}`,
      text: plan?.focus ?? "06:30 生成今日计划",
      foot: `${plan ? `${plan.tasks.filter((t) => t.done).length}/${plan.tasks.length} 任务 · ` : ""}${data.ielts.due.length} 词待复习`,
    },
    {
      key: "music",
      block: BLOCKS.onyx,
      icon: "Music",
      label: `乐理 · 第 ${lessonIdx + 1}/${data.music.curriculum.length} 课`,
      text: lesson?.title ?? "",
      foot: `已学完 ${data.music.completed} 课`,
    },
  ];
  return (
    <View style={{ flexDirection: compact ? "column" : "row", gap: 12 }}>
      {cards.map((c) => (
        <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={`打开 ${c.label}`} onPress={() => go(c.key)} style={{ flex: compact ? undefined : 1 }}>
          <View style={{ backgroundColor: c.block.bg, borderRadius: 24, padding: 18, gap: 8, minHeight: 138, flexDirection: "row" }}>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name={c.icon} size={14} color={c.block.ink} />
                <Text style={{ color: c.block.muted, fontSize: 11.5, fontWeight: "700" }}>{c.label}</Text>
              </View>
              <Text numberOfLines={3} style={{ color: c.block.ink, fontSize: 15.5, fontWeight: "700", lineHeight: 22 }}>
                {c.text}
              </Text>
              <View style={{ flex: 1 }} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ flex: 1, color: c.block.muted, fontSize: 11.5 }}>{c.foot}</Text>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.block.chip, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="ArrowRight" size={14} color={c.block.ink} />
                </View>
              </View>
            </View>
            {c.thumb ? <ProxiedImage key={c.thumb} uri={c.thumb} style={{ width: 86, height: 102, borderRadius: 16, marginLeft: 12, backgroundColor: c.block.chip }} /> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}
