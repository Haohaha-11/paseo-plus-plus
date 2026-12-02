"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  ArrowUpRight,
  Link2,
  Plus,
  Radio,
  Send,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import type { ContentPost, SocialPlatform, SocialStore } from "@/lib/types";
import { isHttpUrl, normalizeUrl, todayLocal, useCollection, useToday } from "@/lib/client";
import { computeDelta7d, recordFollowers } from "@/lib/metrics";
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

type Stage = ContentPost["stage"];

const STAGES: Stage[] = ["灵感池", "撰写中", "待发布", "已发布"];
const STAGE_TONE: Record<Stage, "violet" | "ocean" | "amber" | "emerald"> = {
  灵感池: "violet",
  撰写中: "ocean",
  待发布: "amber",
  已发布: "emerald",
};

const HANDLE_PLACEHOLDER = "待填写";
const SURFACE = "var(--color-surface)";
const SERIES = "var(--color-accent)";

const signed = (n: number) =>
  n === 0 ? "±0" : `${n > 0 ? "+" : "−"}${Math.abs(n).toLocaleString()}`;

const deltaTone = (n: number) => (n > 0 ? "emerald" : n < 0 ? "rose" : "slate");

function Sparkline({ platform }: { platform: SocialPlatform }) {
  const points = [...platform.history]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12);
  if (points.length < 2) {
    return (
      <div className="h-10 flex items-center text-xs text-ink-4">
        至少两次快照后显示趋势
      </div>
    );
  }

  const W = 240;
  const H = 40;
  const PAD = 6;
  const times = points.map((p) => Date.parse(p.date));
  const counts = points.map((p) => p.count);
  const t0 = times[0];
  const tSpan = times[times.length - 1] - t0 || 1;
  const min = Math.min(...counts);
  const span = Math.max(...counts) - min;
  const xy = points.map((p, i) => ({
    ...p,
    x: PAD + ((times[i] - t0) / tSpan) * (W - 2 * PAD),
    y: span === 0 ? H / 2 : H - PAD - ((p.count - min) / span) * (H - 2 * PAD),
  }));
  const last = xy[xy.length - 1];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-10 w-full max-w-60"
      role="img"
      aria-label={`${platform.name} 粉丝趋势：${points[0].date} 为 ${points[0].count}，${last.date} 为 ${last.count}`}
    >
      <polyline
        points={xy.map((p) => `${p.x},${p.y}`).join(" ")}
        fill="none"
        stroke="var(--color-ink-4)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r={4} fill={SERIES} stroke={SURFACE} strokeWidth={2} />
      {xy.map((p) => (
        <circle key={p.date} cx={p.x} cy={p.y} r={10} fill="transparent">
          <title>{`${p.date}：${p.count.toLocaleString()}`}</title>
        </circle>
      ))}
    </svg>
  );
}

