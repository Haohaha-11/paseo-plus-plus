"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  Cloud,
  CloudOff,
  Flame,
  Leaf,
  Moon,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DiaryEntry, FeishuDiaryStore, IntegrationConfig } from "@/lib/types";
import { parseTags, useCollection, useToday } from "@/lib/client";
import { FeishuBanner } from "./FeishuBanner";
import { FeishuDiaryTimeline } from "./FeishuDiaryTimeline";
import { PageHeader, StatusBadge } from "./StatusBadge";
import {
  dangerIconButtonClass,
  EmptyState,
  Field,
  FilterPill,
  inputClass,
  primaryButtonClass,
  restoreAt,
  SaveIndicator,
  useToast,
} from "./WorkbenchUI";

type Mood = DiaryEntry["mood"];

const MOODS: Record<
  Mood,
  { label: string; tone: "ocean" | "amber" | "emerald" | "violet"; icon: LucideIcon; dot: string }
> = {
  focus: { label: "专注", tone: "ocean", icon: Flame, dot: "bg-sky-400" },
  spark: { label: "灵感", tone: "amber", icon: Sparkles, dot: "bg-amber-400" },
  calm: { label: "平静", tone: "emerald", icon: Leaf, dot: "bg-emerald-400" },
  tired: { label: "疲惫", tone: "violet", icon: Moon, dot: "bg-violet-400" },
};

const MOOD_KEYS = Object.keys(MOODS) as Mood[];

const EMPTY_DRAFT = {
  title: "",
  mood: "focus" as Mood,
  tags: "",
  summary: "",
  nextAction: "",
};

/** Newest first; the dashboard reads diary[0] as the latest entry. */
function sortEntries(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date));
}

