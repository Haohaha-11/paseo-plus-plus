"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type {
  DistillItem,
  DistillSource,
  DistillStage,
  DistillStore,
  KnowledgeItem,
} from "@/lib/types";
import {
  fetchCollection,
  isHttpUrl,
  normalizeUrl,
  putCollection,
  todayLocal,
  useCollection,
  useToday,
} from "@/lib/client";
import { distillProgress, weekStart } from "@/lib/metrics";
import { PageHeader, StatusBadge } from "./StatusBadge";
import {
  dangerIconButtonClass,
  EmptyState,
  Field,
  FilterPill,
  iconButtonClass,
  inputClass,
  primaryButtonClass,
  restoreAt,
  SaveIndicator,
  secondaryButtonClass,
  useToast,
} from "./WorkbenchUI";

type Channel = DistillItem["sourceChannel"];
type Target = DistillItem["targetOutput"];
type Tier = DistillSource["tier"];

const STAGES: Array<{ key: DistillStage; label: string; hint: string }> = [
  { key: "discover", label: "发现", hint: "记录候选线索" },
  { key: "filter", label: "筛选", hint: "是否相关、来源可靠" },
  { key: "verify", label: "核查", hint: "回到原文与代码" },
  { key: "transform", label: "转化", hint: "沉淀为笔记或行动" },
];
const CHANNELS: Channel[] = ["X", "微信公众号", "arXiv / 论文", "飞书", "GitHub"];
const TARGETS: Target[] = ["知识库", "我的日记", "社媒选题", "项目实验"];
const TIERS: Tier[] = ["核心池", "观察池"];

const TARGET_TONE: Record<Target, "ocean" | "violet" | "amber" | "emerald"> = {
  知识库: "ocean",
  我的日记: "violet",
  社媒选题: "amber",
  项目实验: "emerald",
};

const KNOWLEDGE_CATEGORY: Record<Channel, KnowledgeItem["category"]> = {
  "arXiv / 论文": "论文笔记",
  GitHub: "代码与工具",
  飞书: "飞书文档",
  X: "方法论",
  微信公众号: "方法论",
};

const EMPTY_ITEM = {
  title: "",
  sourceChannel: "X" as Channel,
  sourceUrl: "",
  signalScore: 7,
  insight: "",
  targetOutput: "知识库" as Target,
};

const EMPTY_SOURCE = {
  name: "",
  channel: "X" as Channel,
  tier: "核心池" as Tier,
  score: 7,
  cadence: "",
  url: "",
  note: "",
};

const clampScore = (n: number) => Math.min(10, Math.max(0, Math.round(n) || 0));

