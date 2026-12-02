import { useEffect, useState } from "react";
import { Platform } from "react-native";

// Paseo keeps the "UI font size" setting (Settings → Appearance) as
// `uiBaseFontSize` inside the `@paseo:app-settings` localStorage entry.
// The native sidebar renders row titles at `fontSize.base` (= uiBaseFontSize)
// and meta text at `fontSize.sm` (≈ 12/14 of it). This plugin's literals were
// designed with a 12.5px title, so we scale every literal by uiBase / 12.5.
const APP_SETTINGS_KEY = "@paseo:app-settings";
// Paseo defaults: 14 on web/desktop, 15 on native (iOS/Android); range 10–21.
const DEFAULT_UI_BASE = Platform.OS === "web" ? 14 : 15;
const DESIGN_TITLE_SIZE = 12.5;
const POLL_MS = 1500;

interface WebLike {
  localStorage?: { getItem(key: string): string | null };
  addEventListener?: (type: string, fn: () => void) => void;
  removeEventListener?: (type: string, fn: () => void) => void;
}
const g = globalThis as unknown as WebLike;

function readUiBaseFontSize(): number {
  if (Platform.OS !== "web") return DEFAULT_UI_BASE;
  try {
    const raw = g.localStorage?.getItem(APP_SETTINGS_KEY);
    if (!raw) return DEFAULT_UI_BASE;
    const parsed = JSON.parse(raw);
    const value = Number(parsed?.uiBaseFontSize ?? parsed?.uiFontSize);
    return Number.isFinite(value) && value >= 10 && value <= 21 ? value : DEFAULT_UI_BASE;
  } catch {
    return DEFAULT_UI_BASE;
  }
}

const listeners = new Set<(v: number) => void>();
let current = readUiBaseFontSize();
let timer: ReturnType<typeof setInterval> | null = null;

function refresh() {
  const next = readUiBaseFontSize();
  if (next === current) return;
  current = next;
  for (const l of listeners) l(next);
}

function subscribe(listener: (v: number) => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1 && Platform.OS === "web") {
    // Same-window setting changes don't fire `storage`, so poll cheaply.
    timer = setInterval(refresh, POLL_MS);
    g.addEventListener?.("storage", refresh);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      g.removeEventListener?.("storage", refresh);
    }
  };
}

export type FontSizer = (designPx: number) => number;

/** Returns fs(px): maps a design-time px value to the user's UI font size. */
export function useFontSizer(): FontSizer {
  const [uiBase, setUiBase] = useState(current);
  useEffect(() => {
    setUiBase(current);
    return subscribe(setUiBase);
  }, []);
  const k = uiBase / DESIGN_TITLE_SIZE;
  return (px: number) => Math.round(px * k);
}
