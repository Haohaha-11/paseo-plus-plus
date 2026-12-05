import type { PluginScreenProps } from "@getpaseo/plugin/client";

export type HostTheme = PluginScreenProps["theme"];

export interface GpuPalette {
  dark: boolean;
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
  accentBg: string;
  accentText: string;
  green: string;
  greenBg: string;
  amber: string;
  amberBg: string;
  red: string;
  redBg: string;
  blue: string;
  blueBg: string;
  violet: string;
  violetBg: string;
}

function isDarkColor(color: string): boolean {
  const hex = color.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})/i)?.[1];
  let r = 20;
  let g = 20;
  let b = 24;
  if (hex) {
    const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
    r = Number.parseInt(full.slice(0, 2), 16);
    g = Number.parseInt(full.slice(2, 4), 16);
    b = Number.parseInt(full.slice(4, 6), 16);
  } else {
    const rgb = color.match(/rgba?\(([^)]+)\)/)?.[1]?.split(",").map((x) => Number.parseFloat(x));
    if (rgb && rgb.length >= 3) {
      [r, g, b] = rgb;
    }
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/** Opaque, high-contrast surfaces that follow Paseo's dark/light polarity cleanly. */
export function buildPalette(theme: HostTheme): GpuPalette {
  const dark = isDarkColor(theme.colors.surface0);
  if (dark) {
    return {
      dark: true,
      bg: "#121418",
      card: "#191C22",
      cardAlt: "#20242C",
      border: "rgba(255,255,255,0.09)",
      borderStrong: "rgba(255,255,255,0.16)",
      text: "#F3F5F8",
      muted: "#9AA3B2",
      accent: "#5B8CFF",
      accentBg: "rgba(91,140,255,0.16)",
      accentText: "#FFFFFF",
      green: "#34D399",
      greenBg: "rgba(52,211,153,0.14)",
      amber: "#FBBF24",
      amberBg: "rgba(251,191,36,0.14)",
      red: "#F87171",
      redBg: "rgba(248,113,113,0.14)",
      blue: "#60A5FA",
      blueBg: "rgba(96,165,250,0.14)",
      violet: "#C084FC",
      violetBg: "rgba(192,132,252,0.14)",
    };
  }
  return {
    dark: false,
    bg: "#F5F2EB",
    card: "#FFFDF9",
    cardAlt: "#F1ECE1",
    border: "rgba(35,30,20,0.11)",
    borderStrong: "rgba(35,30,20,0.20)",
    text: "#1B1914",
    muted: "#655F52",
    accent: "#3252C8",
    accentBg: "rgba(50,82,200,0.10)",
    accentText: "#FFFFFF",
    green: "#137A46",
    greenBg: "rgba(19,122,70,0.11)",
    amber: "#B4690E",
    amberBg: "rgba(180,105,14,0.11)",
    red: "#C0392B",
    redBg: "rgba(192,57,43,0.11)",
    blue: "#1D5FB8",
    blueBg: "rgba(29,95,184,0.10)",
    violet: "#6D3AC4",
    violetBg: "rgba(109,58,196,0.10)",
  };
}
