"use client";

import { useState } from "react";
import { ArrowUpRight, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import type { IntegrationConfig, KnowledgeItem } from "@/lib/types";
import { isHttpUrl, normalizeUrl, parseTags, todayLocal, useCollection } from "@/lib/client";
import { FeishuBanner } from "./FeishuBanner";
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

type Category = KnowledgeItem["category"];
type Status = KnowledgeItem["status"];

const CATEGORIES: Category[] = ["飞书文档", "论文笔记", "方法论", "代码与工具", "会议纪要"];
const STATUSES: Status[] = ["核心沉淀", "整理中", "待归档"];

const STATUS_TONE: Record<Status, "emerald" | "ocean" | "amber"> = {
  核心沉淀: "emerald",
  整理中: "ocean",
  待归档: "amber",
};

const EMPTY_DRAFT = {
  title: "",
  category: "论文笔记" as Category,
  status: "整理中" as Status,
  sourceUrl: "",
  tags: "",
  summary: "",
};

export function KnowledgeClient({
  feishu,
  initialKnowledge,
}: {
  feishu: IntegrationConfig["feishu"];
  initialKnowledge: KnowledgeItem[];
}) {
  const { data: items, status, update } = useCollection("knowledge", initialKnowledge);
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "全部">("全部");
  const [statusFilter, setStatusFilter] = useState<Status | "全部">("全部");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const searched = items.filter((item) => {
    const haystack = [item.title, item.summary, ...item.tags].join("\n").toLowerCase();
    return (
      terms.every((t) => haystack.includes(t)) &&
      (statusFilter === "全部" || item.status === statusFilter)
    );
  });
  const visible = searched
    .filter((item) => category === "全部" || item.category === category)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title.trim()) return;
    const sourceUrl = normalizeUrl(draft.sourceUrl);
    if (sourceUrl === null) {
      toast.show({ message: "来源链接需要是有效的 http(s) 地址", tone: "error" });
      return;
    }
    const item: KnowledgeItem = {
      id: `kb-${Date.now()}`,
      title: draft.title.trim(),
      category: draft.category,
      status: draft.status,
      sourceUrl,
      tags: parseTags(draft.tags),
      summary: draft.summary.trim(),
      updatedAt: todayLocal(),
    };
    const ok = await update((prev) => [item, ...prev]);
    if (!ok) {
      toast.show({ message: "保存失败，表单内容已保留", tone: "error" });
      return;
    }
    setDraft({ ...EMPTY_DRAFT, category: draft.category });
    setFormOpen(false);
    toast.show({ message: `已加入知识库：${item.title}`, tone: "success" });
  }

  function cycleStatus(id: string) {
    void update((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: STATUSES[(STATUSES.indexOf(item.status) + 1) % STATUSES.length],
              updatedAt: todayLocal(),
            }
          : item
      )
    );
  }

  async function deleteItem(item: KnowledgeItem) {
    const index = items.findIndex((x) => x.id === item.id);
    const ok = await update((prev) => prev.filter((x) => x.id !== item.id));
    if (!ok) return;
    toast.show({
      message: `已删除「${item.title}」`,
      tone: "info",
      action: {
        label: "撤销",
        onClick: () => void update((prev) => restoreAt(prev, item, index)),
      },
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="03 · Knowledge Vault"
        title="我的知识库"
        description="飞书 Wiki 的本地索引：论文笔记、方法论、工具与会议纪要，统一检索和标记沉淀状态。"
        actions={
          <>
            <SaveIndicator status={status} file="knowledge" />
            <button
              type="button"
              aria-expanded={formOpen}
              onClick={() => setFormOpen((v) => !v)}
              className={primaryButtonClass}
            >
              {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {formOpen ? "收起" : "新增条目"}
            </button>
          </>
        }
      />

      <FeishuBanner
        title={feishu.wikiTitle}
        url={feishu.wikiUrl}
        kind="知识库"
        description={`本地索引 ${items.length} 条，原文与协作在飞书 Wiki`}
      />

      {formOpen && (
        <form onSubmit={addItem} className="panel p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-ink">新增知识条目</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="标题" className="md:col-span-2">
              <input
                type="text"
                required
                autoFocus
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="例如：Latent memory 论文的评测协议对比"
                className={inputClass}
              />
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
            <Field label="来源链接（可选）">
              <input
                type="text"
                inputMode="url"
                value={draft.sourceUrl}
                onChange={(e) => setDraft({ ...draft, sourceUrl: e.target.value })}
                placeholder="https://"
                className={inputClass}
              />
            </Field>
            <Field label="标签（逗号分隔）">
              <input
                type="text"
                value={draft.tags}
                onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                placeholder="World Memory, 评测"
                className={inputClass}
              />
            </Field>
            <Field label="摘要" className="md:col-span-2">
              <textarea
                rows={3}
                value={draft.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                placeholder="核心结论，以及它改变了哪个判断"
                className={`${inputClass} leading-relaxed resize-y`}
              />
            </Field>
          </div>
          <button type="submit" disabled={!draft.title.trim()} className={primaryButtonClass}>
            <Plus className="h-3.5 w-3.5" />
            加入知识库
          </button>
        </form>
      )}

      <div className="panel p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-3" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索标题、摘要、标签；空格分隔多个关键词"
              aria-label="搜索知识库"
              className={`${inputClass} pl-9`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["全部", ...STATUSES] as const).map((s) => (
              <FilterPill key={s} active={statusFilter === s} onClick={() => setStatusFilter(s)}>
                {s === "全部" ? "全部状态" : s}
              </FilterPill>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["全部", ...CATEGORIES] as const).map((c) => (
            <FilterPill key={c} active={category === c} onClick={() => setCategory(c)}>
              {c}
              <span className="ml-1.5 tabular-nums opacity-60">
                {c === "全部"
                  ? searched.length
                  : searched.filter((i) => i.category === c).length}
              </span>
            </FilterPill>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState>
          {items.length === 0 ? "知识库还是空的，点击右上角新增条目" : "没有匹配的条目，换个关键词或筛选条件"}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((item) => (
            <article key={item.id} className="panel-interactive p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge tone="slate">{item.category}</StatusBadge>
                <button
                  type="button"
                  onClick={() => cycleStatus(item.id)}
                  title={`切换状态：${STATUSES.join(" → ")}`}
                  aria-label={`状态：${item.status}，点击切换`}
                  className="group rounded-full"
                >
                  <StatusBadge tone={STATUS_TONE[item.status]}>
                    {item.status}
                    <RefreshCw className="h-2.5 w-2.5 opacity-50 group-hover:opacity-100 transition" />
                  </StatusBadge>
                </button>
              </div>
              <h3 className="text-[15px] font-medium text-ink leading-snug break-words">
                {item.title}
              </h3>
              <p className="text-[13px] text-ink-3 leading-relaxed flex-1 break-words whitespace-pre-wrap">
                {item.summary}
              </p>
              {item.tags.length > 0 && (
                <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-ink-3">
                  {item.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setQuery(tag)}
                      className="hover:text-accent-strong transition"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between border-t border-veil/[0.06] pt-3">
                <span className="text-xs font-mono text-ink-3 tabular-nums">
                  {item.updatedAt}
                </span>
                <div className="flex items-center gap-1">
                  {isHttpUrl(item.sourceUrl) && (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-medium text-accent hover:bg-accent/10 transition"
                    >
                      打开原文
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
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
      )}
      {toast.node}
    </div>
  );
}
