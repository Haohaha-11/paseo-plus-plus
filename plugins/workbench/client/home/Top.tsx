import { openExternalUrl } from "@getpaseo/plugin/client";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Image, ImageBackground, Pressable, Text, View } from "react-native";
import type { Overview } from "../../shared/contracts";
import type { Flash } from "../flash";
import { go } from "../nav";
import { BLOCKS } from "../palette";
import { FONTS } from "../web";
import { CalendarPanel, useCalendarMonth, ymd } from "./Calendar";
import { Display, Panel, type Theme } from "./ui";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function useClock(ms = 15_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function greeting(now: Date) {
  const h = now.getHours();
  if (h < 6) return "Late night, Hao.";
  if (h < 12) return "Good morning, Hao.";
  if (h < 18) return "Good afternoon, Hao.";
  return "Good evening, Hao.";
}

/* ------------------------------------------------------------------ */
/* Top bar: date (opens the calendar) · time · settings                 */
/* ------------------------------------------------------------------ */

export function TopBar({ theme, compact, now, flash }: { theme: Theme; compact: boolean; now: Date; flash: Flash | null }) {
  const [open, setOpen] = useState(false);
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const today = ymd(now);
  const month = useCalendarMonth(now, 0);
  const cal = month.data?.ok ? month.data : null;
  const events = cal?.events.filter((e) => e.date === today && !e.declined).length ?? 0;
  const day = cal?.days.find((d) => d.date === today);
  const todo = day ? day.tasks.filter((t) => !t.done).length : 0;
  const glance = cal ? [events ? `${events} 个日程` : "", todo ? `${todo} 项待办` : ""].filter(Boolean).join(" · ") || "今天没有日程" : "";

  return (
    <Panel theme={theme} style={{ borderRadius: 24, paddingVertical: 12, paddingHorizontal: compact ? 14 : 20, gap: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}>
        <View style={{ flex: 1, alignItems: "flex-start" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={open ? "收起日历" : "展开日历"}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((v) => !v)}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, paddingHorizontal: 10, marginLeft: -10, borderRadius: 16, backgroundColor: open ? theme.colors.surface2 : "transparent" }}
          >
            <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 10, backgroundColor: BLOCKS.tangerine.bg }} />
              <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "700", marginTop: 8, fontFamily: FONTS.display }}>{now.getDate()}</Text>
            </View>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: 13.5, fontWeight: "600" }}>
                  {compact ? `${now.getMonth() + 1}月${now.getDate()}日` : `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`} 星期{WEEKDAYS[now.getDay()]}
                </Text>
                <Icon name={open ? "ChevronUp" : "ChevronDown"} size={14} color={theme.colors.foregroundMuted} />
              </View>
              {flash ? (
                <Text numberOfLines={1} style={{ color: flash.ok ? theme.colors.statusSuccess : theme.colors.statusDanger, fontSize: 11.5, marginTop: 1 }}>
                  {flash.ok ? "✓ " : "✗ "}
                  {flash.text}
                </Text>
              ) : glance ? (
                <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 11.5, marginTop: 1 }}>
                  {glance}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </View>
        <Display size={compact ? 30 : 40} color={theme.colors.foreground} weight="400">
          {time}
        </Display>
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="工作台设置"
            onPress={() => go("settings")}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="Settings" size={18} color={theme.colors.foreground} />
          </Pressable>
        </View>
      </View>
      {open ? (
        <View style={{ borderTopWidth: 1, borderTopColor: theme.colors.border, marginTop: 12, paddingTop: 16 }}>
          <CalendarPanel theme={theme} compact={compact} now={now} />
        </View>
      ) : null}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Hero banner with an avatar that opens a profile card                 */
/* ------------------------------------------------------------------ */

function hostOf(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function LinkRow({ theme, icon, label, url }: { theme: Theme; icon: string; label: string; url: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void openExternalUrl(url)}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: theme.colors.border }}
    >
      <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: theme.colors.surface2, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={16} color={theme.colors.foreground} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: 13.5, fontWeight: "600" }}>{label}</Text>
        <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 11.5 }}>
          {hostOf(url)}
        </Text>
      </View>
      <Icon name="ArrowUpRight" size={15} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

