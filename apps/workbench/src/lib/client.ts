"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CollectionName } from "./types";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Local calendar date as YYYY-MM-DD (toISOString would give the UTC day). */
export function todayLocal(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Splits on ASCII / Chinese commas and 、, trims, drops blanks and duplicates. */
export function parseTags(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[,，、]/)
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean)
    ),
  ];
}

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** "" stays "", bare domains get https://, anything unusable returns null. */
export function normalizeUrl(input: string): string | null {
  const value = input.trim();
  if (!value) return "";
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  return isHttpUrl(candidate) ? candidate : null;
}

export async function fetchCollection<T>(name: CollectionName): Promise<T> {
  const res = await fetch(`/api/store/${name}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`读取 ${name} 失败（${res.status}）`);
  return (await res.json()) as T;
}

export async function putCollection<T>(name: CollectionName, data: T): Promise<void> {
  const res = await fetch(`/api/store/${name}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`保存 ${name} 失败（${res.status}）`);
}

/**
 * Optimistic whole-document persistence for one collection.
 *
 * - PUTs are queued, so a slow earlier write can never land after a later one.
 * - A failed save rolls the UI back to the last document the server accepted.
 * - The document is re-read on mount and on window focus: every save replaces the
 *   whole file, so editing a stale copy (back button, second tab, GitHub sync)
 *   would otherwise silently drop newer records.
 */
export function useCollection<T>(name: CollectionName, initial: T) {
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const latest = useRef(initial);
  const confirmed = useRef(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const revision = useRef(0);

  const accept = useCallback((next: T) => {
    latest.current = next;
    confirmed.current = next;
    setData(next);
  }, []);

  const refresh = useCallback(async () => {
    const startedAt = revision.current;
    try {
      const fresh = await fetchCollection<T>(name);
      if (pending.current === 0 && revision.current === startedAt) accept(fresh);
      return true;
    } catch {
      return false;
    }
  }, [accept, name]);

  useEffect(() => {
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  // router.refresh() (e.g. the header's GitHub sync) re-renders with new props.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (pending.current === 0) accept(initial);
  }, [accept, initial]);

  /** Applies `recipe` immediately; resolves to whether the server saved it. */
  const update = useCallback(
    (recipe: (prev: T) => T): Promise<boolean> => {
      const next = recipe(latest.current);
      if (Object.is(next, latest.current)) return Promise.resolve(true);
      latest.current = next;
      revision.current += 1;
      pending.current += 1;
      setData(next);
      setStatus("saving");

      const run = queue.current.then(async () => {
        let ok = true;
        try {
          await putCollection(name, next);
          confirmed.current = next;
        } catch {
          ok = false;
        }
        pending.current -= 1;
        if (pending.current === 0) {
          if (!ok) {
            latest.current = confirmed.current;
            setData(confirmed.current);
          }
          setStatus(ok ? "saved" : "error");
        }
        return ok;
      });
      queue.current = run.then(() => undefined);
      return run;
    },
    [name]
  );

  /** Resolves once every queued save has settled. */
  const flush = useCallback(() => queue.current, []);

  return { data, status, update, refresh, flush };
}

/** Empty during SSR, then the browser's local date, to avoid hydration mismatch. */
export function useToday(): string {
  const [today, setToday] = useState("");
  useEffect(() => setToday(todayLocal()), []);
  return today;
}
