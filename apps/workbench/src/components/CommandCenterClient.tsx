"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import {
  ArrowUpRight,
  Bell,
  BookMarked,
  BookOpenText,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Circle,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  FolderGit2,
  Globe,
  ListChecks,
  Plus,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Target,
  Zap,
} from "lucide-react";
import type {
  DiaryEntry,
  DistillStore,
  FeishuDiaryStore,
  FinanceStore,
  IntegrationConfig,
  KnowledgeItem,
  MeStore,
  ProjectItem,
  SocialStore,
} from "@/lib/types";
import { formatMoney, monthlyTotals, netWorth } from "@/lib/finance";
import { useAmountMask } from "@/lib/mask";
import { timeAgo, useFeishuDiary } from "@/lib/feishuDiaryClient";
import { HaoAvatar } from "./HaoAvatar";
import { putCollection, todayLocal } from "@/lib/client";
import { SectionTitle, StatusBadge } from "./StatusBadge";
import { useToast } from "./WorkbenchUI";

interface CommandCenterProps {
  initialWorkspace: IntegrationConfig;
  initialDiary: DiaryEntry[];
  initialKnowledge: KnowledgeItem[];
  initialDistill: DistillStore;
  initialProjects: ProjectItem[];
  initialSocial: SocialStore;
  initialMe: MeStore;
  initialFinance: FinanceStore;
  initialFeishuDiary: FeishuDiaryStore;
}

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

const STAGES = [
  { key: "discover" as const, label: "发现", fill: "pattern-dots" },
  { key: "filter" as const, label: "筛选", fill: "pattern-stripes" },
  { key: "verify" as const, label: "核查", fill: "pattern-fade" },
  { key: "transform" as const, label: "转化", fill: "bg-current" },
];

const PROJECT_STATUS_TONE = {
  进行中: "tangerine",
  维护中: "ocean",
  规划中: "lemon",
  已归档: "slate",
} as const;

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/* ------------------------------------------------------------------ */
/* Hero banner                                                         */
/* ------------------------------------------------------------------ */

