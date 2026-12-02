"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  FileText,
  GitBranch,
  Globe,
  Plus,
  Trash2,
} from "lucide-react";
import type { IntegrationConfig } from "@/lib/types";
import { PageHeader, StatusBadge } from "./StatusBadge";
import {
  dangerIconButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./WorkbenchUI";

export function HomepageClient({
  initialWorkspace,
}: {
  initialWorkspace: IntegrationConfig;
}) {
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const [newTask, setNewTask] = useState("");
  const [newSection, setNewSection] = useState("Projects");
  const [saving, setSaving] = useState(false);

  async function save(next: IntegrationConfig) {
    setWorkspace(next);
    setSaving(true);
    try {
      await fetch("/api/store/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
    } finally {
      setSaving(false);
    }
  }

  function toggleTask(id: string) {
    const next: IntegrationConfig = {
      ...workspace,
      homepage: {
        ...workspace.homepage,
        checklist: workspace.homepage.checklist.map((item) =>
          item.id === id ? { ...item, done: !item.done } : item
        ),
      },
    };
    void save(next);
  }

  function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTask.trim()) return;
    const next: IntegrationConfig = {
      ...workspace,
      homepage: {
        ...workspace.homepage,
        checklist: [
          ...workspace.homepage.checklist,
          {
            id: `hp-${Date.now()}`,
            label: newTask.trim(),
            done: false,
            section: newSection,
          },
        ],
      },
    };
    setNewTask("");
    void save(next);
  }

  function deleteTask(id: string) {
    const next: IntegrationConfig = {
      ...workspace,
      homepage: {
        ...workspace.homepage,
        checklist: workspace.homepage.checklist.filter((item) => item.id !== id),
      },
    };
    void save(next);
  }

  const completed = workspace.homepage.checklist.filter((c) => c.done).length;
  const total = workspace.homepage.checklist.length;
  const pct = total ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="01 · Personal Homepage Ops"
        title="个人主页管理"
        description="统一管理对外学术主页与简历仓库的发布状态、迭代清单和实时预览。"
        actions={
          <>
            <a
              href={workspace.homepage.repoUrl}
              target="_blank"
              rel="noreferrer"
              className={secondaryButtonClass}
            >
              <GitBranch className="h-3.5 w-3.5 text-accent" />
              源码仓库
            </a>
            <a
              href={workspace.homepage.resumeRepoUrl}
              target="_blank"
              rel="noreferrer"
              className={secondaryButtonClass}
            >
              <FileText className="h-3.5 w-3.5 text-indigo-700 dark:text-indigo-300" />
              Resume 仓库
            </a>
            <a
              href={workspace.homepage.liveUrl}
              target="_blank"
              rel="noreferrer"
              className={primaryButtonClass}
            >
              <Globe className="h-3.5 w-3.5" />
              打开线上主页
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </>
        }
      />

      {/* Telemetry Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="panel p-5 space-y-3">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-3">
            LIVE ENDPOINT
          </div>
          <a
            href={workspace.homepage.liveUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[15px] font-mono text-accent hover:text-accent-strong break-all inline-flex items-center gap-1"
          >
            {workspace.homepage.liveUrl}
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </a>
          <div>
            <StatusBadge tone="emerald" dot>
              GitHub Pages · {workspace.homepage.deployBranch}
            </StatusBadge>
          </div>
        </div>

        <div className="panel p-5 space-y-2.5">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-3">
            PUBLIC POSITIONING
          </div>
          <p className="text-[13px] text-ink-2 leading-relaxed">
            {workspace.owner.tagline}
          </p>
        </div>

        <div className="panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-3">
              ITERATION PROGRESS
            </span>
            <span className="font-mono text-[13px] text-ink-3 tabular-nums">{pct}%</span>
          </div>
          <div className="font-editorial text-4xl leading-none text-ink tabular-nums">
            {completed} <span className="text-ink-4 text-2xl">/ {total}</span>
          </div>
          <div className="h-1.5 rounded-full bg-veil/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-tangerine transition-all"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
          <div className="font-mono text-[11.5px] text-ink-3">
            {saving ? "WRITING · data/workspace.json" : "SYNC · data/workspace.json"}
          </div>
        </div>
      </div>

      {/* Checklist & Browser-Bezel Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 panel p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-3">
                RELEASE CHECKLIST
              </div>
              <h2 className="text-base font-semibold text-ink mt-0.5">
                主页更新维护清单
              </h2>
            </div>
            <StatusBadge tone="ocean">实时持久化</StatusBadge>
          </div>

          <form onSubmit={addTask} className="flex flex-col sm:flex-row gap-2">
            <select
              value={newSection}
              onChange={(e) => setNewSection(e.target.value)}
              className={`${inputClass} sm:w-40`}
            >
              <option value="Bio">Bio</option>
              <option value="Publications & Projects">Publications &amp; Projects</option>
              <option value="CV">CV</option>
              <option value="Links">Links</option>
              <option value="Design">Design</option>
            </select>
            <input
              type="text"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              placeholder="新增主页待更新项..."
              className={`${inputClass} flex-1`}
            />
            <button type="submit" className={`${primaryButtonClass} shrink-0`}>
              <Plus className="h-3.5 w-3.5" />
              添加
            </button>
          </form>

          <ul className="divide-y divide-veil/[0.06]">
            {workspace.homepage.checklist.map((item) => (
              <li
                key={item.id}
                className="py-3 flex items-center justify-between gap-3 group"
              >
                <button
                  type="button"
                  onClick={() => toggleTask(item.id)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                >
                  {item.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-ink-4 shrink-0" />
                  )}
                  <StatusBadge tone="slate">{item.section}</StatusBadge>
                  <span
                    className={`text-[13px] truncate ${
                      item.done ? "line-through text-ink-4" : "text-ink"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteTask(item.id)}
                  className={`${dangerIconButtonClass} opacity-0 group-hover:opacity-100`}
                  aria-label="删除"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Browser Frame Preview */}
        <div className="lg:col-span-6 panel overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-veil/[0.07] bg-veil/[0.02] flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-veil/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-veil/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-veil/15" />
            </div>
            <div className="flex-1 max-w-xs mx-auto rounded-xl border border-veil/[0.07] bg-well/40 px-3 py-1 text-center font-mono text-xs text-ink-3 truncate">
              {workspace.homepage.liveUrl.replace(/^https?:\/\//, "")}
            </div>
            <a
              href={workspace.homepage.liveUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[13px] text-accent hover:text-accent-strong shrink-0"
            >
              ↗
            </a>
          </div>
          <div className="flex-1 min-h-[420px] bg-white">
            <iframe
              src={workspace.homepage.liveUrl}
              title="Hao Personal Homepage Preview"
              className="w-full h-full min-h-[420px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
