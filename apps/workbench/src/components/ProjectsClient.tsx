"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  ArrowUpRight,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { ProjectItem } from "@/lib/types";
import { isHttpUrl, normalizeUrl, todayLocal, useCollection } from "@/lib/client";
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

type Status = ProjectItem["status"];
type Visibility = ProjectItem["visibility"];
type Category = ProjectItem["category"];

const STATUSES: Status[] = ["进行中", "维护中", "规划中", "已归档"];
const VISIBILITIES = ["ALL", "PRIVATE", "PUBLIC"] as const;
const CATEGORIES: Category[] = ["核心科研", "Agent / 工程", "基础设施", "主页与简历", "创意项目"];

const STATUS_DOT: Record<Status, string> = {
  进行中: "bg-emerald-400",
  维护中: "bg-sky-400",
  规划中: "bg-amber-400",
  已归档: "bg-ink-4",
};

const EMPTY_DRAFT = {
  name: "",
  repoUrl: "",
  visibility: "PRIVATE" as Visibility,
  category: "核心科研" as Category,
  status: "规划中" as Status,
  language: "",
  description: "",
  nextMilestone: "",
};

function MilestoneEditor({
  value,
  onSave,
}: {
  value: string;
  onSave: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const closed = useRef(true);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  function open() {
    closed.current = false;
    setText(value);
    setEditing(true);
  }

  // Enter / Escape unmount the input, which can also fire blur; only close once.
  function close(save: boolean) {
    if (closed.current) return;
    closed.current = true;
    setEditing(false);
    const next = text.trim();
    if (save && next !== value) onSave(next);
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={open}
        title="点击编辑下一里程碑"
        className="group w-full flex items-start gap-2 rounded-xl bg-veil/[0.03] border border-veil/[0.07] hover:border-accent/35 px-3 py-2 text-left text-[13px] transition"
      >
        <span className="shrink-0 text-ink-3">下一步</span>
        <span
          className={clsx("flex-1 min-w-0 break-words", value ? "text-accent" : "text-ink-4")}
        >
          {value || "点击填写"}
        </span>
        <Pencil className="h-3 w-3 shrink-0 mt-0.5 text-ink-4 group-hover:text-accent-strong transition" />
      </button>
    );
  }

  return (
    <input
      ref={inputRef}
      type="text"
      autoFocus
      aria-label="下一里程碑"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => close(true)}
      onKeyDown={(e) => {
        // Enter that confirms a Chinese IME candidate must not submit.
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Enter") close(true);
        if (e.key === "Escape") close(false);
      }}
      className={inputClass}
    />
  );
}

