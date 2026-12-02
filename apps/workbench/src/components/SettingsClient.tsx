"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  Link2,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { IntegrationConfig } from "@/lib/types";
import { PageHeader, StatusBadge } from "./StatusBadge";
import { Field, inputClass, primaryButtonClass } from "./WorkbenchUI";

export function SettingsClient({
  initialWorkspace,
}: {
  initialWorkspace: IntegrationConfig;
}) {
  const [config, setConfig] = useState(initialWorkspace);
  const [savedBanner, setSavedBanner] = useState(false);
  const [saving, setSaving] = useState(false);

  async function saveAll(next: IntegrationConfig = config) {
    setSaving(true);
    setSavedBanner(false);
    try {
      const res = await fetch("/api/store/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (res.ok) {
        setConfig(next);
        setSavedBanner(true);
        setTimeout(() => setSavedBanner(false), 3000);
      }
    } finally {
      setSaving(false);
    }
  }

  function toggleTomorrowItem(id: string) {
    const next: IntegrationConfig = {
      ...config,
      tomorrowChecklist: config.tomorrowChecklist.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    };
    void saveAll(next);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SYS · Integration & Security"
        title="集成与配置中心"
        description="绑定飞书《我的日记》与知识库链接、个人主页地址以及隐私门禁策略。所有配置即时写入 data/workspace.json。"
        actions={
          <button
            type="button"
            onClick={() => void saveAll()}
            disabled={saving}
            className={primaryButtonClass}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "保存中..." : "保存全部配置"}
          </button>
        }
      />

      {savedBanner && (
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] px-4 py-3 text-[13px] text-emerald-700 dark:text-emerald-200 animate-rise">
          配置已写入 data/workspace.json，全站即刻生效。
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="panel p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Link2 className="h-4 w-4 text-accent" />
              <h2 className="text-[15px] font-semibold text-ink">
                飞书文档 &amp; 知识库绑定
              </h2>
            </div>
            <StatusBadge
              tone={
                config.feishu.diaryUrl && config.feishu.wikiUrl ? "emerald" : "amber"
              }
              dot
            >
              {config.feishu.diaryUrl && config.feishu.wikiUrl
                ? "已就绪"
                : "待绑定链接"}
            </StatusBadge>
          </div>

          <div className="space-y-4">
            <Field label="飞书日记 URL（我的日记）">
              <input
                type="url"
                value={config.feishu.diaryUrl}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    feishu: { ...config.feishu, diaryUrl: e.target.value },
                  })
                }
                placeholder="https://xxx.feishu.cn/docx/..."
                className={inputClass}
              />
            </Field>

            <Field label="飞书日记 Doc Token（可选，用于后续 lark-cli / API 自动同步）">
              <input
                type="text"
                value={config.feishu.diaryDocToken}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    feishu: { ...config.feishu, diaryDocToken: e.target.value },
                  })
                }
                placeholder="doxcnxxxxxxxxxxxx"
                className={`${inputClass} font-mono`}
              />
            </Field>

            <Field label="飞书知识库 URL（我的知识库）">
              <input
                type="url"
                value={config.feishu.wikiUrl}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    feishu: { ...config.feishu, wikiUrl: e.target.value },
                  })
                }
                placeholder="https://xxx.feishu.cn/wiki/..."
                className={inputClass}
              />
            </Field>

            <Field label="飞书同步模式规划">
              <select
                value={config.feishu.syncMode}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    feishu: {
                      ...config.feishu,
                      syncMode: e.target.value as IntegrationConfig["feishu"]["syncMode"],
                    },
                  })
                }
                className={inputClass}
              >
                <option value="manual-link">快捷直达 + 本地随记（v0 默认）</option>
                <option value="lark-cli">本地 lark-cli 只读拉取 + 追加（推荐 v1）</option>
                <option value="openapi">云端飞书 OpenAPI Webhook / Cron</option>
              </select>
            </Field>
          </div>
        </div>

        <div className="panel p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-[15px] font-semibold text-ink">
              个人主页与隐私门禁
            </h2>
          </div>

          <div className="space-y-4">
            <Field label="个人主页 Live URL">
              <input
                type="url"
                value={config.homepage.liveUrl}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    homepage: { ...config.homepage, liveUrl: e.target.value },
                  })
                }
                className={`${inputClass} font-mono`}
              />
            </Field>

            <Field label="个人主页 Repo URL">
              <input
                type="url"
                value={config.homepage.repoUrl}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    homepage: { ...config.homepage, repoUrl: e.target.value },
                  })
                }
                className={`${inputClass} font-mono`}
              />
            </Field>

            <div className="rounded-2xl bg-well/40 border border-veil/[0.07] p-4 space-y-2 text-[13px] text-ink-2">
              <div className="font-medium text-ink">隐私门禁与部署说明</div>
              <p className="text-ink-3 leading-relaxed">
                默认仅监听本机 <code className="text-accent">127.0.0.1:3080</code>；
                跨设备推荐在 Mac Mini 常驻服务并通过{" "}
                <code className="text-accent">Tailscale</code> 访问，同时在{" "}
                <code className="text-accent">.env.local</code> 设置{" "}
                <code className="text-accent">HAOCEANLAB_PASSCODE</code> 开启全站 HttpOnly
                口令保护。若未来迁移至 Vercel 等只读无服务器平台，需先将{" "}
                <code className="text-accent">src/lib/store.ts</code> 切换为托管数据库。
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="panel p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          <h2 className="text-[15px] font-semibold text-ink">
            集成推进清单（可勾选）
          </h2>
        </div>
        <div className="divide-y divide-veil/[0.06]">
          {config.tomorrowChecklist.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleTomorrowItem(item.id)}
              className="w-full py-3 flex items-center gap-3 text-left hover:bg-veil/[0.03] px-2.5 rounded-2xl transition cursor-pointer"
            >
              {item.done ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Circle className="h-4 w-4 text-ink-4 shrink-0" />
              )}
              <StatusBadge tone="ocean">{item.module}</StatusBadge>
              <span
                className={`text-[13px] ${
                  item.done ? "line-through text-ink-4" : "text-ink"
                }`}
              >
                {item.title}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
