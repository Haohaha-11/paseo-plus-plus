"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  CircleDashed,
  Database,
  FlaskConical,
  GraduationCap,
  MapPin,
  Milestone,
  Plus,
  Quote,
  Trash2,
} from "lucide-react";
import type { MeMemory, MeMemoryCategory, MeStore } from "@/lib/types";
import { todayLocal, useCollection } from "@/lib/client";
import { PageHeader, SectionTitle, StatusBadge } from "./StatusBadge";
import {
  EmptyState,
  FilterPill,
  SaveIndicator,
  dangerIconButtonClass,
  inputClass,
  primaryButtonClass,
  restoreAt,
  useToast,
} from "./WorkbenchUI";
import { HaoAvatar, POSES, type HaoPose } from "./HaoAvatar";

const MEMORY_CATEGORIES: MeMemoryCategory[] = ["身份", "研究", "技能", "习惯", "兴趣", "目标", "生活"];

const CATEGORY_TONE: Record<MeMemoryCategory, Parameters<typeof StatusBadge>[0]["tone"]> = {
  身份: "slate",
  研究: "violet",
  技能: "ocean",
  习惯: "emerald",
  兴趣: "tangerine",
  目标: "lemon",
  生活: "rose",
};

const KIND_ICON = {
  教育: GraduationCap,
  科研: FlaskConical,
  奖项: Award,
  里程碑: Milestone,
} as const;

const PUB_TONE = {
  已发表: "emerald",
  预印本: "ocean",
  在投: "amber",
  撰写中: "slate",
} as const;

