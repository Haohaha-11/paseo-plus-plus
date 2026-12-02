"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FeishuDiaryStore } from "./types";

const STALE_MS = 15 * 60 * 1000;

/** The Feishu diary mirror, re-synced from Feishu when it is older than 15 minutes. */
export function useFeishuDiary(initial: FeishuDiaryStore, enabled: boolean) {
  const [store, setStore] = useState(initial);
  const [syncing, setSyncing] = useState(false);
  const started = useRef(false);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/feishu/diary", { method: "POST" });
      setStore((await res.json()) as FeishuDiaryStore);
    } catch {
      setStore((prev) => ({ ...prev, error: "连不上工作台服务，稍后再试" }));
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    const age = initial.syncedAt ? Date.now() - new Date(initial.syncedAt).getTime() : Infinity;
    if (age > STALE_MS) void sync();
  }, [enabled, initial.syncedAt, sync]);

  return { store, syncing, sync };
}

/** "3 分钟前" style label for a past ISO time. */
export function timeAgo(iso: string): string {
  if (!iso) return "从未同步";
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "刚刚同步";
  if (minutes < 60) return `${minutes} 分钟前同步`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} 小时前同步`;
  return `${Math.round(hours / 24)} 天前同步`;
}
