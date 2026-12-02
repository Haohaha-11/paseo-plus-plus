import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ieltsProfileRpc, ieltsTaskRpc, ieltsWordRpc, type InputState } from "../../shared/input";
import { BLOCKS } from "../palette";
import { Block, Display, Panel, Pill, type Theme } from "../home/ui";

const SKILL: Record<string, { label: string; icon: string }> = {
  listening: { label: "听力", icon: "Headphones" },
  reading: { label: "阅读", icon: "BookOpen" },
  writing: { label: "写作", icon: "PenLine" },
  speaking: { label: "口语", icon: "Mic" },
  vocab: { label: "词汇", icon: "Languages" },
  review: { label: "复盘", icon: "RotateCcw" },
};

type Word = { word: string; phonetic: string; pos: string; meaningZh: string; collocation: string; example: string };

function WordCard({ w, theme, onResult, busy }: { w: Word; theme: Theme; onResult?: (r: "know" | "forgot") => void; busy?: boolean }) {
  const [shown, setShown] = useState(!onResult);
  return (
    <Pressable onPress={() => setShown(true)} style={{ backgroundColor: theme.colors.surface2, borderRadius: 18, padding: 14, gap: 4, flexBasis: 220, flexGrow: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 17, fontWeight: "700" }}>{w.word}</Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          {w.phonetic} {w.pos}
        </Text>
      </View>
      {shown ? (
        <>
          <Text style={{ color: theme.colors.foreground, fontSize: 13.5 }}>{w.meaningZh}</Text>
          {w.collocation ? <Text style={{ color: theme.colors.accent, fontSize: 12 }}>{w.collocation}</Text> : null}
          {w.example ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 18, fontStyle: "italic" }}>{w.example}</Text> : null}
        </>
      ) : (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>先回忆意思，再点开看</Text>
      )}
      {onResult && shown ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
          <Pill icon="Check" label="记得" onPress={() => onResult("know")} color={BLOCKS.mint.ink} bg={BLOCKS.mint.bg} disabled={busy} />
          <Pill icon="RotateCcw" label="忘了" onPress={() => onResult("forgot")} color={BLOCKS.tangerine.ink} bg={BLOCKS.tangerine.bg} disabled={busy} />
        </View>
      ) : null}
    </Pressable>
  );
}

