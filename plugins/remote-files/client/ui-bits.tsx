import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Platform, Pressable, Text, View } from "react-native";

export const MONO = Platform.select({
  web: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  ios: "Menlo",
  default: "monospace",
});

/** `#rrggbb` → `#rrggbbaa`; other color forms come back unchanged. */
export function withAlpha(color: string, alpha: number): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
      .toString(16)
      .padStart(2, "0");
    return `${color}${a}`;
  }
  return color;
}

export function ToolButton(props: {
  theme: PluginTheme;
  icon: string;
  label: string;
  onPress(): void;
  disabled?: boolean;
  active?: boolean;
  showLabel?: boolean;
}) {
  const { theme, icon, label, onPress, disabled, active, showLabel } = props;
  const color = disabled ? withAlpha(theme.colors.foregroundMuted, 0.4) : active ? theme.colors.accent : theme.colors.foregroundMuted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 6,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: pressed ? theme.colors.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={15} color={color} />
      {showLabel ? <Text style={{ color, fontSize: 12 }}>{label}</Text> : null}
    </Pressable>
  );
}

export function Notice(props: { theme: PluginTheme; title: string; detail?: string; tone?: "muted" | "danger" }) {
  const { theme, title, detail, tone } = props;
  return (
    <View style={{ padding: 20, gap: 6 }}>
      <Text style={{ color: tone === "danger" ? theme.colors.statusDanger : theme.colors.foreground, fontSize: 14 }}>
        {title}
      </Text>
      {detail ? (
        <Text selectable style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontFamily: MONO }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}
