import { openExternalUrl } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Brief, InputState } from "../../shared/input";
import { BLOCKS } from "../palette";
import { FONTS } from "../web";
import { Display, Panel, type Theme } from "../home/ui";
import { FeedView, SourcesView } from "../input/AiTab";
import { InputPage } from "./Frame";
import { ProxiedImage } from "../input/ProxiedImage";

type BriefItem = Brief["sections"][number]["items"][number];
type Tint = { bg: string; ink: string; muted: string };
const TINTS: Tint[] = [BLOCKS.lilac, BLOCKS.mint, BLOCKS.tangerine, BLOCKS.lemon];

/** A picture from the article, or a tinted panel with the source name when it has none (or it fails). */
function Picture({ uri, height, label, tint, radius = 18 }: { uri: string; height: number; label: string; tint: Tint; radius?: number }) {
  const placeholder = (
    <View style={{ height, borderRadius: radius, backgroundColor: tint.bg, padding: 14, justifyContent: "flex-end", overflow: "hidden" }}>
      <Text numberOfLines={1} style={{ color: tint.muted, fontFamily: FONTS.script, fontSize: 30, fontWeight: "600" }}>
        {label}
      </Text>
    </View>
  );
  return (
    <ProxiedImage
      key={uri}
      uri={uri}
      label={label}
      style={{ width: "100%", height, borderRadius: radius, backgroundColor: tint.bg }}
      fallback={placeholder}
    />
  );
}

function Chip({ label, url, theme }: { label: string; url: string; theme: Theme }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(url)} style={{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: theme.colors.surface2, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: 11.5 }}>{label}</Text>
      <Icon name="ArrowUpRight" size={11} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

function StoryCard({ it, theme, tint, wide }: { it: BriefItem; theme: Theme; tint: Tint; wide: boolean }) {
  const first = it.links[0];
  return (
    <View style={{ flexBasis: wide ? "48%" : "100%", flexGrow: 1, backgroundColor: theme.colors.surface1, borderRadius: 24, borderWidth: 1, borderColor: theme.colors.border, padding: 12, gap: 10 }}>
      <Pressable accessibilityRole="link" disabled={!first} onPress={() => first && void openExternalUrl(first.url)}>
        <Picture uri={it.image} height={170} label={first?.label ?? "AI"} tint={tint} />
      </Pressable>
      <View style={{ paddingHorizontal: 6, paddingBottom: 6, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 15.5, fontWeight: "700", lineHeight: 22 }}>{it.title}</Text>
          {it.sources > 1 ? (
            <Text style={{ color: BLOCKS.tangerine.ink, backgroundColor: BLOCKS.tangerine.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, fontSize: 11, fontWeight: "700", overflow: "hidden" }}>
              {it.sources} 个来源
            </Text>
          ) : null}
        </View>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 20 }}>{it.summary}</Text>
        {it.why ? <Text style={{ color: theme.colors.accent, fontSize: 12.5, lineHeight: 18 }}>→ {it.why}</Text> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
          {it.links.map((l) => (
            <Chip key={l.url} label={l.label} url={l.url} theme={theme} />
          ))}
        </View>
      </View>
    </View>
  );
}