function FollowerChart({ platforms }: { platforms: SocialPlatform[] }) {
  const rows = [...platforms].sort((a, b) => b.followers - a.followers);
  const max = Math.max(...rows.map((p) => p.followers), 1);
  const ROW = 34;
  const BAR = 14;
  // Room for the value label after the longest bar.
  const MAX_PCT = 78;

  return (
    <ul className="space-y-0">
      {rows.map((p) => {
        const pct = p.followers === 0 ? 0 : Math.max(1, (p.followers / max) * MAX_PCT);
        return (
          <li
            key={p.id}
            tabIndex={0}
            className="group relative grid grid-cols-[6.5rem_1fr] items-center rounded-xl px-2 outline-none hover:bg-veil/[0.04] focus-visible:bg-veil/[0.04]"
            aria-label={`${p.name}：${p.followers} 粉丝，近 7 日 ${signed(p.delta7d)}`}
          >
            <span className="truncate text-[13px] text-ink-2">{p.name}</span>
            <svg width="100%" height={ROW} aria-hidden="true">
              <line x1="0.5" x2="0.5" y1="0" y2={ROW} stroke="var(--color-veil)" strokeOpacity={0.12} strokeWidth={1} />
              {pct > 0 && (
                <>
                  {/* Rounded at the data end, squared off at the baseline. */}
                  <rect
                    x={0}
                    y={(ROW - BAR) / 2}
                    width={`${pct}%`}
                    height={BAR}
                    rx={4}
                    fill={SERIES}
                  />
                  <rect
                    x={0}
                    y={(ROW - BAR) / 2}
                    width={`${pct / 2}%`}
                    height={BAR}
                    fill={SERIES}
                  />
                </>
              )}
              <text
                x={`${pct}%`}
                dx={8}
                y={ROW / 2}
                dominantBaseline="central"
                fontSize={11}
                className={clsx("tabular-nums", p.connected ? "fill-ink" : "fill-ink-3")}
              >
                {p.connected ? p.followers.toLocaleString() : "未接入"}
              </text>
            </svg>
            <div
              role="tooltip"
              className="pointer-events-none invisible absolute right-2 bottom-full z-10 mb-1 w-max max-w-64 rounded-xl border border-veil/[0.1] bg-surface px-3 py-2 text-xs text-ink-2 shadow-xl group-hover:visible group-focus-visible:visible"
            >
              <div className="font-medium text-ink">{p.name}</div>
              <div className="tabular-nums">
                {p.followers.toLocaleString()} 粉丝 · 7 日 {signed(p.delta7d)}
              </div>
              <div className="text-ink-3">
                {p.connected ? p.handle : "尚未绑定账号"}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PlatformDialog({
  platform,
  onClose,
  onSubmit,
}: {
  platform: SocialPlatform;
  onClose: () => void;
  /** Resolves to an error message, or null once saved. */
  onSubmit: (
    patch: Pick<SocialPlatform, "handle" | "profileUrl" | "followers" | "connected">
  ) => Promise<string | null>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [handle, setHandle] = useState(
    platform.handle.startsWith(HANDLE_PLACEHOLDER) ? "" : platform.handle
  );
  const [profileUrl, setProfileUrl] = useState(platform.profileUrl);
  const [followers, setFollowers] = useState(
    platform.connected ? String(platform.followers) : ""
  );
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const count = followers.trim() === "" ? 0 : Number(followers);
    const url = normalizeUrl(profileUrl);
    if (!Number.isSafeInteger(count) || count < 0) {
      setError("粉丝数需要是非负整数");
      return;
    }
    if (url === null) {
      setError("主页链接需要是有效的 http(s) 地址");
      return;
    }
    if (connected && (!handle.trim() || followers.trim() === "")) {
      setError("接入账号时请填写账号名和当前粉丝数");
      return;
    }
    setSaving(true);
    const failure = await onSubmit({
      handle: handle.trim() || `${HANDLE_PLACEHOLDER}账号名`,
      profileUrl: url,
      followers: count,
      connected,
    });
    setSaving(false);
    if (failure) setError(failure);
    else onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="platform-dialog-title"
      className="m-auto w-full max-w-md bg-transparent p-4 text-ink backdrop:bg-well/75 backdrop:backdrop-blur-sm"
    >
      <form onSubmit={submit} noValidate className="panel p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="platform-dialog-title" className="text-[15px] font-semibold text-ink">
            {platform.connected ? "更新" : "绑定"} {platform.name}
          </h2>
          <button type="button" onClick={onClose} className={iconButtonClass} aria-label="关闭">
            <X className="h-4 w-4" />
          </button>
        </div>
        <Field label="账号名">
          <input
            type="text"
            autoFocus
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="@handle 或账号名称"
            className={inputClass}
          />
        </Field>
        <Field label="主页链接">
          <input
            type="text"
            inputMode="url"
            value={profileUrl}
            onChange={(e) => setProfileUrl(e.target.value)}
            placeholder="https://"
            className={inputClass}
          />
        </Field>
        <Field label="当前粉丝数">
          <input
            type="number"
            min={0}
            step={1}
            value={followers}
            onChange={(e) => setFollowers(e.target.value)}
            className={`${inputClass} tabular-nums`}
          />
        </Field>
        <label className="flex items-center gap-2 text-[13px] text-ink-2">
          <input
            type="checkbox"
            checked={connected}
            onChange={(e) => setConnected(e.target.checked)}
            className="accent-sky-500"
          />
          纳入监控（已接入）
        </label>
        <p className="text-xs text-ink-3 leading-relaxed">
          保存后记录今日快照，同一天再次保存会覆盖；7 日变化按历史快照自动计算。
        </p>
        {error && (
          <p role="alert" className="text-[13px] text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            取消
          </button>
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? "保存中..." : "保存"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function emptyPost(platformId: string) {
  return {
    title: "",
    platformId,
    stage: "灵感池" as Stage,
    scheduledDate: "",
    url: "",
    notes: "",
  };
}

export function SocialClient({ initialSocial }: { initialSocial: SocialStore }) {
  const { data: store, status, update } = useCollection("social", initialSocial);
  const toast = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<Stage | "全部">("全部");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(() => emptyPost(initialSocial.platforms[0]?.id ?? ""));

  const today = useToday() || store.lastUpdated;
  const { posts } = store;
  // Derived from snapshots rather than the stored delta7d: the GitHub sync route stores
  // the change since the previous sync in that field, which is not a 7-day figure.
  const platforms = store.platforms.map((p) => ({
    ...p,
    delta7d: computeDelta7d(p.history, today, p.followers),
  }));
  const editing = platforms.find((p) => p.id === editingId);
  const totalFollowers = platforms.reduce((sum, p) => sum + p.followers, 0);
  const totalDelta = platforms.reduce((sum, p) => sum + p.delta7d, 0);
  const connectedCount = platforms.filter((p) => p.connected).length;
  const activePosts = posts.filter((p) => p.stage !== "已发布").length;

  const visiblePosts = posts
    .filter((p) => stageFilter === "全部" || p.stage === stageFilter)
    .sort(
      (a, b) =>
        STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) ||
        (a.scheduledDate || "9999").localeCompare(b.scheduledDate || "9999")
    );

  async function savePlatform(
    id: string,
    patch: Pick<SocialPlatform, "handle" | "profileUrl" | "followers" | "connected">
  ): Promise<string | null> {
    const date = todayLocal();
    const ok = await update((prev) => ({
      ...prev,
      lastUpdated: date,
      platforms: prev.platforms.map((p) => (p.id === id ? recordFollowers(p, patch, date) : p)),
    }));
    if (!ok) return "保存失败，请重试";
    toast.show({
      message: patch.connected ? "已记录今日快照" : "已保存，暂不纳入监控",
      tone: "success",
    });
    return null;
  }

  const setPosts = (recipe: (posts: ContentPost[]) => ContentPost[]) =>
    update((prev) => ({ ...prev, posts: recipe(prev.posts) }));

  async function addPost(e: React.FormEvent) {
    e.preventDefault();
    const platform = platforms.find((p) => p.id === draft.platformId);
    if (!draft.title.trim() || !platform) return;
    const url = normalizeUrl(draft.url);
    if (url === null) {
      toast.show({ message: "链接需要是有效的 http(s) 地址", tone: "error" });
      return;
    }
    const post: ContentPost = {
      id: `post-${Date.now()}`,
      title: draft.title.trim(),
      platformId: platform.id,
      platformName: platform.name,
      stage: draft.stage,
      scheduledDate: draft.scheduledDate,
      url,
      notes: draft.notes.trim(),
    };
    const ok = await setPosts((list) => [post, ...list]);
    if (!ok) {
      toast.show({ message: "保存失败，表单内容已保留", tone: "error" });
      return;
    }
    setDraft(emptyPost(platform.id));
    setFormOpen(false);
  }

  function advancePost(id: string) {
    void setPosts((list) =>
      list.map((p) => {
        const next = STAGES[STAGES.indexOf(p.stage) + 1];
        return p.id === id && next ? { ...p, stage: next } : p;
      })
    );
  }

  async function deletePost(post: ContentPost) {
    const index = posts.findIndex((x) => x.id === post.id);
    const ok = await setPosts((list) => list.filter((x) => x.id !== post.id));
    if (!ok) return;
    toast.show({
      message: `已删除「${post.title}」`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => void setPosts((list) => restoreAt(list, post, index)),
      },
    });
  }

  const kpis = [
    { label: "总粉丝", value: totalFollowers.toLocaleString(), note: "全部平台合计", icon: Users },
    { label: "近 7 日变化", value: signed(totalDelta), note: "按各平台快照计算", icon: TrendingUp },
    {
      label: "已接入平台",
      value: `${connectedCount} / ${platforms.length}`,
      note: `数据更新于 ${store.lastUpdated}`,
      icon: Radio,
    },
    {
      label: "推进中的内容",
      value: String(activePosts),
      note: `已发布 ${posts.length - activePosts} 篇`,
      icon: Send,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="06 · Social & Audience"
        title="社交媒体与粉丝"
        description="多平台粉丝快照、七日变化与内容排期。"
        actions={<SaveIndicator status={status} file="social" />}
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="panel p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-ink-3">{kpi.label}</span>
                <Icon className="h-4 w-4 text-accent" />
              </div>
              <div className="font-editorial text-4xl leading-none text-ink tabular-nums">{kpi.value}</div>
              <div className="text-xs text-ink-3">{kpi.note}</div>
            </div>
          );
        })}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {platforms.map((p) => (
          <article key={p.id} className="panel-interactive p-5 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-ink">{p.name}</h2>
                {isHttpUrl(p.profileUrl) ? (
                  <a
                    href={p.profileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1 text-xs text-accent hover:underline"
                  >
                    <span className="truncate">{p.handle}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <div className="truncate text-xs text-ink-3">{p.handle}</div>
                )}
              </div>
              <StatusBadge tone={p.connected ? "emerald" : "amber"} dot>
                {p.connected ? "已接入" : "待绑定"}
              </StatusBadge>
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-editorial text-4xl leading-none text-ink tabular-nums">
                {p.followers.toLocaleString()}
              </span>
              <StatusBadge tone={deltaTone(p.delta7d)} className="tabular-nums">
                7 日 {signed(p.delta7d)}
              </StatusBadge>
            </div>
            <Sparkline platform={p} />
            <p className="text-xs text-ink-3 leading-relaxed flex-1">{p.role}</p>
            <button
              type="button"
              onClick={() => setEditingId(p.id)}
              className={secondaryButtonClass}
            >
              {p.connected ? (
                <TrendingUp className="h-3.5 w-3.5 text-accent" />
              ) : (
                <Link2 className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" />
              )}
              {p.connected ? "更新数据" : "绑定账号"}
            </button>
          </article>
        ))}
      </section>

      <section className="panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-ink">各平台粉丝对比</h2>
          <span className="text-xs text-ink-3">当前粉丝数，线性刻度</span>
        </div>
        <FollowerChart platforms={platforms} />
      </section>

      <section className="panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-ink">内容管线</h2>
          <button
            type="button"
            aria-expanded={formOpen}
            onClick={() => setFormOpen((v) => !v)}
            className={primaryButtonClass}
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {formOpen ? "收起" : "新增内容"}
          </button>
        </div>

        {formOpen && (
          <form
            onSubmit={addPost}
            className="rounded-2xl border border-veil/[0.075] bg-veil/[0.025] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Field label="标题" className="sm:col-span-2 lg:col-span-4">
                <input
                  type="text"
                  required
                  autoFocus
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="平台">
                <select
                  value={draft.platformId}
                  onChange={(e) => setDraft({ ...draft, platformId: e.target.value })}
                  className={inputClass}
                >
                  {platforms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="阶段">
                <select
                  value={draft.stage}
                  onChange={(e) => setDraft({ ...draft, stage: e.target.value as Stage })}
                  className={inputClass}
                >
                  {STAGES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="计划日期">
                <input
                  type="date"
                  value={draft.scheduledDate}
                  onChange={(e) => setDraft({ ...draft, scheduledDate: e.target.value })}
                  className={`${inputClass} tabular-nums [color-scheme:dark]`}
                />
              </Field>
              <Field label="链接（可选）">
                <input
                  type="text"
                  inputMode="url"
                  value={draft.url}
                  onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                  placeholder="https://"
                  className={inputClass}
                />
              </Field>
              <Field label="备注" className="sm:col-span-2 lg:col-span-4">
                <input
                  type="text"
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <button type="submit" disabled={!draft.title.trim()} className={primaryButtonClass}>
              <Plus className="h-3.5 w-3.5" />
              加入管线
            </button>
          </form>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {(["全部", ...STAGES] as const).map((s) => (
            <FilterPill key={s} active={stageFilter === s} onClick={() => setStageFilter(s)}>
              {s}
              <span className="ml-1.5 tabular-nums opacity-60">
                {s === "全部" ? posts.length : posts.filter((p) => p.stage === s).length}
              </span>
            </FilterPill>
          ))}
        </div>

        {visiblePosts.length === 0 ? (
          <EmptyState>{posts.length === 0 ? "还没有内容排期" : "该阶段没有内容"}</EmptyState>
        ) : (
          <ul className="divide-y divide-veil/[0.06]">
            {visiblePosts.map((post) => {
              const next = STAGES[STAGES.indexOf(post.stage) + 1];
              return (
                <li
                  key={post.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={STAGE_TONE[post.stage]} dot>
                        {post.stage}
                      </StatusBadge>
                      <StatusBadge tone="slate">{post.platformName}</StatusBadge>
                      <span className="text-xs font-mono text-ink-3 tabular-nums">
                        {post.scheduledDate || "未排期"}
                      </span>
                    </div>
                    <div className="text-[13px] font-medium text-ink break-words">
                      {isHttpUrl(post.url) ? (
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-accent-strong"
                        >
                          {post.title}
                          <ArrowUpRight className="ml-1 inline h-3 w-3 text-ink-3" />
                        </a>
                      ) : (
                        post.title
                      )}
                    </div>
                    {post.notes && (
                      <p className="text-xs text-ink-3 leading-relaxed break-words">
                        {post.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {next && (
                      <button
                        type="button"
                        onClick={() => advancePost(post.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-veil/[0.1] bg-veil/[0.04] hover:border-accent/40 px-2.5 py-1.5 text-xs font-medium text-ink transition"
                      >
                        <ArrowRight className="h-3 w-3 text-accent" />
                        {next}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deletePost(post)}
                      className={dangerIconButtonClass}
                      aria-label={`删除「${post.title}」`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {editing && (
        <PlatformDialog
          key={editing.id}
          platform={editing}
          onClose={() => setEditingId(null)}
          onSubmit={(patch) => savePlatform(editing.id, patch)}
        />
      )}
      {toast.node}
    </div>
  );
}