export function DistillClient({ initialDistill }: { initialDistill: DistillStore }) {
  const { data: store, status, update } = useCollection("distill", initialDistill);
  const toast = useToast();
  const today = useToday();
  const [range, setRange] = useState<"week" | "all">("week");
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [itemDraft, setItemDraft] = useState(EMPTY_ITEM);
  const [sourceFormOpen, setSourceFormOpen] = useState(false);
  const [sourceDraft, setSourceDraft] = useState(EMPTY_SOURCE);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exported, setExported] = useState<ReadonlySet<string>>(new Set());

  const monday = today ? weekStart(today) : "";
  const counted =
    range === "all" ? store.items : store.items.filter((i) => i.createdAt >= monday);
  const progress = distillProgress(counted);
  const quota = store.weeklyQuota;
  const meters = [
    { label: "候选", value: progress.candidates, target: quota.candidatesTarget, unit: "收进漏斗的线索" },
    { label: "核查", value: progress.verified, target: quota.verifiedTarget, unit: "走到核查及之后" },
    { label: "研究笔记", value: progress.notes, target: quota.notesTarget, unit: "转化为知识库或日记" },
    { label: "实际行动", value: progress.actions, target: quota.actionsTarget, unit: "转化为实验或选题" },
  ];

  const setItems = (recipe: (items: DistillItem[]) => DistillItem[]) =>
    update((prev) => ({ ...prev, items: recipe(prev.items) }));
  const setSources = (recipe: (sources: DistillSource[]) => DistillSource[]) =>
    update((prev) => ({ ...prev, sources: recipe(prev.sources) }));

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemDraft.title.trim()) return;
    const sourceUrl = normalizeUrl(itemDraft.sourceUrl);
    if (sourceUrl === null) {
      toast.show({ message: "来源链接需要是有效的 http(s) 地址", tone: "error" });
      return;
    }
    const item: DistillItem = {
      id: `dist-${Date.now()}`,
      title: itemDraft.title.trim(),
      sourceChannel: itemDraft.sourceChannel,
      sourceUrl,
      stage: "discover",
      signalScore: clampScore(itemDraft.signalScore),
      insight: itemDraft.insight.trim(),
      targetOutput: itemDraft.targetOutput,
      createdAt: todayLocal(),
    };
    const ok = await setItems((items) => [item, ...items]);
    if (!ok) {
      toast.show({ message: "保存失败，表单内容已保留", tone: "error" });
      return;
    }
    setItemDraft({
      ...EMPTY_ITEM,
      sourceChannel: itemDraft.sourceChannel,
      targetOutput: itemDraft.targetOutput,
    });
    toast.show({ message: "线索已加入「发现」", tone: "success" });
  }

  function moveItem(id: string, step: -1 | 1) {
    void setItems((items) =>
      items.map((item) => {
        if (item.id !== id) return item;
        const next = STAGES[STAGES.findIndex((s) => s.key === item.stage) + step];
        return next ? { ...item, stage: next.key } : item;
      })
    );
  }

  async function deleteItem(item: DistillItem) {
    const index = store.items.findIndex((x) => x.id === item.id);
    const ok = await setItems((items) => items.filter((x) => x.id !== item.id));
    if (!ok) return;
    toast.show({
      message: `已删除「${item.title}」`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => void setItems((items) => restoreAt(items, item, index)),
      },
    });
  }

  async function saveToKnowledge(item: DistillItem) {
    const knowledgeId = `kb-from-${item.id}`;
    setExporting(item.id);
    try {
      // Read the current array first: a PUT replaces the whole collection.
      const current = await fetchCollection<KnowledgeItem[]>("knowledge");
      if (current.some((k) => k.id === knowledgeId)) {
        toast.show({ message: "这条线索之前已沉淀到知识库", tone: "info" });
      } else {
        const entry: KnowledgeItem = {
          id: knowledgeId,
          title: item.title,
          category: KNOWLEDGE_CATEGORY[item.sourceChannel],
          sourceUrl: item.sourceUrl,
          tags: ["蒸馏", item.sourceChannel],
          status: "整理中",
          updatedAt: todayLocal(),
          summary: item.insight,
        };
        await putCollection("knowledge", [...current, entry]);
        toast.show({ message: `已沉淀到知识库（${entry.category}）`, tone: "success" });
      }
      setExported((prev) => new Set(prev).add(item.id));
    } catch {
      toast.show({ message: "沉淀失败，知识库未改动，请重试", tone: "error" });
    } finally {
      setExporting(null);
    }
  }

  async function addSource(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceDraft.name.trim()) return;
    const url = normalizeUrl(sourceDraft.url);
    if (url === null) {
      toast.show({ message: "信息源链接需要是有效的 http(s) 地址", tone: "error" });
      return;
    }
    const source: DistillSource = {
      ...sourceDraft,
      id: `src-${Date.now()}`,
      name: sourceDraft.name.trim(),
      score: clampScore(sourceDraft.score),
      cadence: sourceDraft.cadence.trim() || "按需",
      url,
      note: sourceDraft.note.trim(),
    };
    const ok = await setSources((sources) => [...sources, source]);
    if (!ok) {
      toast.show({ message: "保存失败，表单内容已保留", tone: "error" });
      return;
    }
    setSourceDraft(EMPTY_SOURCE);
    setSourceFormOpen(false);
  }

  async function deleteSource(source: DistillSource) {
    const index = store.sources.findIndex((x) => x.id === source.id);
    const ok = await setSources((sources) => sources.filter((x) => x.id !== source.id));
    if (!ok) return;
    toast.show({
      message: `已移除「${source.name}」`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => void setSources((sources) => restoreAt(sources, source, index)),
      },
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="04 · Signal Distillation"
        title="我的蒸馏模块"
        description="发现 → 筛选 → 核查 → 转化：让每周的信息摄取落到可核查的笔记和一个实际行动。"
        actions={
          <>
            <SaveIndicator status={status} file="distill" />
            <button
              type="button"
              aria-expanded={itemFormOpen}
              onClick={() => setItemFormOpen((v) => !v)}
              className={primaryButtonClass}
            >
              {itemFormOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {itemFormOpen ? "收起" : "新增线索"}
            </button>
          </>
        }
      />

      {/* Weekly funnel */}
      <section className="panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[15px] font-semibold text-ink">每周蒸馏漏斗</h2>
            <p className="text-xs text-ink-3">
              {range === "week"
                ? `统计 ${monday || "本周一"} 起创建的线索，按目前到达的阶段计数`
                : "统计全部线索，对照每周目标"}
            </p>
          </div>
          <div className="flex gap-1.5">
            <FilterPill active={range === "week"} onClick={() => setRange("week")}>
              本周
            </FilterPill>
            <FilterPill active={range === "all"} onClick={() => setRange("all")}>
              全部
            </FilterPill>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {meters.map((meter, i) => {
            const ratio = meter.target > 0 ? Math.min(1, meter.value / meter.target) : 1;
            const reached = meter.value >= meter.target;
            return (
              <div
                key={meter.label}
                className="relative rounded-2xl border border-veil/[0.075] bg-veil/[0.025] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] text-ink-3">{meter.label}</span>
                  {reached && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
                      <Check className="h-3 w-3" />
                      达标
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-editorial text-4xl leading-none text-ink tabular-nums">
                    {meter.value}
                  </span>
                  <span className="text-[13px] text-ink-3 tabular-nums">/ {meter.target}</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={meter.label}
                  aria-valuenow={Math.min(meter.value, meter.target)}
                  aria-valuemin={0}
                  aria-valuemax={meter.target}
                  className="h-1.5 rounded-full bg-accent/15 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width]"
                    style={{ width: `${ratio * 100}%` }}
                  />
                </div>
                <div className="text-xs text-ink-3">{meter.unit}</div>
                {i < meters.length - 1 && (
                  <ChevronRight className="hidden lg:block absolute -right-[15px] top-1/2 -translate-y-1/2 h-4 w-4 text-ink-4" />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {itemFormOpen && (
        <form onSubmit={addItem} className="panel p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-ink">新增候选线索</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Field label="标题" className="md:col-span-4">
              <input
                type="text"
                required
                autoFocus
                value={itemDraft.title}
                onChange={(e) => setItemDraft({ ...itemDraft, title: e.target.value })}
                placeholder="这条线索在说什么"
                className={inputClass}
              />
            </Field>
            <Field label="渠道">
              <select
                value={itemDraft.sourceChannel}
                onChange={(e) =>
                  setItemDraft({ ...itemDraft, sourceChannel: e.target.value as Channel })
                }
                className={inputClass}
              >
                {CHANNELS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="目标产出">
              <select
                value={itemDraft.targetOutput}
                onChange={(e) =>
                  setItemDraft({ ...itemDraft, targetOutput: e.target.value as Target })
                }
                className={inputClass}
              >
                {TARGETS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label={`信号分 ${itemDraft.signalScore}/10`}>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={itemDraft.signalScore}
                onChange={(e) =>
                  setItemDraft({ ...itemDraft, signalScore: Number(e.target.value) })
                }
                className="w-full accent-sky-500 h-8"
              />
            </Field>
            <Field label="来源链接（可选）">
              <input
                type="text"
                inputMode="url"
                value={itemDraft.sourceUrl}
                onChange={(e) => setItemDraft({ ...itemDraft, sourceUrl: e.target.value })}
                placeholder="https://"
                className={inputClass}
              />
            </Field>
            <Field label="洞察" className="md:col-span-4">
              <textarea
                rows={2}
                value={itemDraft.insight}
                onChange={(e) => setItemDraft({ ...itemDraft, insight: e.target.value })}
                placeholder="与当前研究的关系，以及还不知道什么"
                className={`${inputClass} leading-relaxed resize-y`}
              />
            </Field>
          </div>
          <button type="submit" disabled={!itemDraft.title.trim()} className={primaryButtonClass}>
            <Plus className="h-3.5 w-3.5" />
            加入「发现」
          </button>
        </form>
      )}

      {/* Pipeline board */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {STAGES.map((stage, stageIndex) => {
          const cards = store.items
            .filter((i) => i.stage === stage.key)
            .sort((a, b) => b.signalScore - a.signalScore);
          return (
            <div key={stage.key} className="panel p-3.5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">{stage.label}</h2>
                  <p className="text-xs text-ink-3">{stage.hint}</p>
                </div>
                <span className="rounded-full bg-veil/[0.07]/70 px-2 py-0.5 text-xs text-ink-2 tabular-nums">
                  {cards.length}
                </span>
              </div>
              {cards.length === 0 && <EmptyState>暂无线索</EmptyState>}
              {cards.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-veil/[0.075] bg-veil/[0.025] hover:border-veil/[0.1] p-3.5 space-y-2.5 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge tone="slate">{item.sourceChannel}</StatusBadge>
                    <span
                      className={clsx(
                        "text-[13px] font-semibold tabular-nums",
                        item.signalScore >= 8 ? "text-accent" : "text-ink-3"
                      )}
                      title="信号分"
                    >
                      {item.signalScore}/10
                    </span>
                  </div>
                  <h3 className="text-[13px] font-medium text-ink leading-relaxed break-words">
                    {item.title}
                  </h3>
                  {item.insight && (
                    <p className="text-xs text-ink-3 leading-relaxed break-words whitespace-pre-wrap">
                      {item.insight}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={TARGET_TONE[item.targetOutput]}>
                      {item.targetOutput}
                    </StatusBadge>
                    {isHttpUrl(item.sourceUrl) && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-xs text-accent hover:underline"
                      >
                        来源
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {item.stage === "transform" && (
                    <button
                      type="button"
                      disabled={exporting !== null || exported.has(item.id)}
                      onClick={() => void saveToKnowledge(item)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-60 disabled:hover:bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-200 transition"
                    >
                      {exporting === item.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : exported.has(item.id) ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <BookMarked className="h-3 w-3" />
                      )}
                      {exported.has(item.id) ? "已在知识库" : "沉淀到知识库"}
                    </button>
                  )}
                  <div className="flex items-center justify-between border-t border-veil/[0.06] pt-2">
                    <span className="text-xs font-mono text-ink-3 tabular-nums">
                      {item.createdAt}
                    </span>
                    <div className="flex items-center">
                      <button
                        type="button"
                        disabled={stageIndex === 0}
                        onClick={() => moveItem(item.id, -1)}
                        className={iconButtonClass}
                        aria-label={
                          stageIndex === 0 ? "已是第一步" : `退回到${STAGES[stageIndex - 1].label}`
                        }
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={stageIndex === STAGES.length - 1}
                        onClick={() => moveItem(item.id, 1)}
                        className={iconButtonClass}
                        aria-label={
                          stageIndex === STAGES.length - 1
                            ? "已是最后一步"
                            : `推进到${STAGES[stageIndex + 1].label}`
                        }
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteItem(item)}
                        className={dangerIconButtonClass}
                        aria-label={`删除「${item.title}」`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          );
        })}
      </section>

      {/* Sources */}
      <section className="panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[15px] font-semibold text-ink">信息源池</h2>
            <p className="text-xs text-ink-3">
              7 分以上进核心池，5–6 分进观察池，4 分以下只在需要时搜索
            </p>
          </div>
          <button
            type="button"
            aria-expanded={sourceFormOpen}
            onClick={() => setSourceFormOpen((v) => !v)}
            className={secondaryButtonClass}
          >
            {sourceFormOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {sourceFormOpen ? "收起" : "新增信息源"}
          </button>
        </div>

        {sourceFormOpen && (
          <form
            onSubmit={addSource}
            className="rounded-2xl border border-veil/[0.075] bg-veil/[0.025] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Field label="名称" className="sm:col-span-2">
                <input
                  type="text"
                  required
                  autoFocus
                  value={sourceDraft.name}
                  onChange={(e) => setSourceDraft({ ...sourceDraft, name: e.target.value })}
                  placeholder="X Private List · Methods"
                  className={inputClass}
                />
              </Field>
              <Field label="渠道">
                <select
                  value={sourceDraft.channel}
                  onChange={(e) =>
                    setSourceDraft({ ...sourceDraft, channel: e.target.value as Channel })
                  }
                  className={inputClass}
                >
                  {CHANNELS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="更新节奏">
                <input
                  type="text"
                  value={sourceDraft.cadence}
                  onChange={(e) => setSourceDraft({ ...sourceDraft, cadence: e.target.value })}
                  placeholder="每日 10 min"
                  className={inputClass}
                />
              </Field>
              <Field label="信噪比评分（0–10）">
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={sourceDraft.score}
                  onChange={(e) => {
                    const score = clampScore(Number(e.target.value));
                    setSourceDraft({
                      ...sourceDraft,
                      score,
                      tier: score >= 7 ? "核心池" : "观察池",
                    });
                  }}
                  className={`${inputClass} tabular-nums`}
                />
              </Field>
              <Field label="分层">
                <select
                  value={sourceDraft.tier}
                  onChange={(e) =>
                    setSourceDraft({ ...sourceDraft, tier: e.target.value as Tier })
                  }
                  className={inputClass}
                >
                  {TIERS.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="链接（可选）" className="sm:col-span-2">
                <input
                  type="text"
                  inputMode="url"
                  value={sourceDraft.url}
                  onChange={(e) => setSourceDraft({ ...sourceDraft, url: e.target.value })}
                  placeholder="https://"
                  className={inputClass}
                />
              </Field>
              <Field label="备注" className="sm:col-span-2 lg:col-span-4">
                <input
                  type="text"
                  value={sourceDraft.note}
                  onChange={(e) => setSourceDraft({ ...sourceDraft, note: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <button type="submit" disabled={!sourceDraft.name.trim()} className={primaryButtonClass}>
              <Plus className="h-3.5 w-3.5" />
              加入信息源池
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {TIERS.map((tier) => {
            const sources = store.sources
              .filter((s) => s.tier === tier)
              .sort((a, b) => b.score - a.score);
            return (
              <div key={tier} className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-ink-2">
                  {tier}
                  <span className="ml-1.5 text-ink-3 tabular-nums">{sources.length}</span>
                </h3>
                {sources.length === 0 && <EmptyState>{tier}暂无信息源</EmptyState>}
                {sources.map((source) => (
                  <div
                    key={source.id}
                    className="rounded-2xl border border-veil/[0.075] bg-veil/[0.025] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1.5">
                      {isHttpUrl(source.url) ? (
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[13px] font-medium text-ink hover:text-accent-strong"
                        >
                          {source.name}
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-ink-3" />
                        </a>
                      ) : (
                        <div className="text-[13px] font-medium text-ink">{source.name}</div>
                      )}
                      <p className="text-xs text-ink-3 leading-relaxed">{source.note}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                        <StatusBadge tone="slate">{source.channel}</StatusBadge>
                        <span>{source.cadence}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[13px] font-semibold text-ink-2 tabular-nums">
                        {source.score}/10
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteSource(source)}
                        className={dangerIconButtonClass}
                        aria-label={`移除「${source.name}」`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </section>
      {toast.node}
    </div>
  );
}