function Magazine({ state, theme, compact }: { state: InputState; theme: Theme; compact: boolean }) {
  const brief = state.ai.brief;
  if (!brief) {
    return (
      <Panel theme={theme} style={{ gap: 8 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 16, fontWeight: "600" }}>还没有早报</Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>每天 08:00（北京时间）自动生成；也可以点右上角先跑一次。</Text>
      </Panel>
    );
  }
  const cover = brief.mustRead?.image || brief.sections.flatMap((s) => s.items).find((i) => i.image)?.image || "";
  const c = BLOCKS.lemon;
  return (
    <View style={{ gap: 26 }}>
      {/* cover */}
      <View style={{ flexDirection: compact ? "column" : "row", gap: 16, backgroundColor: c.bg, borderRadius: 30, padding: 14 }}>
        <View style={{ flex: compact ? undefined : 1.1 }}>
          <Picture uri={cover} height={compact ? 200 : 330} label="Morning Brief" tint={BLOCKS.onyx} radius={22} />
        </View>
        <View style={{ flex: 1, padding: compact ? 6 : 14, gap: 12, justifyContent: "center" }}>
          <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: "700", letterSpacing: 1.4 }}>
            {brief.date} · {brief.candidates} 条入选 · {brief.editedBy ? `${brief.editedBy}改过` : brief.model}
          </Text>
          <Display size={compact ? 26 : 34} color={c.ink} weight="400">
            {brief.headline}
          </Display>
          <Text style={{ color: c.ink, fontSize: 13.5, lineHeight: 22 }}>{brief.overview}</Text>
          {brief.mustRead ? (
            <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(brief.mustRead!.url)} style={{ backgroundColor: c.ink, borderRadius: 18, padding: 14, gap: 4 }}>
              <Text style={{ color: c.bg, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>今天最值得读 ↗</Text>
              <Text style={{ color: "#fff", fontSize: 14.5, fontWeight: "600" }}>{brief.mustRead.title}</Text>
              <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12.5, lineHeight: 18 }}>{brief.mustRead.reason}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {brief.sections.map((section, si) => (
        <View key={section.title} style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 20, fontWeight: "700" }}>{section.title}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: theme.colors.border }} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{section.items.length} 条</Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
            {section.items.map((it, i) => (
              <StoryCard key={i} it={it} theme={theme} tint={TINTS[(si + i) % TINTS.length]} wide={!compact} />
            ))}
          </View>
        </View>
      ))}
      {!brief.imagesAt ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>正在从原文找配图，稍后自动出现。</Text> : null}
    </View>
  );
}

export function BriefPage({ theme, compact }: { theme: Theme; compact: boolean }) {
  const [date, setDate] = useState<string | undefined>(undefined);
  const [view, setView] = useState<"brief" | "feed" | "sources">("brief");
  const tab = (v: typeof view, label: string) => (
    <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: view === v }} onPress={() => setView(v)} style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: "center", backgroundColor: view === v ? theme.colors.foreground : theme.colors.surface2 }}>
      <Text style={{ color: view === v ? theme.colors.surface1 : theme.colors.foregroundMuted, fontSize: 12.5, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <InputPage
      theme={theme}
      en="Morning Brief"
      quote="苟日新，日日新，又日新"
      marker={BLOCKS.lemon.bg}
      task="brief"
      runLabel="拉取并重写今天早报"
      briefDate={date}
      extra={(state, run, busy) =>
        state?.ai.brief ? (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => run("projects")} style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: theme.colors.surface2, borderRadius: 999, paddingHorizontal: 14, height: 34, opacity: busy ? 0.6 : 1 }}>
            <Icon name="Sparkles" size={13} color={theme.colors.foreground} />
            <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "700" }}>
              {state.ai.brief.sections.some((s) => /^今日好项目|^本周新项目|^本周新作|^Hugging Face/.test(s.title)) ? "刷新新项目" : "补上新项目"}
            </Text>
          </Pressable>
        ) : null
      }
    >
      {(state, refresh) => {
        const dates = state.ai.briefDates;
        const idx = state.ai.brief ? dates.indexOf(state.ai.brief.date) : -1;
        const arrow = (icon: string, a11y: string, target: string | undefined) => (
          <Pressable accessibilityRole="button" accessibilityLabel={a11y} disabled={!target} onPress={() => target && setDate(target)} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center", opacity: target ? 1 : 0.35 }}>
            <Icon name={icon} size={15} color={theme.colors.foreground} />
          </Pressable>
        );
        return (
          <View style={{ gap: 18 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              {tab("brief", "早报")}
              {tab("feed", "48 小时信息流")}
              {tab("sources", "信源")}
              <View style={{ flex: 1 }} />
              {view === "brief" && state.ai.brief ? (
                <>
                  {arrow("ChevronLeft", "前一天", idx >= 0 ? dates[idx + 1] : undefined)}
                  <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600", minWidth: 44, textAlign: "center" }}>{state.ai.brief.date.slice(5)}</Text>
                  {arrow("ChevronRight", "后一天", idx > 0 ? dates[idx - 1] : undefined)}
                </>
              ) : null}
            </View>
            {view === "brief" ? <Magazine state={state} theme={theme} compact={compact} /> : view === "feed" ? <FeedView state={state} theme={theme} onChanged={refresh} /> : <SourcesView state={state} theme={theme} />}
          </View>
        );
      }}
    </InputPage>
  );
}
