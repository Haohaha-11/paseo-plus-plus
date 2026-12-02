import clsx from "clsx";

type Tone = "ocean" | "emerald" | "amber" | "violet" | "rose" | "slate" | "lemon" | "tangerine";

const TONE_MAP: Record<Tone, string> = {
  ocean: "bg-sky-500/[0.12] text-sky-800 dark:bg-sky-400/[0.12] dark:text-sky-200",
  emerald: "bg-emerald-500/[0.14] text-emerald-800 dark:bg-emerald-400/[0.12] dark:text-emerald-200",
  amber: "bg-amber-400/[0.22] text-amber-900 dark:bg-amber-300/[0.12] dark:text-amber-200",
  violet: "bg-indigo-500/[0.12] text-indigo-800 dark:bg-indigo-400/[0.14] dark:text-indigo-200",
  rose: "bg-rose-500/[0.12] text-rose-800 dark:bg-rose-400/[0.12] dark:text-rose-200",
  slate: "bg-veil/[0.06] text-ink-2",
  lemon: "bg-lemon text-lemon-ink",
  tangerine: "bg-tangerine text-tangerine-ink",
};

const DOT_MAP: Record<Tone, string> = {
  ocean: "bg-sky-500 dark:bg-sky-300",
  emerald: "bg-emerald-500 dark:bg-emerald-400",
  amber: "bg-amber-500 dark:bg-amber-300",
  violet: "bg-indigo-500 dark:bg-indigo-300",
  rose: "bg-rose-500 dark:bg-rose-400",
  slate: "bg-ink-3",
  lemon: "bg-lemon-ink",
  tangerine: "bg-tangerine-ink",
};

export function StatusBadge({
  children,
  tone = "slate",
  dot = false,
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[11px] font-medium",
        TONE_MAP[tone],
        className
      )}
    >
      {dot && <span className={clsx("h-1.5 w-1.5 rounded-full", DOT_MAP[tone])} />}
      {children}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between pb-2">
      <div className="space-y-2.5">
        <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
          <span className="h-1.5 w-1.5 rounded-full bg-lemon ring-2 ring-lemon/40" />
          {eyebrow}
        </div>
        <h1 className="font-display text-[40px] sm:text-[52px] leading-[1.02] text-ink">
          {title}
        </h1>
        <p className="text-[13px] text-ink-3 max-w-2xl leading-relaxed">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

/** Section label in the "WORKSPACE OVERVIEW · 工作概览" style. */
export function SectionTitle({
  en,
  zh,
  right,
}: {
  en: string;
  zh: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3 px-1">
      <h2 className="text-[15px] sm:text-base font-semibold tracking-wide text-ink-2">
        <span className="uppercase tracking-[0.08em]">{en}</span>
        <span className="mx-2 text-ink-4">·</span>
        <span>{zh}</span>
      </h2>
      {right}
    </div>
  );
}