function ProfileCard({ data, baseUrl, theme, open, onClose }: { data: Overview; baseUrl: string; theme: Theme; open: boolean; onClose: () => void }) {
  const homepage = data.home.homepageUrl;
  const github = data.home.social.platforms.find((p) => p.id === "github" && p.profileUrl);
  const socials = data.home.social.platforms.filter((p) => p.id !== "github" && p.connected && p.profileUrl);
  const links = data.home.quickLinks.filter((l) => l.url !== homepage && !/github\.com\/[^/]+\/?$/i.test(l.url));
  return (
    <Modal title="Hao" open={open} onOpenChange={(v) => !v && onClose()}>
      <Modal.Content style={{ backgroundColor: theme.colors.surface1 }}>
        <View style={{ alignItems: "center", gap: 6 }}>
          <View style={{ width: 92, height: 92, borderRadius: 46, overflow: "hidden", backgroundColor: "#F7F6F2", borderWidth: 3, borderColor: BLOCKS.lemon.bg }}>
            <Image source={{ uri: `${baseUrl}/me/avatar-photo.png` }} style={{ width: 86, height: 86 }} accessibilityLabel="头像" />
          </View>
          <Display size={26} color={theme.colors.foreground} weight="400">
            {data.me.nameZh} · {data.me.nameEn}
          </Display>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, textAlign: "center", lineHeight: 18 }}>{data.me.headline || data.home.tagline}</Text>
        </View>
        {homepage ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void openExternalUrl(homepage)}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: BLOCKS.lemon.bg, borderRadius: 999, paddingVertical: 13 }}
          >
            <Icon name="Globe" size={16} color={BLOCKS.lemon.ink} />
            <Text style={{ color: BLOCKS.lemon.ink, fontSize: 14, fontWeight: "700" }}>打开个人主页</Text>
            <Icon name="ArrowUpRight" size={15} color={BLOCKS.lemon.ink} />
          </Pressable>
        ) : null}
        <View>
          {github ? <LinkRow theme={theme} icon="GitBranch" label="GitHub" url={github.profileUrl} /> : null}
          {socials.map((p) => (
            <LinkRow key={p.id} theme={theme} icon="AtSign" label={p.name} url={p.profileUrl} />
          ))}
          {links.map((l) => (
            <LinkRow key={l.url} theme={theme} icon={/feishu/.test(l.url) ? "BookOpen" : "Link"} label={l.label} url={l.url} />
          ))}
        </View>
      </Modal.Content>
    </Modal>
  );
}

export function Hero({ data, baseUrl, compact, now, theme }: { data: Overview; baseUrl: string; compact: boolean; now: Date; theme: Theme }) {
  const lyric = data.owner.heroLyric.split(/(?<=，)/).filter(Boolean);
  const [profile, setProfile] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const size = compact ? 54 : 68;
  return (
    <>
    <ImageBackground
      source={{ uri: `${baseUrl}/bg/hero-light.jpg` }}
      resizeMode="cover"
      style={{ height: compact ? 270 : 290, borderRadius: 30, overflow: "hidden", backgroundColor: "#c9b8ef" }}
      imageStyle={{ borderRadius: 30 }}
    >
      {/* darken the bottom for the greeting, and the top right for the lyric */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "55%", backgroundColor: "rgba(0,0,0,0.16)" }} />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "30%", backgroundColor: "rgba(0,0,0,0.14)" }} />
      <View style={{ position: "absolute", right: 0, top: 0, width: "45%", height: "50%", backgroundColor: "rgba(24,16,48,0.16)", borderBottomLeftRadius: 200 }} />

      {lyric.length ? (
        <View style={{ position: "absolute", right: compact ? 20 : 36, top: compact ? 22 : 24, transform: [{ rotate: "-2deg" }] }}>
          {lyric.map((line) => (
            <Text
              key={line}
              style={{
                color: "#fff",
                fontFamily: FONTS.hand,
                fontStyle: FONTS.hand ? "normal" : "italic",
                fontSize: compact ? 21 : 30,
                lineHeight: compact ? 28 : 39,
                textAlign: "right",
                textShadowColor: "rgba(20,10,40,0.55)",
                textShadowRadius: 12,
                textShadowOffset: { width: 0, height: 2 },
              }}
            >
              {line}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={{ position: "absolute", left: compact ? 20 : 30, right: compact ? 20 : 30, bottom: compact ? 22 : 28, flexDirection: "row", alignItems: "flex-end", gap: compact ? 12 : 18 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="我的名片：个人主页和链接" onPress={() => setProfile(true)}>
          <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: "rgba(255,255,255,0.92)", backgroundColor: "#F7F6F2", overflow: "hidden" }}>
            {!avatarFailed ? (
              <Image source={{ uri: `${baseUrl}/me/avatar-photo.png` }} onError={() => setAvatarFailed(true)} style={{ width: size - 6, height: size - 6 }} accessibilityLabel="头像" />
            ) : null}
          </View>
          {/* presence: the workbench answered, so it is online */}
          <View style={{ position: "absolute", right: 1, bottom: 1, width: 16, height: 16, borderRadius: 8, backgroundColor: "#34C759", borderWidth: 3, borderColor: "#fff" }} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setProfile(true)} style={{ flexShrink: 1 }}>
          <Display size={compact ? 34 : 50} color="#fff">
            {greeting(now)}
          </Display>
          {!compact ? <Text style={{ color: "rgba(255,255,255,0.86)", fontSize: 12.5, marginTop: 6 }}>{data.home.tagline}</Text> : null}
        </Pressable>
      </View>
    </ImageBackground>
    <ProfileCard data={data} baseUrl={baseUrl} theme={theme} open={profile} onClose={() => setProfile(false)} />
    </>
  );
}
