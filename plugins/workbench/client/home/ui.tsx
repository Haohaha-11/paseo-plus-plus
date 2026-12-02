import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { BLOCKS, type BlockName } from "../palette";
import { FONTS } from "../web";

export type Theme = PluginScreenProps["theme"];

/** A neutral card in the Paseo theme, standing in for the web app's glass panels. */
export function Panel({ theme, children, style }: { theme: Theme; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.surface1,
          borderColor: theme.colors.border,
          borderWidth: 1,
          borderRadius: 26,
          padding: 22,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** A colour-block card (lemon / tangerine / onyx / lilac / mint). */
export function Block({
  name,
  title,
  subtitle,
  right,
  children,
  style,
}: {
  name: BlockName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = BLOCKS[name];
  return (
    <View style={[{ backgroundColor: c.bg, borderRadius: 26, padding: 22, gap: 12, overflow: "hidden" }, style]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ color: c.ink, fontSize: 19, fontWeight: "500" }}>{title}</Text>
          {subtitle ? <Text style={{ color: c.muted, fontSize: 11.5, marginTop: 2 }}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** Round 40px icon button, like the web cards' corner buttons. */
export function CornerButton({ icon, label, onPress, color, bg }: { icon: string; label: string; onPress: () => void; color: string; bg: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name={icon} size={16} color={color} />
    </Pressable>
  );
}

export function Pill({
  icon,
  label,
  onPress,
  color,
  bg,
  disabled,
  border,
}: {
  icon?: string;
  label: string;
  onPress: () => void;
  color: string;
  bg: string;
  disabled?: boolean;
  border?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: bg,
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
        opacity: disabled ? 0.5 : 1,
        borderWidth: border ? 1 : 0,
        borderColor: border,
      }}
    >
      {icon ? <Icon name={icon} size={14} color={color} /> : null}
      <Text style={{ color, fontSize: 12.5, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

/**
 * Section heading: an English word in handwriting over a marker stroke, then a line of classical
 * Chinese in a brush-like face. No separators between them.
 */
export function SectionTitle({
  en,
  quote,
  theme,
  marker = BLOCKS.lemon.bg,
  right,
}: {
  en: string;
  quote: string;
  theme: Theme;
  marker?: string;
  right?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: 4, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 14, flexShrink: 1, flexWrap: "wrap" }}>
        <View>
          <View
            style={{
              position: "absolute",
              left: -4,
              right: -6,
              bottom: 5,
              height: 13,
              borderRadius: 7,
              backgroundColor: marker,
              opacity: 0.85,
              transform: [{ rotate: "-1.5deg" }],
            }}
          />
          <Text style={{ color: theme.colors.foreground, fontFamily: FONTS.script, fontSize: 38, lineHeight: 42, fontWeight: "600" }}>{en}</Text>
        </View>
        <Text style={{ color: theme.colors.foregroundMuted, fontFamily: FONTS.quote, fontSize: 16, letterSpacing: 2 }}>{quote}</Text>
      </View>
      {right}
    </View>
  );
}

/** Small text link used at the right end of section titles. */
export function TitleLink({ label, icon = "ArrowRight", onPress, theme }: { label: string; icon?: string; onPress: () => void; theme: Theme }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingBottom: 6 }}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5, fontWeight: "600" }}>{label}</Text>
      <Icon name={icon} size={14} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

export function Display({ children, size, color, weight = "300" }: { children: ReactNode; size: number; color: string; weight?: "200" | "300" | "400" }) {
  return (
    <Text style={{ color, fontSize: size, fontWeight: weight, fontFamily: FONTS.display, letterSpacing: -0.5 }}>{children}</Text>
  );
}