export function ProjectsClient({ initialProjects }: { initialProjects: ProjectItem[] }) {
  const {
    data: projects,
    status,
    update,
    refresh,
    flush,
  } = useCollection("projects", initialProjects);
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "全部">("全部");
  const [visibility, setVisibility] = useState<(typeof VISIBILITIES)[number]>("ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [syncing, setSyncing] = useState(false);

  const q = query.trim().toLowerCase();
  const matched = projects.filter(
    (p) =>
      (visibility === "ALL" || p.visibility === visibility) &&
      (!q ||
        [p.name, p.description, p.nextMilestone, p.language, p.category]
          .join("\n")
          .toLowerCase()
          .includes(q))
  );
  const visible = matched
    .filter((p) => statusFilter === "全部" || p.status === statusFilter)
    .sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
    );

  async function syncGitHub() {
    setSyncing(true);
    try {
      // The sync route rewrites projects.json, so let queued edits land first.
      await flush();
      const res = await fetch("/api/github/sync", { method: "POST" });
      const result = (await res.json()) as {
        ok?: boolean;
        updatedCount?: number;
        addedCount?: number;
        error?: string;
      };
      if (!res.ok || !result.ok) throw new Error(result.error || `同步失败（${res.status}）`);
      const reloaded = await refresh();
      toast.show(
        reloaded
          ? {
              message: `GitHub 已同步：更新 ${result.updatedCount ?? 0} 个，新增 ${result.addedCount ?? 0} 个`,
              tone: "success",
            }
          : { message: "GitHub 已同步，但列表刷新失败，请刷新页面", tone: "error" }
      );
    } catch (err) {
      toast.show({
        message: err instanceof Error ? err.message : "同步失败",
        tone: "error",
      });
    } finally {
      setSyncing(false);
    }
  }

  function patchProject(id: string, patch: Partial<ProjectItem>) {
    void update((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  async function addProject(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name) return;
    // GitHub sync matches repositories by lower-cased name.
    if (projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      toast.show({ message: `已存在同名项目 ${name}`, tone: "error" });
      return;
    }
    const repoUrl = normalizeUrl(draft.repoUrl);
    if (repoUrl === null) {
      toast.show({ message: "仓库链接需要是有效的 http(s) 地址", tone: "error" });
      return;
    }
    const project: ProjectItem = {
      id: `proj-${Date.now()}`,
      name,
      repoUrl,
      visibility: draft.visibility,
      category: draft.category,
      status: draft.status,
      language: draft.language.trim() || "未指定",
      updatedAt: todayLocal(),
      description: draft.description.trim(),
      nextMilestone: draft.nextMilestone.trim(),
      pinned: false,
    };
    const ok = await update((prev) => [project, ...prev]);
    if (!ok) {
      toast.show({ message: "保存失败，表单内容已保留", tone: "error" });
      return;
    }
    setDraft(EMPTY_DRAFT);
    setFormOpen(false);
    toast.show({ message: `已添加项目 ${name}`, tone: "success" });
  }

  async function deleteProject(project: ProjectItem) {
    const index = projects.findIndex((x) => x.id === project.id);
    const ok = await update((prev) => prev.filter((x) => x.id !== project.id));
    if (!ok) return;
    toast.show({
      message: `已移除 ${project.name}（不影响 GitHub 仓库）`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => void update((prev) => restoreAt(prev, project, index)),
      },
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="05 · Research & Engineering"
        title="我的 Projects"
        description="科研与工程仓库的状态、里程碑和可见性，仓库元数据可从 GitHub 同步。"
        actions={
          <>
            <SaveIndicator status={status} file="projects" />
            <button
              type="button"
              onClick={() => void syncGitHub()}
              disabled={syncing}
              className={secondaryButtonClass}
            >
              <RefreshCw className={clsx("h-3.5 w-3.5 text-accent", syncing && "animate-spin")} />
              {syncing ? "同步中..." : "从 GitHub 同步"}
            </button>
            <button
              type="button"
              aria-expanded={formOpen}
              onClick={() => setFormOpen((v) => !v)}
              className={primaryButtonClass}
            >
              {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {formOpen ? "收起" : "新增项目"}
            </button>
          </>
        }
      />

      <div className="panel p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索项目、说明、里程碑、语言"
            aria-label="搜索项目"
            className={`${inputClass} pl-9`}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["全部", ...STATUSES] as const).map((s) => (
            <FilterPill key={s} active={statusFilter === s} onClick={() => setStatusFilter(s)}>
              {s}
              <span className="ml-1.5 tabular-nums opacity-60">
                {s === "全部" ? matched.length : matched.filter((p) => p.status === s).length}
              </span>
            </FilterPill>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 lg:border-l lg:border-veil/[0.075] lg:pl-3">
          {VISIBILITIES.map((v) => (
            <FilterPill key={v} active={visibility === v} onClick={() => setVisibility(v)}>
              {v}
            </FilterPill>
          ))}
        </div>
      </div>

      {/* Edits made mid-sync would overwrite what the sync route is writing. */}
      <fieldset disabled={syncing} className="space-y-6 min-w-0 disabled:opacity-60 transition">
        {formOpen && (
          <form onSubmit={addProject} className="panel p-5 space-y-4">
            <h2 className="text-[15px] font-semibold text-ink">新增项目</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Field label="名称" className="sm:col-span-2">
                <input
                  type="text"
                  required
                  autoFocus
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="仓库链接（可选）" className="sm:col-span-2">
                <input
                  type="text"
                  inputMode="url"
                  value={draft.repoUrl}
                  onChange={(e) => setDraft({ ...draft, repoUrl: e.target.value })}
                  placeholder="https://github.com/your-name/"
                  className={inputClass}
                />
              </Field>
              <Field label="可见性">
                <select
                  value={draft.visibility}
                  onChange={(e) =>
                    setDraft({ ...draft, visibility: e.target.value as Visibility })
                  }
                  className={inputClass}
                >
                  <option>PRIVATE</option>
                  <option>PUBLIC</option>
                </select>
              </Field>
              <Field label="分类">
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as Category })}
                  className={inputClass}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="状态">
                <select
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}
                  className={inputClass}
                >
                  {STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="主要语言">
                <input
                  type="text"
                  value={draft.language}
                  onChange={(e) => setDraft({ ...draft, language: e.target.value })}
                  placeholder="Python"
                  className={inputClass}
                />
              </Field>
              <Field label="说明" className="sm:col-span-2">
                <input
                  type="text"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="下一里程碑" className="sm:col-span-2">
                <input
                  type="text"
                  value={draft.nextMilestone}
                  onChange={(e) => setDraft({ ...draft, nextMilestone: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <button type="submit" disabled={!draft.name.trim()} className={primaryButtonClass}>
              <Plus className="h-3.5 w-3.5" />
              添加项目
            </button>
          </form>
        )}

        {visible.length === 0 ? (
          <EmptyState>
            {projects.length === 0 ? "还没有项目，可从 GitHub 同步或手动新增" : "没有匹配的项目"}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {visible.map((project) => (
              <article
                key={project.id}
                className={clsx(
                  "panel-interactive p-5 flex flex-col gap-3",
                  project.status === "已归档" && "opacity-70"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-2">
                    {isHttpUrl(project.repoUrl) ? (
                      <a
                        href={project.repoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[15px] font-medium text-ink hover:text-accent-strong break-all"
                      >
                        {project.name}
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                      </a>
                    ) : (
                      <div className="text-[15px] font-medium text-ink break-all">
                        {project.name}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge tone={project.visibility === "PRIVATE" ? "amber" : "ocean"}>
                        {project.visibility}
                      </StatusBadge>
                      <StatusBadge tone="slate">{project.category}</StatusBadge>
                    </div>
                  </div>
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      aria-pressed={project.pinned}
                      onClick={() => patchProject(project.id, { pinned: !project.pinned })}
                      className={clsx(iconButtonClass, project.pinned && "text-accent!")}
                      aria-label={project.pinned ? `取消置顶 ${project.name}` : `置顶 ${project.name}`}
                    >
                      <Pin className={clsx("h-3.5 w-3.5", project.pinned && "fill-current")} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteProject(project)}
                      className={dangerIconButtonClass}
                      aria-label={`从工作台移除 ${project.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-[13px] text-ink-3 leading-relaxed flex-1 break-words">
                  {project.description}
                </p>

                <MilestoneEditor
                  value={project.nextMilestone}
                  onSave={(nextMilestone) => patchProject(project.id, { nextMilestone })}
                />

                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2">
                    <span
                      className={clsx("h-1.5 w-1.5 rounded-full", STATUS_DOT[project.status])}
                    />
                    <span className="sr-only">{project.name} 状态</span>
                    <select
                      value={project.status}
                      onChange={(e) =>
                        patchProject(project.id, { status: e.target.value as Status })
                      }
                      className="rounded-xl bg-surface border border-veil/[0.1] px-2 py-1 text-xs text-ink focus:outline-none focus:border-accent"
                    >
                      {STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <span className="text-xs font-mono text-ink-3 tabular-nums">
                    {project.language} · {project.updatedAt}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </fieldset>
      {toast.node}
    </div>
  );
}
