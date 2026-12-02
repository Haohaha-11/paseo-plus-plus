"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, ArrowUpRight, CircleCheck, Circle, RefreshCw } from "lucide-react";
import type { FeishuDiaryStore } from "@/lib/types";
import { timeAgo, useFeishuDiary } from "@/lib/feishuDiaryClient";
import { FilterPill, secondaryButtonClass } from "./WorkbenchUI";

const WEEKDAY = ["日", "一", "二", "三", "四", "五", "六"];

function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00`);
  return `${d.getMonth() + 1}月${d.getDate()}日 · 周${WEEKDAY[d.getDay()]}`;
}

/** Read-only mirror of the Feishu diary, newest day first. */
export function FeishuDiaryTimeline({
  initial,
  docUrl,
}: {
  initial: FeishuDiaryStore;
  docUrl: string;
}) {
  const { store, syncing, sync } = useFeishuDiary(initial, Boolean(docUrl));
  const [range, setRange] = useState<"7" | "30" | "all">("7");
  const [showNotes, setShowNotes] = useState(true);

  const days = useMemo(() => {
    if (range === "all") return store.days;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(range));
    const key = cutoff.toISOString().slice(0, 10);
    return store.days.filter((d) => d.date >= key);
  }, [store.days, range]);

  const total = days.reduce((s, d) => s + d.tasks.length, 0);
  const done = days.reduce((s, d) => s + d.tasks.filter((t) => t.done).length, 0);

  if (!docUrl) return null;

  return (
    <section className="panel p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[17px] font-semibold text-ink">飞书日记</h2>
          <p className="mt-1 text-[13px] text-ink-3">
            只读同步自飞书《{store.docTitle || "我的日记"}》· {timeAgo(store.syncedAt)} · 共 {store.days.length} 天
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void sync()} disabled={syncing} className={secondaryButtonClass}>
            <RefreshCw className={clsx("h-3.5 w-3.5", syncing && "animate-spin")} />
            {syncing ? "同步中" : "立即同步"}
          </button>
          <a href={docUrl} target="_blank" rel="noreferrer" className={secondaryButtonClass}>
            在飞书里写
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {store.error && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-amber-400/[0.14] px-4 py-3 text-[13px] text-amber-900 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            最近一次同步失败，下面显示的是上一次的内容：{store.error}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["7", "近 7 天"],
            ["30", "近 30 天"],
            ["all", "全部"],
          ] as const
        ).map(([key, label]) => (
          <FilterPill key={key} active={range === key} onClick={() => setRange(key)}>
            {label}
          </FilterPill>
        ))}
        <FilterPill active={showNotes} onClick={() => setShowNotes((v) => !v)}>
          显示随笔
        </FilterPill>
        {total > 0 && (
          <span className="ml-auto text-[13px] text-ink-3 tabular-nums">
            待办完成 {done}/{total}
          </span>
        )}
      </div>

      {days.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-ink-3">
          {store.syncedAt ? "这个时间范围里没有日记。" : syncing ? "正在从飞书拉取…" : "还没同步过，点「立即同步」。"}
        </p>
      ) : (
        <ol className="relative ml-2 space-y-6 border-l border-veil/[0.1] pl-6">
          {days.map((day) => {
            const dayDone = day.tasks.filter((t) => t.done).length;
            return (
              <li key={day.date} className="relative">
                <span
                  className={clsx(
                    "absolute -left-[31px] top-1 h-3 w-3 rounded-full ring-4 ring-surface",
                    day.tasks.length && dayDone === day.tasks.length ? "bg-emerald-500" : "bg-lemon"
                  )}
                />
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="text-[15px] font-semibold text-ink">{dayLabel(day.date)}</h3>
                  {day.title && <span className="text-[13px] text-ink-2">{day.title}</span>}
                  {day.tasks.length > 0 && (
                    <span className="text-xs text-ink-3 tabular-nums">
                      {dayDone}/{day.tasks.length} 完成
                    </span>
                  )}
                </div>
                {day.tasks.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {day.tasks.map((task, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-[14px] leading-relaxed">
                        {task.done ? (
                          <CircleCheck className="mt-[3px] h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="mt-[3px] h-4 w-4 shrink-0 text-ink-4" />
                        )}
                        <span className={task.done ? "text-ink-3 line-through decoration-ink-4" : "text-ink"}>
                          {task.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {showNotes && day.notes.length > 0 && (
                  <div className="mt-2.5 whitespace-pre-wrap rounded-2xl bg-veil/[0.04] px-4 py-3 text-[13px] leading-relaxed text-ink-2">
                    {day.notes.join("\n")}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