export function DiaryClient({
  feishu,
  initialDiary,
  feishuDiary,
}: {
  feishu: IntegrationConfig["feishu"];
  initialDiary: DiaryEntry[];
  feishuDiary: FeishuDiaryStore;
}) {
  const { data: entries, status, update } = useCollection("diary", initialDiary);
  const toast = useToast();
  const today = useToday();
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [moodFilter, setMoodFilter] = useState<Mood | "all">("all");

  const date = pickedDate ?? today;

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title.trim() || !date) return;
    const entry: DiaryEntry = {
      id: `diary-${Date.now()}`,
      date,
      title: draft.title.trim(),
      mood: draft.mood,
      tags: parseTags(draft.tags),
      summary: draft.summary.trim(),
      nextAction: draft.nextAction.trim(),
      syncedToFeishu: false,
    };
    const submitted = draft;
    setDraft(EMPTY_DRAFT);
    const ok = await update((prev) => sortEntries([entry, ...prev]));
    if (ok) {
      setPickedDate(null);
    } else {
      // Keep what was typed so a failed save never costs the user their text.
      setDraft((current) => (current === EMPTY_DRAFT ? submitted : current));
      toast.show({ message: "保存失败，内容已放回输入框", tone: "error" });
    }
  }

  function toggleSynced(id: string) {
    void update((prev) =>
      prev.map((x) => (x.id === id ? { ...x, syncedToFeishu: !x.syncedToFeishu } : x))
    );
  }

  async function deleteEntry(entry: DiaryEntry) {
    const index = entries.findIndex((x) => x.id === entry.id);
    const ok = await update((prev) => prev.filter((x) => x.id !== entry.id));
    if (!ok) return;
    toast.show({
      message: `已删除「${entry.title}」`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => void update((prev) => restoreAt(prev, entry, index)),
      },
    });
  }

  const ordered = sortEntries(entries);
  const visible = ordered.filter((x) => moodFilter === "all" || x.mood === moodFilter);
  const unsynced = entries.filter((x) => !x.syncedToFeishu).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="02 · Daily Journal"
        title="我的日记"
        description="长文写在飞书，每日进展、状态和下一步在这里快速记录。"
        actions={<SaveIndicator status={status} file="diary" />}
      />

      <FeishuBanner
        title={feishu.diaryTitle}
        url={feishu.diaryUrl}
        kind="日记文档"
        description={
          unsynced > 0 ? `本地有 ${unsynced} 条记录尚未标记同步到飞书` : "本地记录均已标记同步"
        }
      />

      <FeishuDiaryTimeline initial={feishuDiary} docUrl={feishu.diaryUrl} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
        <form onSubmit={addEntry} className="lg:col-span-2 panel p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-ink">工作台快记</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="日期">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setPickedDate(e.target.value)}
                className={`${inputClass} tabular-nums [color-scheme:dark]`}
              />
            </Field>
            <Field label="标签（逗号分隔）">
              <input
                type="text"
                value={draft.tags}
                onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                placeholder="实验, 论文, 组会"
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="标题">
            <input
              type="text"
              required
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="今天最重要的一件事"
              className={inputClass}
            />
          </Field>

          <fieldset className="space-y-1">
            <legend className="text-xs text-ink-3">状态</legend>
            <div className="grid grid-cols-4 gap-2">
              {MOOD_KEYS.map((key) => {
                const { label, icon: Icon } = MOODS[key];
                const active = draft.mood === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft({ ...draft, mood: key })}
                    className={clsx(
                      "flex flex-col items-center gap-1 rounded-xl border py-2 text-xs font-medium transition",
                      active
                        ? "border-accent/45 bg-accent/15 text-accent"
                        : "border-veil/[0.075] bg-veil/[0.025] text-ink-3 hover:border-veil/[0.18]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <Field label="小结">
            <textarea
              rows={4}
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="做了什么、结果如何、有什么判断发生了变化"
              className={`${inputClass} leading-relaxed resize-y`}
            />
          </Field>

          <Field label="下一步">
            <input
              type="text"
              value={draft.nextAction}
              onChange={(e) => setDraft({ ...draft, nextAction: e.target.value })}
              placeholder="明天开工第一件事"
              className={inputClass}
            />
          </Field>

          <button
            type="submit"
            disabled={!draft.title.trim() || !date}
            className={`${primaryButtonClass} w-full`}
          >
            <Plus className="h-3.5 w-3.5" />
            保存记录
          </button>
        </form>

        <section className="lg:col-span-3 panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-ink">
              时间线
              <span className="ml-2 text-[13px] font-normal text-ink-3 tabular-nums">
                {visible.length} / {entries.length}
              </span>
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <FilterPill active={moodFilter === "all"} onClick={() => setMoodFilter("all")}>
                全部
              </FilterPill>
              {MOOD_KEYS.map((key) => (
                <FilterPill
                  key={key}
                  active={moodFilter === key}
                  onClick={() => setMoodFilter(key)}
                >
                  {MOODS[key].label}
                </FilterPill>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState>
              {entries.length === 0 ? "还没有记录，从左侧写下第一条" : "该状态下没有记录"}
            </EmptyState>
          ) : (
            <ol className="relative space-y-5 border-l border-veil/[0.075] ml-1.5 pl-5">
              {visible.map((entry) => {
                const mood = MOODS[entry.mood];
                return (
                  <li key={entry.id} className="relative space-y-2">
                    <span
                      className={clsx(
                        "absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-surface",
                        mood.dot
                      )}
                    />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <time
                            dateTime={entry.date}
                            className="text-xs font-mono text-ink-3 tabular-nums"
                          >
                            {entry.date}
                          </time>
                          <StatusBadge tone={mood.tone}>{mood.label}</StatusBadge>
                        </div>
                        <h3 className="text-[15px] font-medium text-ink break-words">
                          {entry.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-pressed={entry.syncedToFeishu}
                          onClick={() => toggleSynced(entry.id)}
                          title="手动标记是否已抄送到飞书"
                          className={clsx(
                            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition",
                            entry.syncedToFeishu
                              ? "border-emerald-400/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : "border-veil/[0.1] bg-veil/[0.025] text-ink-3 hover:border-veil/[0.2]"
                          )}
                        >
                          {entry.syncedToFeishu ? (
                            <Cloud className="h-3 w-3" />
                          ) : (
                            <CloudOff className="h-3 w-3" />
                          )}
                          {entry.syncedToFeishu ? "已同步飞书" : "未同步"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteEntry(entry)}
                          className={dangerIconButtonClass}
                          aria-label={`删除「${entry.title}」`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {entry.summary && (
                      <p className="text-[13px] text-ink-3 leading-relaxed whitespace-pre-wrap break-words">
                        {entry.summary}
                      </p>
                    )}
                    {entry.nextAction && (
                      <div className="flex items-start gap-2 rounded-xl bg-veil/[0.03] border border-veil/[0.07] px-3 py-2 text-[13px] text-accent">
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 mt-px text-accent" />
                        <span className="break-words min-w-0">{entry.nextAction}</span>
                      </div>
                    )}
                    {entry.tags.length > 0 && (
                      <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-ink-3">
                        {entry.tags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
      {toast.node}
    </div>
  );
}