function HeroBanner({
  now,
  tagline,
  lyric,
  homepageUrl,
}: {
  now: Date | null;
  tagline: string;
  lyric?: string;
  homepageUrl: string;
}) {
  const h = now?.getHours() ?? 12;
  const greeting =
    h < 6 ? "Late night." : h < 12 ? "Good morning." : h < 18 ? "Good afternoon." : "Good evening.";
  // Break after each full-width comma so the line reads like two handwritten rows.
  const lyricLines = (lyric ?? "").split(/(?<=，)/).filter(Boolean);

  return (
    <section className="relative h-[280px] sm:h-[290px] overflow-hidden rounded-[30px] bg-gradient-to-br from-[#c9b8ef] via-[#f3c6d3] to-[#ffe3b3] dark:from-[#141a3a] dark:via-[#22264d] dark:to-[#3b2a4a] shadow-[0_24px_60px_-30px_rgba(80,60,120,0.55)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/bg/hero-light.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-[92%_center] sm:object-center dark:hidden"
        onError={(e) => (e.currentTarget.style.display = "none")}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/bg/hero-dark.jpg"
        alt=""
        className="absolute inset-0 hidden h-full w-full object-cover object-[92%_center] sm:object-center dark:block"
        onError={(e) => (e.currentTarget.style.display = "none")}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
      {/* soft shade behind the lyric so white ink reads on a bright sky */}
      <div className="absolute inset-0 bg-[radial-gradient(55%_95%_at_100%_0%,rgba(24,16,48,0.38),transparent_72%)]" />

      <div className="absolute left-5 top-5 flex flex-wrap items-center gap-2">
        <span className="glass-chip inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-lemon animate-pulse" />
          Online
        </span>
        <a
          href={homepageUrl}
          target="_blank"
          rel="noreferrer"
          className="glass-chip inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-medium text-white hover:bg-white/40 transition"
        >
          <Globe className="h-3.5 w-3.5" />
          个人主页
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>

      {lyricLines.length > 0 && (
        <blockquote className="font-hand absolute right-5 top-[58px] -rotate-2 text-right text-[21px] leading-[1.3] text-white [text-shadow:0_2px_14px_rgba(20,10,40,0.55)] sm:right-9 sm:top-6 sm:text-[30px]">
          {lyricLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </blockquote>
      )}

      <div className="absolute inset-x-6 bottom-6 sm:inset-x-8 sm:bottom-7">
        <h1 className="font-display text-[36px] sm:text-[52px] leading-[1.02] text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.35)]">
          {greeting}
        </h1>
        <p className="mt-2 hidden max-w-2xl text-[12.5px] text-white/85 drop-shadow sm:block">{tagline}</p>
      </div>
    </section>
  );
}

function ClockStrip({ now }: { now: Date | null }) {
  const date = now
    ? now.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" })
    : "";
  const time = now
    ? now.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })
    : "--:--";
  return (
    <section className="glass !rounded-[22px] grid grid-cols-2 md:grid-cols-3 items-center gap-3 px-5 sm:px-6 py-3.5">
      <div className="flex items-center gap-2.5 text-[13px] font-semibold text-ink-2">
        <CalendarDays className="h-4 w-4 text-accent" />
        <span className="truncate">{date || "—"}</span>
      </div>
      <div className="text-right md:text-center font-display text-[34px] sm:text-[40px] font-normal leading-none tracking-tight text-ink tabular-nums">
        {time}
      </div>
      <div className="hidden md:block text-right text-[12px] font-medium text-ink-3">
        专注研究 · 持续积累 · 稳步推进
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Colour-block bento                                                  */
/* ------------------------------------------------------------------ */

function CornerLink({ href, dark = false, label }: { href: string; dark?: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={clsx(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:scale-105",
        dark ? "bg-white/10 text-white hover:bg-white/20" : "bg-black/[0.07] hover:bg-black/[0.12]"
      )}
    >
      <ArrowUpRight className="h-4 w-4" />
    </Link>
  );
}

function FunnelCard({ distill }: { distill: DistillStore }) {
  const counts = STAGES.map((s) => distill.items.filter((i) => i.stage === s.key).length);
  const max = Math.max(1, ...counts);
  const q = distill.weeklyQuota;
  return (
    <div className="block-lemon relative flex h-full min-h-[260px] flex-col p-6 overflow-hidden">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-[19px] font-medium">蒸馏漏斗</h3>
          <p className="mt-0.5 text-[11px] opacity-60">发现 → 筛选 → 核查 → 转化 · 本周</p>
        </div>
        <Link
          href="/distill"
          aria-label="进入蒸馏模块"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.07] hover:bg-black/[0.12] transition"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-auto grid grid-cols-4 items-end gap-2.5 pt-6">
        {STAGES.map((stage, i) => {
          // Rising staircase: later stages sit higher even with equal counts.
          const height = 40 + i * 22 + Math.round((counts[i] / max) * 40);
          return (
            <div key={stage.key} className="flex flex-col justify-end">
              <div className="mb-1.5 leading-none">
                <div className="font-display text-[30px] font-normal tabular-nums">{counts[i]}</div>
                <div className="mt-1 text-[10.5px] opacity-65">{stage.label}</div>
              </div>
              <div
                className={clsx("rounded-[14px] text-lemon-ink", stage.fill)}
                style={{ height }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-3 text-[10.5px] font-medium opacity-60 tabular-nums">
        周目标 · 候选 {q.candidatesTarget} · 核查 {q.verifiedTarget} · 笔记 {q.notesTarget} · 行动 {q.actionsTarget}
      </div>
    </div>
  );
}

function fanSlice(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}

function AudienceCard({ social }: { social: SocialStore }) {
  const total = social.platforms.reduce((s, p) => s + p.followers, 0);
  const n = Math.max(1, social.platforms.length);
  const fills = ["url(#fan-solid)", "url(#fan-stripes)", "url(#fan-dots)", "url(#fan-fade)"];
  return (
    <div className="block-tangerine relative flex h-full min-h-[260px] flex-col p-6 overflow-hidden">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-[19px] font-medium">社媒声量</h3>
          <p className="mt-0.5 text-[11px] opacity-60">
            {social.platforms.filter((p) => p.connected).length}/{social.platforms.length} 平台已绑定 ·{" "}
            {social.posts.length} 条排期
          </p>
        </div>
        <Link
          href="/social"
          aria-label="进入社媒模块"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.08] hover:bg-black/[0.14] transition"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Link>
      </div>

      <div className="relative mt-4 flex flex-1 items-end">
        <ul className="relative z-10 space-y-2 text-[11.5px]">
          {social.platforms.slice(0, 5).map((p, i) => (
            <li key={p.id} className="flex items-center gap-2">
              <span
                className={clsx(
                  "h-3 w-3 rounded-full border border-tangerine-ink/70",
                  p.connected
                    ? "bg-tangerine-ink"
                    : i % 2
                      ? "pattern-dots text-tangerine-ink"
                      : "pattern-stripes text-tangerine-ink"
                )}
              />
              <span className="font-medium">{p.name}</span>
              <span className="opacity-60 tabular-nums">{p.connected ? p.followers : "待绑"}</span>
            </li>
          ))}
        </ul>

        <span className="absolute right-[38%] top-0 z-10 rounded-full bg-lemon px-4 py-1.5 font-display text-[22px] font-normal leading-none text-lemon-ink shadow-[0_8px_20px_-10px_rgba(0,0,0,0.5)] tabular-nums">
          {total.toLocaleString()}
        </span>

        <svg
          viewBox="0 0 170 170"
          className="absolute -bottom-6 -right-6 h-[190px] w-[190px] text-tangerine-ink"
          aria-hidden
        >
          <defs>
            <pattern id="fan-stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="2" height="6" fill="currentColor" />
            </pattern>
            <pattern id="fan-dots" width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="3" cy="3" r="1.2" fill="currentColor" />
            </pattern>
            <radialGradient id="fan-fade" cx="1" cy="1" r="1">
              <stop offset="0" stopColor="currentColor" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0.15" />
            </radialGradient>
            <pattern id="fan-solid" width="4" height="4" patternUnits="userSpaceOnUse">
              <rect width="4" height="4" fill="currentColor" />
            </pattern>
          </defs>
          {social.platforms.map((p, i) => {
            const a0 = Math.PI + (i * Math.PI) / 2 / n;
            const a1 = Math.PI + ((i + 1) * Math.PI) / 2 / n;
            const r = p.connected ? 160 : 120 + ((i * 13) % 30);
            return (
              <path
                key={p.id}
                d={fanSlice(170, 170, r, a0, a1 - 0.015)}
                fill={p.connected ? fills[0] : fills[1 + (i % 3)]}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function FocusProjectCard({ projects }: { projects: ProjectItem[] }) {
  const pinned = projects.filter((p) => p.pinned);
  const list = pinned.length ? pinned : projects.slice(0, 3);
  const [idx, setIdx] = useState(0);
  const project = list[idx % Math.max(1, list.length)];

  if (!project) {
    return (
      <div className="block-onyx flex min-h-[260px] items-center justify-center p-6 text-sm text-white/60">
        暂无项目
      </div>
    );
  }

  return (
    <div className="block-onyx relative flex h-full min-h-[260px] flex-col p-6 overflow-hidden">
      <div className="flex items-center justify-between">
        <h3 className="text-[19px] font-medium">Focus</h3>
        <div className="flex items-center gap-1.5">
          {list.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={`切换到 ${p.name}`}
              onClick={() => setIdx(i)}
              className={clsx(
                "h-1 rounded-full transition-all cursor-pointer",
                i === idx % list.length ? "w-6 bg-white" : "w-3 bg-white/30 hover:bg-white/60"
              )}
            />
          ))}
        </div>
        <CornerLink href="/projects" dark label="打开 Projects" />
      </div>

      {/* stacked card illusion */}
      <div className="pointer-events-none absolute inset-x-10 top-[70px] h-10 rounded-[22px] bg-white/[0.06]" />

      <div className="relative mt-5 flex flex-1 flex-col rounded-[22px] bg-gradient-to-br from-[#2a2b31] to-[#18191d] p-5 ring-1 ring-white/[0.06]">
        <div className="flex items-start justify-between gap-3">
          <StatusBadge tone="tangerine">
            <Zap className="h-3 w-3" />
            {project.status}
          </StatusBadge>
          <Star className={clsx("h-4 w-4", project.pinned ? "fill-lemon text-lemon" : "text-white/40")} />
        </div>
        <p className="mt-4 line-clamp-4 text-[12.5px] leading-relaxed text-white/55">{project.description}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[10.5px] text-white/70">{project.category}</span>
          <span className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[10.5px] text-white/70">
            {pinned.length} 个置顶 · {idx % list.length + 1}/{list.length}
          </span>
        </div>
        {list.length > 1 && (
          <ul className="mt-5 hidden space-y-1 border-t border-white/[0.07] pt-4 xl:block">
            {list.map((p, i) =>
              i === idx % list.length ? null : (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setIdx(i)}
                    className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-white/[0.06] cursor-pointer"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] font-display text-sm text-white/80">
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-medium text-white/85">{p.name}</span>
                      <span className="block truncate text-[11px] text-white/45">
                        {p.nextMilestone || p.description}
                      </span>
                    </span>
                  </button>
                </li>
              )
            )}
          </ul>
        )}
        <div className="mt-auto pt-5">
          <div className="font-display text-[28px] font-normal leading-tight break-all">{project.name}</div>
          <p className="mt-1.5 line-clamp-2 text-[11.5px] text-white/60">
            Next · {project.nextMilestone || project.description}
          </p>
          <div className="mt-3 flex items-end justify-between gap-3">
            <span className="text-[11px] text-white/45 tabular-nums">
              {project.language} · {project.visibility} · {project.updatedAt}
            </span>
            <a
              href={project.repoUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`打开 ${project.name} 仓库`}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lemon text-lemon-ink hover:brightness-95 transition"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function MeCard({ me }: { me: MeStore }) {
  return (
    <Link
      href="/me"
      className="block-lilac group relative flex h-full min-h-[260px] flex-col overflow-hidden p-6 transition hover:-translate-y-0.5"
    >
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-[19px] font-medium">数字我</h3>
          <p className="mt-0.5 text-[11px] opacity-60">Digital Me · 采集于 {me.collectedAt}</p>
        </div>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.07] transition group-hover:bg-black/[0.12]">
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
      <div className="relative z-10 mt-auto max-w-[58%] pt-6">
        <div className="font-display text-[34px] font-normal leading-none">{me.identity.nameZh}</div>
        <div className="mt-1 text-[12px] opacity-70">
          {me.identity.nameEn} · @{me.identity.handle}
        </div>
        <p className="mt-3 text-[12.5px] font-medium leading-snug">{me.identity.thesis.split(" — ")[0]}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-black/[0.08] px-2.5 py-1 text-[11px] font-medium tabular-nums">
            {me.memories.length} 条记忆
          </span>
          <span className="rounded-full bg-black/[0.08] px-2.5 py-1 text-[11px] font-medium tabular-nums">
            {me.publications.length} 篇论文
          </span>
          <span className="rounded-full bg-black/[0.08] px-2.5 py-1 text-[11px] font-medium tabular-nums">
            {me.sources.length} 个来源
          </span>
        </div>
      </div>
      <HaoAvatar
        pose="wave"
        className="pointer-events-none absolute -bottom-4 right-1 h-[225px] w-auto object-contain transition-transform duration-300 group-hover:-translate-y-1"
      />
    </Link>
  );
}

function FinanceCard({ finance, today }: { finance: FinanceStore; today: string }) {
  const { masked, toggle } = useAmountMask();
  const money = (n: number) => (masked ? "¥ ••••" : formatMoney(n));
  const thisMonth = today ? monthlyTotals(finance.transactions, today, 1)[0] : { income: 0, expense: 0 };
  const hasBudget = finance.monthlyBudget > 0;
  const pct = hasBudget ? Math.min(100, Math.round((thisMonth.expense / finance.monthlyBudget) * 100)) : 0;
  const untouched = finance.transactions.length === 0 && finance.accounts.every((a) => a.balance === 0);
  return (
    <div className="block-mint relative flex h-full min-h-[260px] flex-col overflow-hidden p-6">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-[19px] font-medium">理财</h3>
          <p className="mt-0.5 text-[11px] opacity-60">净资产 · 本月收支 · 预算</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            aria-label={masked ? "显示金额" : "隐藏金额"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.07] hover:bg-black/[0.12] transition cursor-pointer"
          >
            {masked ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          <CornerLink href="/finance" label="打开理财" />
        </div>
      </div>
      <div className="relative z-10 mt-auto max-w-[62%] pt-6">
        <div className="text-[11.5px] font-medium opacity-65">净资产</div>
        <div className="mt-1 font-display text-[40px] font-normal leading-none tabular-nums">
          {money(netWorth(finance.accounts))}
        </div>
        {untouched ? (
          <p className="mt-3 text-[12.5px] leading-snug opacity-75">还没填余额。进去把各账户的钱填上，就能开始记账。</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-black/[0.08] px-2.5 py-1 text-[11px] font-medium tabular-nums">
                本月收入 {money(thisMonth.income)}
              </span>
              <span className="rounded-full bg-black/[0.08] px-2.5 py-1 text-[11px] font-medium tabular-nums">
                支出 {money(thisMonth.expense)}
              </span>
            </div>
            {hasBudget && (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.1]">
                  <div className="h-full rounded-full bg-mint-ink" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1 text-[11px] opacity-65 tabular-nums">预算已用 {pct}%</div>
              </div>
            )}
          </>
        )}
      </div>
      <HaoAvatar pose="coin" className="pointer-events-none absolute -bottom-4 right-2 h-[200px] w-auto object-contain" />
    </div>
  );
}

function IntegrationRoute({
  workspace,
  projects,
  social,
}: {
  workspace: IntegrationConfig;
  projects: ProjectItem[];
  social: SocialStore;
}) {
  const connected = social.platforms.filter((p) => p.connected).length;
  const nodes = [
    { label: "GitHub", done: projects.length > 0 },
    { label: "个人主页", done: Boolean(workspace.homepage.liveUrl) },
    { label: "飞书日记", done: Boolean(workspace.feishu.diaryUrl) },
    { label: "飞书知识库", done: Boolean(workspace.feishu.wikiUrl) },
    { label: "社媒", done: connected > 1 },
  ];
  const pending = nodes.filter((n) => !n.done).length;
  const links = workspace.quickLinks;
  // Node positions along a gentle wave (percent of the track box).
  const pos = [
    [6, 62],
    [27, 34],
    [50, 58],
    [72, 30],
    [93, 52],
  ];
  const path = pos
    .map(([x, y], i) => {
      if (i === 0) return `M ${x} ${y}`;
      const [px, py] = pos[i - 1];
      const mx = (px + x) / 2;
      return `C ${mx} ${py}, ${mx} ${y}, ${x} ${y}`;
    })
    .join(" ");

  return (
    <div className="glass relative flex h-full min-h-[230px] flex-col p-6 overflow-hidden">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-[19px] font-medium text-ink">集成链路</h3>
          <p className="mt-0.5 text-[11px] text-ink-3">
            {pending ? `还有 ${pending} 个入口待接入` : "全部入口已接通"}
          </p>
        </div>
        <CornerLink href="/settings" label="打开集成配置" />
      </div>

      <div className="relative mt-2 h-[110px]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-ink-3" aria-hidden>
          <path d={path} fill="none" stroke="currentColor" strokeWidth="0.6" strokeDasharray="1.6 1.8" vectorEffect="non-scaling-stroke" />
        </svg>
        {nodes.map((node, i) => (
          <div
            key={node.label}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${pos[i][0]}%`, top: `${pos[i][1]}%` }}
          >
            {node.done ? (
              <span className="flex items-center gap-1.5 rounded-full bg-lemon pl-1.5 pr-2.5 py-1 text-[10.5px] font-semibold text-lemon-ink shadow-[0_6px_14px_-8px_rgba(120,130,0,0.8)] whitespace-nowrap">
                <CircleCheck className="h-3.5 w-3.5" />
                {node.label}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 rounded-full bg-tangerine pl-1.5 pr-2.5 py-1 text-[10.5px] font-semibold text-tangerine-ink shadow-[0_6px_14px_-8px_rgba(200,80,0,0.8)] whitespace-nowrap">
                <Circle className="h-3.5 w-3.5" />
                {node.label}
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="mt-auto flex items-center gap-2 pt-2">
        <span className="text-[11px] text-ink-3 mr-1">快捷入口</span>
        {links.slice(0, 3).map((l) => (
          <a
            key={l.id}
            href={l.url}
            target="_blank"
            rel="noreferrer"
            title={l.note || l.label}
            className="inline-flex h-11 items-center rounded-2xl bg-well/70 px-3.5 text-[11.5px] font-medium text-ink-2 shadow-[0_6px_16px_-12px_rgba(0,0,0,0.4)] hover:text-ink hover:bg-well transition"
          >
            {l.label}
          </a>
        ))}
        {links.length > 3 && (
          <Link
            href="/settings"
            className="inline-flex h-11 items-center rounded-2xl bg-well/50 px-3 text-[11.5px] font-medium text-ink-3 hover:text-ink transition"
          >
            +{links.length - 3}
          </Link>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Daily workspace                                                     */
/* ------------------------------------------------------------------ */

function MiniCalendar({ marked }: { marked: Set<string> }) {
  const now = useNow(60_000);
  const [offset, setOffset] = useState(0);
  if (!now) return <div className="h-[230px]" />;
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const lead = (first.getDay() + 6) % 7; // Monday-first
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const today = ymd(now);
  const cells: Array<number | null> = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];

  return (
    <div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setOffset((o) => o - 1)}
          aria-label="上个月"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-veil/[0.08] bg-well/50 text-ink-3 hover:text-ink transition cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setOffset(0)}
          className="text-[14px] font-semibold text-ink cursor-pointer"
          title="回到本月"
        >
          {first.getFullYear()}年{first.getMonth() + 1}月
        </button>
        <button
          type="button"
          onClick={() => setOffset((o) => o + 1)}
          aria-label="下个月"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-veil/[0.08] bg-well/50 text-ink-3 hover:text-ink transition cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="pb-1 text-[11px] font-medium text-ink-3">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <div key={`e${i}`} />;
          const key = ymd(new Date(first.getFullYear(), first.getMonth(), d));
          const isToday = key === today;
          const has = marked.has(key);
          return (
            <div key={key} className="flex justify-center">
              <span
                className={clsx(
                  "relative inline-flex h-8 w-8 items-center justify-center rounded-full text-[12px] tabular-nums",
                  isToday
                    ? "bg-ink text-paper font-semibold"
                    : has
                      ? "bg-lemon text-lemon-ink font-semibold"
                      : "text-ink-2"
                )}
              >
                {d}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function CommandCenterClient({
  initialWorkspace,
  initialDiary,
  initialKnowledge,
  initialDistill,
  initialProjects,
  initialSocial,
  initialMe,
  initialFinance,
  initialFeishuDiary,
}: CommandCenterProps) {
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const [diary, setDiary] = useState(initialDiary);
  const [distill, setDistill] = useState(initialDistill);
  const [captureMode, setCaptureMode] = useState<"distill" | "diary">("distill");
  const [captureText, setCaptureText] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const [projectStatus, setProjectStatus] = useState<string>("全部");
  const now = useNow();
  const toast = useToast();

  const totalFollowers = initialSocial.platforms.reduce((s, p) => s + p.followers, 0);
  const activeProjects = initialProjects.filter((p) => p.status === "进行中");
  const homepageDone = workspace.homepage.checklist.filter((c) => c.done).length;
  const latestDiary = diary[0];

  const feishu = useFeishuDiary(initialFeishuDiary, Boolean(workspace.feishu.diaryUrl));
  const todayKey = now ? ymd(now) : "";
  // Today's Feishu entry, or the most recent one when today has not been written yet.
  const planDay = feishu.store.days.find((d) => d.date === todayKey) ?? feishu.store.days[0];
  const planIsToday = Boolean(planDay && planDay.date === todayKey);

  const markedDates = useMemo(
    () =>
      new Set([
        ...diary.map((d) => d.date),
        ...distill.items.map((i) => i.createdAt),
        ...feishu.store.days.map((d) => d.date),
      ]),
    [diary, distill.items, feishu.store.days]
  );

  const overview = [
    { href: "/diary", label: "日记", value: diary.length, icon: BookOpenText, tint: "bg-lemon text-lemon-ink" },
    { href: "/knowledge", label: "知识库", value: initialKnowledge.length, icon: BookMarked, tint: "bg-[#d9d3ff] text-[#2b2370]" },
    { href: "/distill", label: "蒸馏线索", value: distill.items.length, icon: FlaskConical, tint: "bg-[#cdeee0] text-[#0f4a35]" },
    { href: "/projects", label: "进行中项目", value: activeProjects.length, icon: FolderGit2, tint: "bg-tangerine text-tangerine-ink" },
    { href: "/social", label: "总粉丝", value: totalFollowers, icon: Radio, tint: "bg-[#ffd6e0] text-[#6b1530]" },
    {
      href: "/homepage",
      label: "主页清单",
      value: `${homepageDone}/${workspace.homepage.checklist.length}`,
      icon: Globe,
      tint: "bg-[#cfe6ff] text-[#0d3768]",
    },
  ];

  const reminders = [
    ...(latestDiary?.nextAction
      ? [{ id: "diary", text: latestDiary.nextAction, tag: "日记", href: "/diary" }]
      : []),
    ...initialProjects
      .filter((p) => p.pinned && p.nextMilestone)
      .map((p) => ({ id: p.id, text: p.nextMilestone, tag: p.name, href: "/projects" })),
  ].slice(0, 6);

  const statusOptions = ["全部", "进行中", "维护中", "规划中", "已归档"];
  const tableProjects = initialProjects.filter((p) => {
    const q = projectQuery.trim().toLowerCase();
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    return matchQ && (projectStatus === "全部" || p.status === projectStatus);
  });

  async function handleQuickCapture(e: React.FormEvent) {
    e.preventDefault();
    const text = captureText.trim();
    if (!text || capturing) return;
    setCapturing(true);
    const today = todayLocal();
    try {
      if (captureMode === "distill") {
        const next: DistillStore = {
          ...distill,
          items: [
            {
              id: `dist-${Date.now()}`,
              title: text,
              sourceChannel: "X",
              sourceUrl: "",
              stage: "discover",
              signalScore: 7,
              insight: "从工作台首页快速捕捉，待进入蒸馏模块筛选核查。",
              targetOutput: "知识库",
              createdAt: today,
            },
            ...distill.items,
          ],
        };
        await putCollection("distill", next);
        setDistill(next);
        toast.show({ message: "已捕捉一条线索到「蒸馏 · 发现」", tone: "success" });
      } else {
        const next: DiaryEntry[] = [
          {
            id: `diary-${Date.now()}`,
            date: today,
            title: text.slice(0, 36),
            mood: "focus",
            tags: ["闪记"],
            summary: text,
            nextAction: "待补充下一步行动",
            syncedToFeishu: false,
          },
          ...diary,
        ];
        await putCollection("diary", next);
        setDiary(next);
        toast.show({ message: "已保存一条闪记到「我的日记」", tone: "success" });
      }
      setCaptureText("");
    } catch {
      toast.show({ message: "快速保存失败，请稍后重试", tone: "error" });
    } finally {
      setCapturing(false);
    }
  }

  async function toggleChecklist(id: string) {
    const prev = workspace;
    const next: IntegrationConfig = {
      ...workspace,
      tomorrowChecklist: workspace.tomorrowChecklist.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    };
    setWorkspace(next);
    try {
      await putCollection("workspace", next);
    } catch {
      setWorkspace(prev);
      toast.show({ message: "清单状态保存失败", tone: "error" });
    }
  }

  return (
    <div className="space-y-6">
      <HeroBanner
        now={now}
        tagline={workspace.owner.tagline}
        lyric={workspace.owner.heroLyric}
        homepageUrl={workspace.homepage.liveUrl}
      />
      <ClockStrip now={now} />

      {/* Quick capture */}
      <form
        onSubmit={handleQuickCapture}
        className="glass !rounded-[26px] sm:!rounded-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2"
      >
        <div className="inline-flex shrink-0 rounded-full bg-veil/[0.05] p-1">
          {(
            [
              ["distill", "捕捉线索"],
              ["diary", "闪记日记"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setCaptureMode(mode)}
              className={clsx(
                "rounded-full px-4 py-2 text-[11.5px] font-medium transition cursor-pointer",
                captureMode === mode ? "bg-ink text-paper shadow" : "text-ink-3 hover:text-ink"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={captureText}
          onChange={(e) => setCaptureText(e.target.value)}
          placeholder={
            captureMode === "distill"
              ? "随手记一条论文 / X 讨论 / 公众号线索，回车进入「蒸馏 · 发现」"
              : "记一句今天的实验感悟，回车写入「我的日记」"
          }
          className="flex-1 bg-transparent px-3 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:outline-none"
        />
        <button
          type="submit"
          disabled={capturing || !captureText.trim()}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-lemon px-5 text-xs font-semibold text-lemon-ink hover:brightness-95 disabled:opacity-45 transition cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {capturing ? "写入中" : "记录"}
        </button>
      </form>

      {/* Overview */}
      <section className="space-y-3">
        <SectionTitle en="Workspace Overview" zh="工作概览" />
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {overview.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="panel-interactive group flex flex-col items-center gap-2 px-4 py-5 text-center"
              >
                <div className="flex items-center gap-2">
                  <span className={clsx("inline-flex h-7 w-7 items-center justify-center rounded-full", item.tint)}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[13px] font-semibold text-ink-2">{item.label}</span>
                </div>
                <div className="font-display text-[38px] font-normal leading-none text-ink tabular-nums">
                  {typeof item.value === "number" ? String(item.value).padStart(2, "0") : item.value}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Colour-block bento */}
      <section className="space-y-3">
        <SectionTitle en="Signals" zh="信号与焦点" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-4">
            <FunnelCard distill={distill} />
          </div>
          <div className="xl:col-span-4">
            <AudienceCard social={initialSocial} />
          </div>
          <div className="md:col-span-2 xl:col-span-4 xl:row-span-2">
            <FocusProjectCard projects={initialProjects} />
          </div>
          <div className="xl:col-span-4">
            <MeCard me={initialMe} />
          </div>
          <div className="xl:col-span-4">
            <FinanceCard finance={initialFinance} today={now ? ymd(now) : ""} />
          </div>
          <div className="md:col-span-2 xl:col-span-12">
            <IntegrationRoute workspace={workspace} projects={initialProjects} social={initialSocial} />
          </div>
        </div>
      </section>

      {/* Daily workspace */}
      <section className="space-y-3">
        <SectionTitle en="Daily Workspace" zh="日常工作台" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="panel p-6 flex flex-col">
            <div className="flex items-center justify-between border-b border-veil/[0.07] pb-3">
              <h3 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
                <Target className="h-4 w-4 text-tangerine" />
                今日计划
              </h3>
              {planDay ? (
                <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                  {planDay.tasks.filter((t) => t.done).length}/{planDay.tasks.length}
                </span>
              ) : (
                <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                  {workspace.tomorrowChecklist.filter((i) => i.done).length}/{workspace.tomorrowChecklist.length}
                </span>
              )}
            </div>
            {planDay ? (
              <>
                <div className="mt-3 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                  <span>{planIsToday ? "Today · 飞书日记" : `${planDay.date.slice(5).replace("-", ".")} · 飞书日记`}</span>
                  <button
                    type="button"
                    onClick={() => void feishu.sync()}
                    disabled={feishu.syncing}
                    className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-ink-3 hover:text-ink transition cursor-pointer"
                    title="从飞书重新同步"
                  >
                    <RefreshCw className={clsx("h-3 w-3", feishu.syncing && "animate-spin")} />
                    {feishu.syncing ? "同步中" : timeAgo(feishu.store.syncedAt)}
                  </button>
                </div>
                <ul className="mt-2 space-y-1">
                  {planDay.tasks.map((task, i) => (
                    <li key={i} className="flex items-start gap-2.5 py-1">
                      {task.done ? (
                        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-4" />
                      )}
                      <span className={clsx("text-[13px] leading-relaxed", task.done ? "text-ink-4 line-through" : "text-ink-2")}>
                        {task.text}
                      </span>
                    </li>
                  ))}
                  {planDay.tasks.length === 0 && <li className="py-1 text-[13px] text-ink-3">这天只写了随笔，没有待办。</li>}
                </ul>
                {planDay.notes.length > 0 && (
                  <p className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-ink-3">{planDay.notes.join(" ")}</p>
                )}
                <a
                  href={workspace.feishu.diaryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-auto inline-flex items-center gap-1 self-start pt-4 text-[12px] font-medium text-accent hover:text-accent-strong"
                >
                  {planIsToday ? "在飞书里勾选、改计划" : "今天还没写，去飞书写今日计划"}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </>
            ) : (
              <>
                <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                  Today&apos;s priorities
                </div>
                <ul className="mt-2 space-y-0.5">
                  {workspace.tomorrowChecklist.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => void toggleChecklist(item.id)}
                        className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-2.5 rounded-2xl px-2 py-2 text-left hover:bg-veil/[0.04] transition cursor-pointer"
                      >
                        {item.done ? (
                          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-4" />
                        )}
                        <span
                          className={clsx(
                            "text-[12.5px] leading-relaxed",
                            item.done ? "text-ink-4 line-through" : "text-ink-2"
                          )}
                        >
                          {item.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="panel p-6">
            <div className="flex items-center justify-between border-b border-veil/[0.07] pb-3">
              <h3 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
                <CalendarDays className="h-4 w-4 text-accent" />
                科研日历
              </h3>
              <span className="flex items-center gap-1.5 text-[11px] text-ink-3">
                <span className="h-2.5 w-2.5 rounded-full bg-lemon" />
                有记录
              </span>
            </div>
            <p className="mt-3 mb-3 text-[11px] text-ink-3">飞书日记 · 工作台快记 · 蒸馏线索</p>
            <MiniCalendar marked={markedDates} />
          </div>

          <div className="panel p-6 flex flex-col">
            <div className="flex items-center justify-between border-b border-veil/[0.07] pb-3">
              <h3 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
                <Bell className="h-4 w-4 text-amber-500" />
                科研提醒
              </h3>
              <Link href="/projects" className="text-[11px] font-medium text-accent hover:text-accent-strong">
                全部
              </Link>
            </div>
            <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
              Important reminders
            </div>
            <ul className="mt-2 space-y-2.5">
              {reminders.map((r) => (
                <li key={r.id}>
                  <Link href={r.href} className="group flex items-start gap-2.5">
                    <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full border-2 border-ink-4 group-hover:border-tangerine transition" />
                    <span className="text-[12.5px] leading-relaxed text-ink-2 group-hover:text-ink">
                      {r.text}
                      <span className="ml-1.5 rounded-full bg-veil/[0.06] px-2 py-0.5 text-[10px] text-ink-3">
                        {r.tag}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
              {reminders.length === 0 && <li className="text-xs text-ink-3">暂无提醒</li>}
            </ul>
            {latestDiary && (
              <Link
                href="/diary"
                className="mt-auto pt-5 block"
              >
                <div className="rounded-[20px] bg-veil/[0.04] p-4 hover:bg-veil/[0.07] transition">
                  <div className="flex items-center justify-between text-[10.5px] text-ink-3">
                    <span className="font-semibold uppercase tracking-[0.1em]">Latest journal</span>
                    <span className="tabular-nums">{latestDiary.date}</span>
                  </div>
                  <div className="mt-1.5 font-display text-[19px] font-normal text-ink leading-snug">
                    {latestDiary.title}
                  </div>
                </div>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Projects table */}
      <section className="space-y-3">
        <SectionTitle
          en="Repositories"
          zh="项目仓库"
          right={
            <Link href="/projects" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:text-accent-strong">
              Projects 看板 <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
        <div className="flex flex-col lg:flex-row gap-2.5">
          <label className="glass !rounded-full flex flex-1 items-center gap-2.5 px-4 h-12">
            <Search className="h-4 w-4 text-ink-3" />
            <input
              value={projectQuery}
              onChange={(e) => setProjectQuery(e.target.value)}
              placeholder="Search 项目名 / 描述 / 分类"
              className="flex-1 bg-transparent text-[13px] text-ink placeholder:text-ink-4 focus:outline-none"
            />
          </label>
          <div className="glass !rounded-full flex items-center gap-1 p-1.5 overflow-x-auto">
            {statusOptions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setProjectStatus(s)}
                className={clsx(
                  "shrink-0 rounded-full px-3.5 h-9 text-[12px] font-medium transition cursor-pointer",
                  projectStatus === s ? "bg-lemon text-lemon-ink" : "text-ink-3 hover:text-ink"
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="panel overflow-hidden !p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="text-[12px] text-ink-3">
                  <th className="px-6 py-4 font-medium">Project</th>
                  <th className="px-3 py-4 font-medium">分类</th>
                  <th className="px-3 py-4 font-medium">语言</th>
                  <th className="px-3 py-4 font-medium">更新</th>
                  <th className="px-3 py-4 font-medium">状态</th>
                  <th className="px-6 py-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {tableProjects.map((p) => (
                  <tr key={p.id} className="border-t border-veil/[0.06] hover:bg-veil/[0.025] transition">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3.5">
                        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-well/80 font-display text-lg font-medium text-ink shadow-[0_6px_16px_-10px_rgba(0,0,0,0.45)]">
                          {p.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[13.5px] font-medium text-ink">
                            {p.pinned && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
                            <span className="truncate">{p.name}</span>
                          </div>
                          <div className="mt-0.5 max-w-[340px] truncate text-[11px] text-ink-3">
                            {p.nextMilestone || p.description}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-[12.5px] text-ink-2">{p.category}</td>
                    <td className="px-3 py-3.5 text-[12.5px] text-ink-2">{p.language}</td>
                    <td className="px-3 py-3.5 text-[12.5px] text-ink-2 tabular-nums">{p.updatedAt}</td>
                    <td className="px-3 py-3.5">
                      <StatusBadge tone={PROJECT_STATUS_TONE[p.status]}>
                        {p.status === "进行中" && <Zap className="h-3 w-3" />}
                        {p.status}
                      </StatusBadge>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <a
                        href={p.repoUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`打开 ${p.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-3 hover:bg-veil/[0.07] hover:text-ink transition"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                      </a>
                    </td>
                  </tr>
                ))}
                {tableProjects.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-xs text-ink-3">
                      <ListChecks className="mx-auto mb-2 h-5 w-5" />
                      没有匹配的项目
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {toast.node}
    </div>
  );
}
