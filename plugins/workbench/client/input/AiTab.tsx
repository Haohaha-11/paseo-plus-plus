import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { aiFeedbackRpc, type InputState } from "../../shared/input";
import { BLOCKS } from "../palette";
import { Block, Display, Panel, Pill, type Theme } from "../home/ui";

const TIER_LABEL: Record<string, string> = { T1: "官方", T1_5: "精选", T2: "媒体", R: "论文" };

function ago(iso: string) {
  if (!iso) return "还没拉取过";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${m} 分钟前`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} 小时前` : `${Math.round(h / 24)} 天前`;
}

function BriefView({ state, theme, compact, onDate }: { state: InputState; theme: Theme; compact: boolean; onDate: (d: string) => void }) {
  const brief = state.ai.brief;
  const dates = state.ai.briefDates;
  const idx = brief ? dates.indexOf(brief.date) : -1;
  const c = BLOCKS.lemon;
  if (!brief) {
    return (
      <Panel theme={theme} style={{ gap: 8 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>还没有早报</Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>每天 08:00（北京时间）自动生成；也可以点上面的「更新」先跑一次。</Text>
      </Panel>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      <Block
        name="lemon"
        title={`早报 · ${brief.date}`}
        subtitle={`${brief.candidates} 条入选候选 · ${brief.editedBy ? `${brief.editedBy}改过` : brief.model}`}
        right={
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Pressable accessibilityLabel="前一天" disabled={idx < 0 || idx >= dates.length - 1} onPress={() => onDate(dates[idx + 1])} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.chip, alignItems: "center", justifyContent: "center", opacity: idx >= dates.length - 1 ? 0.4 : 1 }}>
              <Icon name="ChevronLeft" size={16} color={c.ink} />
            </Pressable>
            <Pressable accessibilityLabel="后一天" disabled={idx <= 0} onPress={() => onDate(dates[idx - 1])} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.chip, alignItems: "center", justifyContent: "center", opacity: idx <= 0 ? 0.4 : 1 }}>
              <Icon name="ChevronRight" size={16} color={c.ink} />
            </Pressable>
          </View>
        }
      >
        <Display size={compact ? 24 : 30} color={c.ink} weight="400">
          {brief.headline}
        </Display>
        <Text style={{ color: c.ink, fontSize: 13.5, lineHeight: 21 }}>{brief.overview}</Text>
        {brief.mustRead ? (
          <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(brief.mustRead!.url)} style={{ backgroundColor: c.ink, borderRadius: 18, padding: 14, gap: 4 }}>
            <Text style={{ color: c.bg, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>今天最值得读</Text>
            <Text style={{ color: "#fff", fontSize: 14.5, fontWeight: "600" }}>{brief.mustRead.title}</Text>
            <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12.5 }}>{brief.mustRead.reason}</Text>
          </Pressable>
        ) : null}
      </Block>
      {brief.sections.map((section) => (
        <Panel key={section.title} theme={theme} style={{ gap: 12 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>{section.title}</Text>
          {section.items.map((it, i) => (
            <View key={i} style={{ gap: 4, borderTopWidth: i ? 1 : 0, borderTopColor: theme.colors.border, paddingTop: i ? 12 : 0 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 14.5, fontWeight: "600", lineHeight: 21 }}>{it.title}</Text>
                {it.sources > 1 ? (
                  <Text style={{ color: BLOCKS.tangerine.ink, backgroundColor: BLOCKS.tangerine.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, fontSize: 11, fontWeight: "700", overflow: "hidden" }}>
                    {it.sources} 个来源
                  </Text>
                ) : null}
              </View>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 20 }}>{it.summary}</Text>
              {it.why ? <Text style={{ color: theme.colors.accent, fontSize: 12.5 }}>→ {it.why}</Text> : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
                {it.links.map((l) => (
                  <Pressable key={l.url} accessibilityRole="link" onPress={() => void openExternalUrl(l.url)} style={{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: theme.colors.surface2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: theme.colors.foreground, fontSize: 11.5 }}>{l.label}</Text>
                    <Icon name="ArrowUpRight" size={11} color={theme.colors.foregroundMuted} />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </Panel>
      ))}
    </View>
  );
}

export function FeedView({ state, theme, onChanged }: { state: InputState; theme: Theme; onChanged: () => void }) {
  const [onlySelected, setOnlySelected] = useState(true);
  const feedback = useRpc(aiFeedbackRpc);
  const vote = useMutation({ mutationFn: feedback, onSuccess: onChanged });
  const items = state.ai.items.filter((i) => !onlySelected || i.selected);
  return (
    <Panel theme={theme} style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>48 小时信息流</Text>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {[true, false].map((v) => (
            <Pressable key={String(v)} onPress={() => setOnlySelected(v)} style={{ backgroundColor: onlySelected === v ? BLOCKS.lemon.bg : theme.colors.surface2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ color: onlySelected === v ? BLOCKS.lemon.ink : theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>{v ? `精选 ${state.ai.items.filter((i) => i.selected).length}` : `≥50 分 ${state.ai.items.length}`}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>👍 👎 会记下来，每日 AI 会话用它调整选题口味。</Text>
      {items.map((i) => (
        <View key={i.id} style={{ flexDirection: "row", gap: 12, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 12 }}>
          <View style={{ width: 42, alignItems: "center" }}>
            <Display size={22} color={theme.colors.foreground} weight="400">
              {i.score ?? "–"}
            </Display>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>{TIER_LABEL[i.tier] ?? i.tier}</Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(i.url)}>
              <Text style={{ color: theme.colors.foreground, fontSize: 14, fontWeight: "600", lineHeight: 20 }}>{i.titleZh || i.title}</Text>
            </Pressable>
            {i.summaryZh ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, lineHeight: 19 }}>{i.summaryZh}</Text> : null}
            {i.why ? <Text style={{ color: theme.colors.accent, fontSize: 12 }}>→ {i.why}</Text> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                {i.sourceName} · {ago(i.publishedAt)}
              </Text>
              <View style={{ flex: 1 }} />
              {(["up", "down"] as const).map((v) => (
                <Pressable
                  key={v}
                  accessibilityLabel={v === "up" ? "想多看这类" : "不想看这类"}
                  onPress={() => vote.mutate({ itemId: i.id, value: i.feedback === v ? null : v })}
                  hitSlop={6}
                >
                  <Icon name={v === "up" ? "ThumbsUp" : "ThumbsDown"} size={15} color={i.feedback === v ? (v === "up" ? theme.colors.statusSuccess : theme.colors.statusDanger) : theme.colors.foregroundMuted} />
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      ))}
      {items.length === 0 ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>48 小时内还没有条目，点「更新」拉一次。</Text> : null}
    </Panel>
  );
}

export function SourcesView({ state, theme }: { state: InputState; theme: Theme }) {
  const [open, setOpen] = useState(false);
  const failing = state.ai.sources.filter((s) => s.enabled && s.lastError);
  return (
    <Panel theme={theme} style={{ gap: 10 }}>
      <Pressable onPress={() => setOpen((v) => !v)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>
          信源 {state.ai.sources.filter((s) => s.enabled).length} 个 · 上次拉取 {ago(state.ai.lastCollectAt)}
          {failing.length ? ` · ${failing.length} 个出错` : ""}
        </Text>
        <Icon name={open ? "ChevronUp" : "ChevronDown"} size={16} color={theme.colors.foregroundMuted} />
      </Pressable>
      {open
        ? state.ai.sources.map((s) => (
            <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: !s.enabled ? theme.colors.border : s.lastError ? theme.colors.statusDanger : s.lastOkAt ? theme.colors.statusSuccess : theme.colors.foregroundMuted }} />
              <Text style={{ flex: 1, color: s.enabled ? theme.colors.foreground : theme.colors.foregroundMuted, fontSize: 12.5 }}>
                {s.name} <Text style={{ color: theme.colors.foregroundMuted }}>{TIER_LABEL[s.tier]}</Text>
              </Text>
              <Text numberOfLines={1} style={{ color: s.lastError ? theme.colors.statusDanger : theme.colors.foregroundMuted, fontSize: 11.5, maxWidth: "50%" }}>
                {!s.enabled ? "已停用" : s.lastError || (s.lastOkAt ? `上次新增 ${s.lastNew}` : "未拉取")}
              </Text>
            </View>
          ))
        : null}
    </Panel>
  );
}

export function AiTab({ state, theme, compact, onDate, onChanged }: { state: InputState; theme: Theme; compact: boolean; onDate: (d: string) => void; onChanged: () => void }) {
  const [view, setView] = useState<"brief" | "feed">("brief");
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pill label="早报" onPress={() => setView("brief")} color={view === "brief" ? BLOCKS.lemon.ink : theme.colors.foregroundMuted} bg={view === "brief" ? BLOCKS.lemon.bg : theme.colors.surface2} />
        <Pill label="信息流" onPress={() => setView("feed")} color={view === "feed" ? BLOCKS.lemon.ink : theme.colors.foregroundMuted} bg={view === "feed" ? BLOCKS.lemon.bg : theme.colors.surface2} />
      </View>
      {view === "brief" ? <BriefView state={state} theme={theme} compact={compact} onDate={onDate} /> : <FeedView state={state} theme={theme} onChanged={onChanged} />}
      <SourcesView state={state} theme={theme} />
    </View>
  );
}
