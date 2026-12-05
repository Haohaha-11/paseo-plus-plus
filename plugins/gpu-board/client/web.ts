import { Platform } from "react-native";

declare const navigator:
  | {
      clipboard?: { writeText(text: string): Promise<void> };
    }
  | undefined;

declare const document:
  | {
      createElement(tag: string): {
        value: string;
        style: Record<string, string>;
        select(): void;
        remove(): void;
      };
      body?: { appendChild(el: unknown): void };
      execCommand?(cmd: string): boolean;
    }
  | undefined;

export const MONO = Platform.select({
  web: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  ios: "Menlo",
  default: "monospace",
});

export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    if (typeof document !== "undefined" && document?.body && document.execCommand) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return Boolean(ok);
    }
  } catch {
    // ignore
  }
  return false;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

export function formatMiBToGiB(mib: number): string {
  const gib = mib / 1024;
  return gib >= 10 ? `${gib.toFixed(1)}G` : `${gib.toFixed(2)}G`;
}

export function formatTimeAgo(iso: string): string {
  if (!iso) return "尚未采集";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 10) return "刚刚";
  if (diffSec < 60) return `${diffSec} 秒前`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr} 小时前`;
}

export function formatClock(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
