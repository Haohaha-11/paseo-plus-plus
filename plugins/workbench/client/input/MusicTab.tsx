import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { musicActionRpc, type InputState } from "../../shared/input";
import { BLOCKS } from "../palette";
import { Block, Display, Panel, Pill, type Theme } from "../home/ui";

export function MusicTab({ state, theme, onChanged }: { state: InputState; theme: Theme; onChanged: () => void }) {
  const m = state.music;
  const action = useRpc(musicActionRpc);
  const toast = useToast();
  const act = useMutation({
    mutationFn: action,
    onSuccess(r) {
      if (r.message) toast.show(r.message, { variant: r.ok ? "success" : "error" });
      onChanged();
    },
  });
  const [note, setNote] = useState("");
  const [answers, setAnswers] = useState<Record<number, boolean>>({});
  const current = m.curriculum.find((l) => l.id === m.currentId);
  const index = m.curriculum.findIndex((l) => l.id === m.currentId);
  const units = [...new Set(m.curriculum.map((l) => l.unit))];
  const c = BLOCKS.onyx;

  return (
    <View style={{ gap: 14 }}>
      <Panel theme={theme} style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>说唱 beat 乐理路线</Text>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
            已完成 {m.completed}/{m.curriculum.length}
          </Text>
        </View>
        {units.map((unit) => (
          <View key={unit} style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, width: 104 }}>{unit}</Text>
            {m.curriculum
              .filter((l) => l.unit === unit)
              .map((l) => {
                const active = l.id === m.currentId;
                return (
                  <Pressable
                    key={l.id}
                    accessibilityLabel={`${l.title}${l.done ? "（已完成）" : ""}`}
                    onPress={() => act.mutate({ action: "goto", lessonId: l.id })}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: active ? BLOCKS.lemon.bg : l.done ? BLOCKS.mint.bg : theme.colors.surface2,
                      borderWidth: active ? 0 : 1,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: active ? "700" : "500", color: active ? BLOCKS.lemon.ink : l.done ? BLOCKS.mint.ink : theme.colors.foregroundMuted }}>
                      {l.done ? "✓ " : ""}
                      {l.title}
                    </Text>
                  </Pressable>
                );
              })}
          </View>
        ))}
      </Panel>

      {current ? (
        <Block name="onyx" title={`第 ${index + 1} 课 · ${current.title}`} subtitle={`${current.unit} · 对应流程「${current.pipelineStep}」`}>
          <Display size={22} color={c.ink} weight="400">
            {current.goal}
          </Display>
          {m.content ? <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 21 }}>{m.content.intro}</Text> : <Text style={{ color: c.muted, fontSize: 13 }}>这一课的内容正在准备，稍后刷新。</Text>}
        </Block>
      ) : null}

      {m.content ? (
        <>
          <Panel theme={theme} style={{ gap: 12 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>概念</Text>
            {m.content.concepts.map((cpt, i) => (
              <View key={i} style={{ gap: 4, borderTopWidth: i ? 1 : 0, borderTopColor: theme.colors.border, paddingTop: i ? 10 : 0 }}>
                <Text style={{ color: theme.colors.foreground, fontSize: 14, fontWeight: "600" }}>{cpt.title}</Text>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 20 }}>{cpt.body}</Text>
                {cpt.example ? (
                  <Text style={{ color: BLOCKS.lemon.ink, backgroundColor: BLOCKS.lemon.bg, borderRadius: 12, padding: 10, fontSize: 12.5, lineHeight: 19, overflow: "hidden" }}>{cpt.example}</Text>
                ) : null}
              </View>
            ))}
          </Panel>

          <Block name="tangerine" title={`练习 · ${m.content.exercise.title}`} subtitle="在 FL Studio 里做，做完一步勾一步">
            {m.content.exercise.steps.map((step, i) => {
              const done = m.stepsDone.includes(i);
              return (
                <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: done }} onPress={() => act.mutate({ action: "step", lessonId: m.currentId, index: i, done: !done })} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                  <Icon name={done ? "CircleCheck" : "Circle"} size={18} color={BLOCKS.tangerine.ink} />
                  <Text style={{ flex: 1, color: BLOCKS.tangerine.ink, fontSize: 13, lineHeight: 20, opacity: done ? 0.55 : 1 }}>{step}</Text>
                </Pressable>
              );
            })}
          </Block>

          {m.content.listening ? (
            <Panel theme={theme} style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>听辨 / 读谱</Text>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 20 }}>{m.content.listening}</Text>
            </Panel>
          ) : null}

          {m.content.drill.length ? (
            <Panel theme={theme} style={{ gap: 10 }}>
              <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>快问快答（先想再点开）</Text>
              {m.content.drill.map((d, i) => (
                <Pressable key={i} onPress={() => setAnswers((a) => ({ ...a, [i]: !a[i] }))} style={{ gap: 4 }}>
                  <Text style={{ color: theme.colors.foreground, fontSize: 13.5 }}>
                    {i + 1}. {d.q}
                  </Text>
                  <Text style={{ color: answers[i] ? theme.colors.statusSuccess : theme.colors.foregroundMuted, fontSize: 12.5 }}>{answers[i] ? d.a : "点开看答案"}</Text>
                </Pressable>
              ))}
            </Panel>
          ) : null}

          <Panel theme={theme} style={{ gap: 10 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>学完这一课</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              multiline
              placeholder="一句笔记：哪里卡住、做出了什么（会影响后面课程的讲法）"
              placeholderTextColor={theme.colors.foregroundMuted}
              style={{ minHeight: 60, color: theme.colors.foreground, backgroundColor: theme.colors.surface2, borderRadius: 14, padding: 10, fontSize: 13, textAlignVertical: "top" }}
            />
            <Pill
              icon="Check"
              label={act.isPending ? "保存中" : "完成，进入下一课"}
              disabled={act.isPending}
              onPress={() => {
                act.mutate({ action: "complete", lessonId: m.currentId, note: note.trim() });
                setNote("");
                setAnswers({});
              }}
              color={BLOCKS.lemon.ink}
              bg={BLOCKS.lemon.bg}
            />
          </Panel>
        </>
      ) : null}

      <Panel theme={theme} style={{ gap: 8 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>资料</Text>
        {m.resources.map((r) => (
          <Pressable key={r.url} accessibilityRole="link" onPress={() => void openExternalUrl(r.url)} style={{ gap: 2, paddingVertical: 4 }}>
            <Text style={{ color: theme.colors.accent, fontSize: 13.5, fontWeight: "600" }}>{r.label} ↗</Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{r.note}</Text>
          </Pressable>
        ))}
      </Panel>
    </View>
  );
}