function ProfileEditor({ state, theme, onSaved }: { state: InputState; theme: Theme; onSaved: () => void }) {
  const p = state.ielts.profile;
  const [target, setTarget] = useState(String(p.targetBand));
  const [exam, setExam] = useState(p.examDate);
  const [minutes, setMinutes] = useState(String(p.dailyMinutes));
  const [current, setCurrent] = useState(p.currentBand);
  const save = useRpc(ieltsProfileRpc);
  const toast = useToast();
  const m = useMutation({
    mutationFn: save,
    onSuccess(r) {
      toast.show(r.message, { variant: r.ok ? "success" : "error" });
      onSaved();
    },
  });
  const field = (label: string, value: string, set: (v: string) => void, placeholder: string) => (
    <View style={{ flexBasis: 140, flexGrow: 1, gap: 4 }}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>{label}</Text>
      <TextInput value={value} onChangeText={set} placeholder={placeholder} placeholderTextColor={theme.colors.foregroundMuted} style={{ color: theme.colors.foreground, backgroundColor: theme.colors.surface2, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 }} />
    </View>
  );
  const examOk = !exam || /^\d{4}-\d{2}-\d{2}$/.test(exam);
  return (
    <Panel theme={theme} style={{ gap: 10 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>我的目标</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {field("目标总分", target, setTarget, "7")}
        {field("考试日期（YYYY-MM-DD）", exam, setExam, "还没报名就空着")}
        {field("每天分钟数", minutes, setMinutes, "60")}
        {field("当前水平", current, setCurrent, "未测 / 6.0")}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pill
          icon="Save"
          label={m.isPending ? "保存中" : "保存，明天的计划按这个排"}
          disabled={m.isPending || !examOk}
          onPress={() =>
            m.mutate({ targetBand: Number(target) || p.targetBand, examDate: exam.trim(), dailyMinutes: Number(minutes) || p.dailyMinutes, currentBand: current.trim() || "未测" })
          }
          color={theme.colors.surface0}
          bg={theme.colors.foreground}
        />
        {!examOk ? <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>日期格式不对</Text> : null}
      </View>
    </Panel>
  );
}

export function IeltsTab({ state, theme, compact, onChanged }: { state: InputState; theme: Theme; compact: boolean; onChanged: () => void }) {
  const { plan, stats, due, profile } = state.ielts;
  const taskRpc = useRpc(ieltsTaskRpc);
  const wordRpc = useRpc(ieltsWordRpc);
  const toggle = useMutation({ mutationFn: taskRpc, onSuccess: onChanged });
  const review = useMutation({ mutationFn: wordRpc, onSuccess: onChanged });
  const c = BLOCKS.lilac;
  const doneCount = plan?.tasks.filter((t) => t.done).length ?? 0;
  const minutes = plan?.tasks.reduce((s, t) => s + t.minutes, 0) ?? 0;
  const half = compact ? { width: "100%" as const } : { flexBasis: "48%" as const, flexGrow: 1 };

  return (
    <View style={{ gap: 14 }}>
      <Block name="lilac" title={`雅思 ${profile.testType} · 目标 ${profile.targetBand}`} subtitle={plan ? plan.focus : "今天的计划 06:30 自动生成"}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18 }}>
          {[
            [stats.daysToExam === null ? "—" : String(stats.daysToExam), stats.daysToExam === null ? "还没定考试日期" : "天后考试"],
            [String(stats.streak), "天连续学习"],
            [`${doneCount}/${plan?.tasks.length ?? 0}`, `今日任务 · ${minutes} 分钟`],
            [String(due.length), "个单词待复习"],
            [String(stats.wordsMastered), `已掌握 / ${stats.wordsLearning + stats.wordsMastered} 词`],
          ].map(([value, label]) => (
            <View key={label}>
              <Display size={30} color={c.ink} weight="400">
                {value}
              </Display>
              <Text style={{ color: c.muted, fontSize: 11.5 }}>{label}</Text>
            </View>
          ))}
        </View>
        {plan?.summary ? <Text style={{ color: c.ink, fontSize: 13, lineHeight: 20 }}>{plan.summary}</Text> : null}
      </Block>

      {plan ? (
        <Panel theme={theme} style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>今日任务</Text>
          {plan.tasks.map((t) => (
            <View key={t.id} style={{ flexDirection: "row", gap: 12, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 10 }}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} onPress={() => toggle.mutate({ taskId: t.id, done: !t.done })} hitSlop={8}>
                <Icon name={t.done ? "CircleCheck" : "Circle"} size={20} color={t.done ? theme.colors.statusSuccess : theme.colors.foregroundMuted} />
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Icon name={SKILL[t.skill]?.icon ?? "Circle"} size={14} color={theme.colors.accent} />
                  <Text style={{ color: theme.colors.foreground, fontSize: 14, fontWeight: "600", textDecorationLine: t.done ? "line-through" : "none" }}>{t.title}</Text>
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>
                    {SKILL[t.skill]?.label} · {t.minutes} 分钟
                  </Text>
                </View>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, lineHeight: 19 }}>{t.detail}</Text>
                {t.resource ? (
                  <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(t.resource!.url)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={{ color: theme.colors.accent, fontSize: 12.5, fontWeight: "600" }}>{t.resource.label}</Text>
                    <Icon name="ArrowUpRight" size={12} color={theme.colors.accent} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
        </Panel>
      ) : (
        <Panel theme={theme}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>今天的计划还没生成。点上面的「更新」或等 06:30 自动生成。</Text>
        </Panel>
      )}

      {due.length ? (
        <Panel theme={theme} style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>到期复习 · {due.length} 个</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {due.slice(0, 12).map((w) => (
              <WordCard key={w.word} w={w} theme={theme} busy={review.isPending} onResult={(result) => review.mutate({ word: w.word, result })} />
            ))}
          </View>
        </Panel>
      ) : null}

      {plan?.newWords.length ? (
        <Panel theme={theme} style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>今日新词 · {plan.newWords.length} 个（明天开始复习）</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {plan.newWords.map((w) => (
              <WordCard key={w.word} w={w} theme={theme} />
            ))}
          </View>
        </Panel>
      ) : null}

      {plan ? (
        <View style={{ flexDirection: compact ? "column" : "row", gap: 14 }}>
          <View style={half}>
            <Block name="mint" title={`写作 · ${plan.writing.task}`}>
              <Text style={{ color: BLOCKS.mint.ink, fontSize: 14, lineHeight: 21 }}>{plan.writing.prompt}</Text>
              {plan.writing.tips.map((tip) => (
                <Text key={tip} style={{ color: BLOCKS.mint.muted, fontSize: 12.5, lineHeight: 19 }}>
                  · {tip}
                </Text>
              ))}
            </Block>
          </View>
          <View style={half}>
            <Block name="tangerine" title={`口语 · ${plan.speaking.part}`}>
              <Text style={{ color: BLOCKS.tangerine.ink, fontSize: 14, fontWeight: "600", lineHeight: 21 }}>{plan.speaking.cue}</Text>
              {plan.speaking.points.map((pt) => (
                <Text key={pt} style={{ color: BLOCKS.tangerine.ink, fontSize: 12.5 }}>
                  · {pt}
                </Text>
              ))}
              {plan.speaking.followUps.length ? (
                <Text style={{ color: BLOCKS.tangerine.muted, fontSize: 12.5, lineHeight: 19 }}>Part 3：{plan.speaking.followUps.join(" / ")}</Text>
              ) : null}
            </Block>
          </View>
        </View>
      ) : null}

      <ProfileEditor key={JSON.stringify(profile)} state={state} theme={theme} onSaved={onChanged} />

      <Panel theme={theme} style={{ gap: 8 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>官方与免费资料</Text>
        {state.ielts.resources.map((r) => (
          <Pressable key={r.url} accessibilityRole="link" onPress={() => void openExternalUrl(r.url)} style={{ gap: 2, paddingVertical: 4 }}>
            <Text style={{ color: theme.colors.accent, fontSize: 13.5, fontWeight: "600" }}>{r.label} ↗</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{r.note}</Text>
          </Pressable>
        ))}
      </Panel>
    </View>
  );
}
