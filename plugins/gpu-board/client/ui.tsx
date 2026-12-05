import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import type { GpuDevice } from "../shared/contracts";
import type { GpuPalette } from "./palette";
import { formatMiBToGiB, MONO } from "./web";

export function Panel({
  p,
  children,
  style,
}: {
  p: GpuPalette;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        {
          backgroundColor: p.card,
          borderColor: p.border,
          borderWidth: 1,
          borderRadius: 16,
          padding: 16,
          gap: 12,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export type BadgeTone = "green" | "amber" | "red" | "blue" | "violet" | "muted";

export function Badge({
  p,
  label,
  tone = "muted",
  mono = false,
}: {
  p: GpuPalette;
  label: string;
  tone?: BadgeTone;
  mono?: boolean;
}) {
  const map: Record<BadgeTone, { fg: string; bg: string }> = {
    green: { fg: p.green, bg: p.greenBg },
    amber: { fg: p.amber, bg: p.amberBg },
    red: { fg: p.red, bg: p.redBg },
    blue: { fg: p.blue, bg: p.blueBg },
    violet: { fg: p.violet, bg: p.violetBg },
    muted: { fg: p.muted, bg: p.cardAlt },
  };
  const c = map[tone];
  return (
    <View
      style={{
        backgroundColor: c.bg,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        alignSelf: "flex-start",
      }}
    >
      <Text
        style={{
          color: c.fg,
          fontSize: 11.5,
          fontWeight: "600",
          fontFamily: mono ? MONO : undefined,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function ActionPill({
  p,
  icon,
  label,
  onPress,
  disabled,
  primary = false,
}: {
  p: GpuPalette;
  icon?: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  const fg = primary ? p.accentText : p.text;
  const bg = primary ? p.accent : p.cardAlt;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: bg,
        borderColor: primary ? p.accent : p.borderStrong,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 12.5, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

export function ProgressBar({
  p,
  ratio,
  tone = "blue",
  height = 6,
}: {
  p: GpuPalette;
  ratio: number;
  tone?: "green" | "amber" | "red" | "blue";
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const color = tone === "green" ? p.green : tone === "amber" ? p.amber : tone === "red" ? p.red : p.blue;
  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: p.cardAlt,
        overflow: "hidden",
        width: "100%",
      }}
    >
      <View
        style={{
          height: "100%",
          width: `${Math.round(clamped * 100)}%`,
          backgroundColor: color,
          borderRadius: height / 2,
        }}
      />
    </View>
  );
}

export function StatTile({
  p,
  label,
  value,
  sub,
  tone = "blue",
  compact = false,
}: {
  p: GpuPalette;
  label: string;
  value: string;
  sub: string;
  tone?: BadgeTone;
  compact?: boolean;
}) {
  const dotColor =
    tone === "green"
      ? p.green
      : tone === "amber"
        ? p.amber
        : tone === "red"
          ? p.red
          : tone === "violet"
            ? p.violet
            : p.blue;
  return (
    <View
      style={{
        flex: 1,
        minWidth: compact ? 145 : 190,
        backgroundColor: p.card,
        borderColor: p.border,
        borderWidth: 1,
        borderRadius: 14,
        padding: 14,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
        <Text style={{ color: p.muted, fontSize: 12, fontWeight: "600" }}>{label}</Text>
      </View>
      <Text style={{ color: p.text, fontSize: 24, fontWeight: "700", fontFamily: MONO }}>{value}</Text>
      <Text style={{ color: p.muted, fontSize: 11.5 }} numberOfLines={2}>
        {sub}
      </Text>
    </View>
  );
}

export function GpuGrid({ p, gpus, compact }: { p: GpuPalette; gpus: GpuDevice[]; compact: boolean }) {
  if (gpus.length === 0) {
    return <Text style={{ color: p.muted, fontSize: 12 }}>暂无 GPU 详情</Text>;
  }
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {gpus.map((g) => {
        const memRatio = g.memTotalMiB > 0 ? g.memUsedMiB / g.memTotalMiB : 0;
        const barTone = g.free ? "green" : memRatio > 0.85 || g.utilPct > 85 ? "red" : "amber";
        return (
          <View
            key={g.index}
            style={{
              width: compact ? "48%" : "23.8%",
              minWidth: 132,
              backgroundColor: p.cardAlt,
              borderColor: g.free ? p.green : p.border,
              borderWidth: 1,
              borderRadius: 10,
              padding: 10,
              gap: 5,
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: p.text, fontSize: 12, fontWeight: "700", fontFamily: MONO }}>GPU {g.index}</Text>
              <Badge p={p} label={g.free ? "空闲" : `${Math.round(g.utilPct)}%`} tone={g.free ? "green" : "amber"} mono />
            </View>
            <ProgressBar p={p} ratio={memRatio} tone={barTone} height={5} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }}>
                {formatMiBToGiB(g.memUsedMiB)}/{formatMiBToGiB(g.memTotalMiB)}
              </Text>
              <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }}>
                {g.tempC !== null ? `${Math.round(g.tempC)}°` : "—"}
                {g.powerW !== null ? ` · ${Math.round(g.powerW)}W` : ""}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