export function MeClient({ initialMe }: { initialMe: MeStore }) {
  const { data: me, status, update } = useCollection<MeStore>("me", initialMe);
  const [pose, setPose] = useState<HaoPose>("wave");
  const [kind, setKind] = useState<"全部" | MeStore["timeline"][number]["kind"]>("全部");
  const [category, setCategory] = useState<"全部" | MeMemoryCategory>("全部");
  const [draftCategory, setDraftCategory] = useState<MeMemoryCategory>("生活");
  const [draft, setDraft] = useState("");
  const toast = useToast();

  const timeline = useMemo(
    () => [...me.timeline].reverse().filter((t) => kind === "全部" || t.kind === kind),
    [me.timeline, kind]
  );
  const memories = me.memories.filter((m) => category === "全部" || m.category === category);
  const maxLang = Math.max(1, ...me.github.languages.map((l) => l.count));
  const totalItems =
    me.facts.length + me.timeline.length + me.publications.length + me.memories.length + me.links.length;

  function addMemory(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const memory: MeMemory = {
      id: `m-${Date.now()}`,
      category: draftCategory,
      text,
      source: "手动添加",
      createdAt: todayLocal(),
    };
    void update((prev) => ({ ...prev, memories: [memory, ...prev.memories] }));
    setDraft("");
    setCategory("全部");
  }

  function deleteMemory(memory: MeMemory) {
    const index = me.memories.findIndex((m) => m.id === memory.id);
    void update((prev) => ({ ...prev, memories: prev.memories.filter((m) => m.id !== memory.id) }));
    toast.show({
      message: "已删除一条记忆",
      tone: "info",
      action: {
        label: "撤销",
        onClick: () =>
          void update((prev) => ({ ...prev, memories: restoreAt(prev.memories, memory, index) })),
      },
    });
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="07 · Digital Me"
        title="数字我"
        description="把散落在主页、简历、GitHub 和日常协作里的「我」收拢到一处，慢慢养成一份可以随时取用的个人档案。"
        actions={<SaveIndicator status={status} file="me" />}
      />

      {/* Identity card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="block-lilac relative lg:col-span-5 min-h-[420px] overflow-hidden p-6 flex flex-col">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-black/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]">
              Avatar
            </span>
            <span className="text-[11px] font-medium opacity-60">{POSES[pose].label}</span>
          </div>
          <div className="relative flex-1 min-h-[280px]">
            <div className="absolute inset-x-[18%] bottom-3 h-6 rounded-[50%] bg-black/15 blur-md" />
            <HaoAvatar pose={pose} className="absolute inset-0 h-full w-full object-contain object-bottom animate-rise" />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-3">
            {(Object.keys(POSES) as HaoPose[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPose(p)}
                aria-pressed={pose === p}
                className={clsx(
                  "rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer",
                  pose === p ? "bg-onyx text-white" : "bg-black/[0.07] hover:bg-black/[0.13]"
                )}
              >
                {POSES[p].label}
              </button>
            ))}
          </div>
        </div>

        <div className="panel lg:col-span-7 p-7 flex flex-col gap-5">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-[44px] leading-none text-ink">{me.identity.nameZh}</h2>
              <span className="font-display text-[24px] text-ink-3">{me.identity.nameEn}</span>
              <span className="font-mono text-xs text-ink-3">@{me.identity.handle}</span>
            </div>
            <p className="mt-3 text-[13.5px] font-medium text-ink-2">{me.identity.headline}</p>
          </div>

          <blockquote className="flex gap-3 rounded-[20px] bg-lemon/70 px-5 py-4 text-lemon-ink dark:bg-lemon/90">
            <Quote className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="font-display text-[20px] font-normal leading-snug">{me.identity.thesis}</span>
          </blockquote>

          <p className="text-[13.5px] leading-[1.8] text-ink-2">{me.identity.bio}</p>

          <div className="flex flex-wrap gap-2 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-veil/[0.06] px-3 py-1.5">
              <MapPin className="h-3.5 w-3.5 text-ink-3" />
              {me.identity.location}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-veil/[0.06] px-3 py-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-ink-3" />
              {me.identity.school} · {me.identity.period}
            </span>
          </div>

          <div className="mt-auto flex flex-wrap gap-2 border-t border-veil/[0.07] pt-4">
            {me.links.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target={link.url.startsWith("mailto:") ? undefined : "_blank"}
                rel="noreferrer"
                title={link.value}
                className="inline-flex items-center gap-1 rounded-full border border-veil/[0.08] bg-well/60 px-3.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-well hover:text-ink transition"
              >
                {link.label}
                <ArrowUpRight className="h-3 w-3 text-ink-3" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Quick facts */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {me.facts.map((fact) => (
          <div key={fact.id} className="panel px-5 py-4">
            <div className="text-xs font-medium text-ink-3">{fact.label}</div>
            <div className="mt-1.5 font-display text-[30px] font-normal leading-none text-ink tabular-nums">
              {fact.value}
            </div>
            <div className="mt-2 text-[11.5px] leading-snug text-ink-3">{fact.hint}</div>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Timeline */}
        <div className="panel lg:col-span-7 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-veil/[0.07] pb-4">
            <h3 className="text-[17px] font-semibold text-ink">经历时间线</h3>
            <div className="flex flex-wrap gap-1.5">
              {(["全部", "教育", "科研", "奖项", "里程碑"] as const).map((k) => (
                <FilterPill key={k} active={kind === k} onClick={() => setKind(k)}>
                  {k}
                </FilterPill>
              ))}
            </div>
          </div>
          <ol className="relative mt-5 space-y-5 border-l border-veil/[0.1] ml-4 pl-7">
            {timeline.map((item) => {
              const Icon = KIND_ICON[item.kind];
              return (
                <li key={item.id} className="relative">
                  <span
                    className={clsx(
                      "absolute -left-[44px] top-0 flex h-8 w-8 items-center justify-center rounded-full ring-4 ring-surface",
                      item.kind === "科研" && "bg-lemon text-lemon-ink",
                      item.kind === "教育" && "bg-[#d9d3ff] text-[#2b2370]",
                      item.kind === "奖项" && "bg-tangerine text-tangerine-ink",
                      item.kind === "里程碑" && "bg-onyx text-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h4 className="text-[14.5px] font-semibold text-ink">{item.title}</h4>
                    <span className="font-mono text-[11.5px] text-ink-3 tabular-nums">{item.period}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-ink-3">{item.org}</div>
                  {item.detail && (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{item.detail}</p>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Research + skills + GitHub */}
        <div className="lg:col-span-5 space-y-4">
          <div className="panel p-6 space-y-4">
            <h3 className="text-[17px] font-semibold text-ink">研究兴趣</h3>
            <div className="flex flex-wrap gap-1.5">
              {me.interests.map((tag, i) => (
                <span
                  key={tag}
                  className={clsx(
                    "rounded-full px-3 py-1.5 text-xs font-medium",
                    i === 0 ? "bg-onyx text-white" : "bg-veil/[0.06] text-ink-2"
                  )}
                >
                  {tag}
                </span>
              ))}
            </div>
            <div className="border-t border-veil/[0.07] pt-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-accent">
                <BookOpen className="h-3.5 w-3.5" />
                Currently learning
              </div>
              <ul className="mt-2.5 space-y-2">
                {me.learning.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-ink-2">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-tangerine" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="panel p-6 space-y-3.5">
            <h3 className="text-[17px] font-semibold text-ink">技能与工具</h3>
            {me.skills.map((group) => (
              <div key={group.id}>
                <div className="text-xs font-medium text-ink-3">{group.group}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {group.items.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-veil/[0.08] bg-well/60 px-2.5 py-1 text-xs text-ink-2"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="panel p-6">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[17px] font-semibold text-ink">GitHub 语言分布</h3>
              <span className="text-xs text-ink-3">
                {me.github.repos} 个仓库 · 自 {me.github.since}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-ink-3">按仓库主语言计数，不含 fork</p>
            <ul className="mt-3 space-y-2">
              {me.github.languages.map((lang) => (
                <li key={lang.name} className="grid grid-cols-[92px_1fr_28px] items-center gap-2.5">
                  <span className="truncate text-xs text-ink-2">{lang.name}</span>
                  <span className="h-3.5">
                    <span
                      className="block h-full rounded-r-[4px] bg-accent"
                      style={{ width: `${Math.max(2, (lang.count / maxLang) * 100)}%` }}
                    />
                  </span>
                  <span className="text-right text-xs font-medium text-ink tabular-nums">{lang.count}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Publications */}
      <section className="space-y-3">
        <SectionTitle en="Works" zh="论文与稿件" />
        <div className="panel divide-y divide-veil/[0.06] !p-0 overflow-hidden">
          {me.publications.map((pub) => (
            <div key={pub.id} className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="text-[14px] font-medium leading-snug text-ink">{pub.title}</div>
                <div className="mt-1 text-xs text-ink-3">
                  {pub.venue} · {pub.role}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusBadge tone={PUB_TONE[pub.status]}>{pub.status}</StatusBadge>
                {pub.url && (
                  <a
                    href={pub.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`打开 ${pub.title}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-3 hover:bg-veil/[0.07] hover:text-ink transition"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Memories */}
      <section className="space-y-3">
        <SectionTitle
          en="Memories"
          zh="记忆碎片"
          right={<span className="text-xs text-ink-3">{me.memories.length} 条 · 可随时补充</span>}
        />
        <form onSubmit={addMemory} className="glass !rounded-[26px] sm:!rounded-full flex flex-col sm:flex-row gap-2 p-2">
          <select
            value={draftCategory}
            onChange={(e) => setDraftCategory(e.target.value as MeMemoryCategory)}
            aria-label="记忆分类"
            className="h-10 rounded-full bg-veil/[0.05] px-4 text-xs font-medium text-ink focus:outline-none cursor-pointer"
          >
            {MEMORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="补一条关于自己的事实、偏好或目标，比如「早上效率最高」「不喝咖啡」"
            className="flex-1 bg-transparent px-3 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:outline-none"
          />
          <button type="submit" disabled={!draft.trim()} className={clsx(primaryButtonClass, "h-10 shrink-0")}>
            <Plus className="h-3.5 w-3.5" />
            记下来
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5 px-1">
          {(["全部", ...MEMORY_CATEGORIES] as const).map((c) => (
            <FilterPill key={c} active={category === c} onClick={() => setCategory(c)}>
              {c}
              <span className="ml-1.5 opacity-60 tabular-nums">
                {c === "全部" ? me.memories.length : me.memories.filter((m) => m.category === c).length}
              </span>
            </FilterPill>
          ))}
        </div>

        {memories.length === 0 ? (
          <EmptyState>这个分类下还没有记忆，在上面补一条吧。</EmptyState>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {memories.map((memory) => (
              <div key={memory.id} className="panel group flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between">
                  <StatusBadge tone={CATEGORY_TONE[memory.category]}>{memory.category}</StatusBadge>
                  <button
                    type="button"
                    onClick={() => deleteMemory(memory)}
                    aria-label="删除这条记忆"
                    className={clsx(dangerIconButtonClass, "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="flex-1 text-[13.5px] leading-relaxed text-ink">{memory.text}</p>
                <div className="text-[11.5px] text-ink-3">来源 · {memory.source}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Provenance */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="panel p-6">
          <h3 className="flex items-center gap-2 text-[17px] font-semibold text-ink">
            <Database className="h-4 w-4 text-accent" />
            数据来源
          </h3>
          <p className="mt-1 text-xs text-ink-3">
            共 {totalItems} 条信息，采集于 {me.collectedAt}
          </p>
          <ul className="mt-4 space-y-3">
            {me.sources.map((source) => (
              <li key={source.id} className="flex items-start gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-lemon ring-2 ring-lemon/40" />
                <div>
                  <div className="text-[13.5px] font-medium text-ink">{source.name}</div>
                  <div className="text-xs leading-relaxed text-ink-3">{source.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel p-6">
          <h3 className="flex items-center gap-2 text-[17px] font-semibold text-ink">
            <CircleDashed className="h-4 w-4 text-tangerine" />
            还没收集到的
          </h3>
          <p className="mt-1 text-xs text-ink-3">接入这些之后，数字我会更完整</p>
          <ul className="mt-4 space-y-3">
            {me.gaps.map((gap) => (
              <li key={gap} className="flex items-start gap-3 text-[13px] leading-relaxed text-ink-2">
                <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full border-2 border-tangerine" />
                {gap}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {toast.node}
    </div>
  );
}
