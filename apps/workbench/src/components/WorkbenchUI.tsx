"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Check, Loader2, X } from "lucide-react";
import type { CollectionName } from "@/lib/types";
import type { SaveStatus } from "@/lib/client";

export const inputClass =
  "w-full rounded-2xl bg-well/60 border border-veil/[0.08] px-4 py-2.5 text-[13px] text-ink placeholder:text-ink-4 focus:outline-none focus:border-accent/50 focus:bg-well/85 focus:ring-4 focus:ring-accent/10 disabled:opacity-50 transition";

export const primaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-full bg-ink hover:opacity-90 active:scale-[0.98] disabled:opacity-50 px-4.5 py-2 text-[13px] font-semibold text-paper shadow-[0_10px_24px_-12px_rgba(0,0,0,0.55)] transition cursor-pointer";

export const secondaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-veil/[0.08] bg-well/55 hover:bg-well/85 active:scale-[0.98] disabled:opacity-50 px-4 py-2 text-[13px] font-medium text-ink-2 hover:text-ink backdrop-blur-md transition cursor-pointer";

export const iconButtonClass =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-3 hover:text-ink hover:bg-veil/[0.07] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-3 transition cursor-pointer";

export const dangerIconButtonClass =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-4 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-400/10 transition cursor-pointer";

export function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={clsx("block space-y-1.5", className)}>
      <span className="text-xs font-medium tracking-wide text-ink-3">{label}</span>
      {children}
    </label>
  );
}

export function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        "rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer",
        active
          ? "border-transparent bg-ink text-paper shadow-[0_6px_16px_-8px_rgba(0,0,0,0.5)]"
          : "border-veil/[0.08] bg-well/50 text-ink-3 hover:bg-well/80 hover:text-ink"
      )}
    >
      {children}
    </button>
  );
}

export function SaveIndicator({
  status,
  file,
}: {
  status: SaveStatus;
  file: CollectionName;
}) {
  const path = `data/${file}.json`;
  return (
    <span
      role="status"
      className={clsx(
        "inline-flex items-center gap-1.5 font-mono text-[11px]",
        status === "error" ? "text-rose-600 dark:text-rose-300" : "text-ink-3"
      )}
    >
      {status === "saving" && <Loader2 className="h-3 w-3 animate-spin text-accent" />}
      {status === "saved" && <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />}
      {status === "error" && <AlertTriangle className="h-3 w-3" />}
      {status === "idle" && `SYNC · ${path}`}
      {status === "saving" && `WRITING · ${path}`}
      {status === "saved" && `SAVED · ${path}`}
      {status === "error" && "保存失败，已恢复到上次状态"}
    </span>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-veil/[0.14] bg-well/30 px-5 py-10 text-center text-xs text-ink-3">
      {children}
    </div>
  );
}

interface ToastState {
  message: string;
  tone: "success" | "info" | "error";
  action?: { label: string; onClick: () => void };
}

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((next: ToastState) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(() => setToast(null), next.action ? 7000 : 4000);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const node = (
    <div aria-live="polite" className="fixed bottom-5 right-5 z-50 max-w-sm">
      {toast && (
        <div
          className={clsx(
            "flex items-center gap-3 rounded-full border bg-surface/90 backdrop-blur-xl pl-5 pr-3 py-2.5 text-xs text-ink shadow-[0_20px_50px_-18px_rgba(0,0,0,0.45)] animate-rise",
            toast.tone === "success" && "border-emerald-500/30",
            toast.tone === "info" && "border-accent/30",
            toast.tone === "error" && "border-rose-500/40 text-rose-700 dark:text-rose-200"
          )}
        >
          <span className="leading-relaxed">{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick();
                setToast(null);
              }}
              className="shrink-0 rounded-full bg-lemon px-3 py-1 font-semibold text-lemon-ink hover:brightness-95 cursor-pointer"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            className="shrink-0 text-ink-3 hover:text-ink cursor-pointer"
            aria-label="关闭提示"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );

  return { show, node };
}

/** Puts a deleted record back at its old position, unless it is already there. */
export function restoreAt<T extends { id: string }>(list: T[], item: T, index: number): T[] {
  if (list.some((x) => x.id === item.id)) return list;
  const next = [...list];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
  return next;
}
