/** Haoceanlab's colour blocks. Each pairs a fixed fill with fixed ink, so they read in any theme. */
export const BLOCKS = {
  lemon: { bg: "#E6F04A", ink: "#1B1D06", muted: "rgba(27,29,6,0.62)", chip: "rgba(0,0,0,0.08)" },
  tangerine: { bg: "#FF8A3D", ink: "#2A1203", muted: "rgba(42,18,3,0.62)", chip: "rgba(0,0,0,0.09)" },
  onyx: { bg: "#151517", ink: "#F3F1EA", muted: "rgba(243,241,234,0.6)", chip: "rgba(255,255,255,0.09)" },
  lilac: { bg: "#D9D3FF", ink: "#221A5C", muted: "rgba(34,26,92,0.62)", chip: "rgba(0,0,0,0.07)" },
  mint: { bg: "#C9EEDD", ink: "#0C3D2C", muted: "rgba(12,61,44,0.62)", chip: "rgba(0,0,0,0.07)" },
} as const;

export type BlockName = keyof typeof BLOCKS;

/** Small tinted circles used by the overview tiles (same pairs as the web app). */
export const TINTS = {
  lemon: { bg: "#E6F04A", ink: "#1B1D06" },
  lilac: { bg: "#D9D3FF", ink: "#2B2370" },
  mint: { bg: "#CDEEE0", ink: "#0F4A35" },
  tangerine: { bg: "#FF8A3D", ink: "#2A1203" },
  rose: { bg: "#FFD6E0", ink: "#6B1530" },
  sky: { bg: "#CFE6FF", ink: "#0D3768" },
} as const;

export const STATUS_PILL: Record<string, { bg: string; ink: string }> = {
  进行中: { bg: "#FF8A3D", ink: "#2A1203" },
  维护中: { bg: "#CFE6FF", ink: "#0D3768" },
  规划中: { bg: "#E6F04A", ink: "#1B1D06" },
  已归档: { bg: "rgba(127,127,127,0.18)", ink: "#7b7565" },
};

export function money(n: number, hidden = false): string {
  if (hidden) return "¥ ••••";
  const abs = Math.abs(n).toLocaleString("zh-CN", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${n < 0 ? "−" : ""}¥${abs}`;
}

/** True when the Paseo theme is dark, judged from its base surface colour. */
export function isDarkSurface(color: string): boolean {
  const hex = color.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})/i)?.[1];
  let r = 0;
  let g = 0;
  let b = 0;
  if (hex) {
    const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
    r = parseInt(full.slice(0, 2), 16);
    g = parseInt(full.slice(2, 4), 16);
    b = parseInt(full.slice(4, 6), 16);
  } else {
    const rgb = color.match(/rgba?\(([^)]+)\)/)?.[1]?.split(",").map((x) => parseFloat(x));
    if (!rgb) return true;
    [r, g, b] = rgb;
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/**
 * The workbench's own paper palette. Paseo themes may use translucent surfaces over a wallpaper,
 * which makes dense cards hard to read, so the screen always draws on opaque off-white.
 */
export const PAPER_COLORS = {
  surface0: "#F4EFE4",
  surface1: "#FFFDF8",
  surface2: "#ECE5D5",
  border: "rgba(60,48,20,0.13)",
  foreground: "#1F1C15",
  foregroundMuted: "#6B6553",
  accent: "#3E54C4",
  accentForeground: "#FFFFFF",
  statusSuccess: "#1E8A4C",
  statusWarning: "#B7791F",
  statusDanger: "#C0392B",
};

export function paperTheme<T extends { colors: object }>(theme: T): T {
  return { ...theme, colors: { ...theme.colors, ...PAPER_COLORS } };
}
