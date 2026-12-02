import Link from "next/link";
import { ArrowUpRight, Link2, Settings2 } from "lucide-react";
import { isHttpUrl } from "@/lib/client";
import { StatusBadge } from "./StatusBadge";
import { primaryButtonClass } from "./WorkbenchUI";

export function FeishuBanner({
  title,
  url,
  kind,
  description,
}: {
  title: string;
  url: string;
  kind: "日记文档" | "知识库";
  description: string;
}) {
  if (!isHttpUrl(url)) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-amber-300/20 bg-gradient-to-r from-amber-300/[0.07] via-amber-200/[0.03] to-transparent p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-9 w-9 rounded-2xl border border-amber-300/25 bg-amber-300/10 flex items-center justify-center text-amber-700 dark:text-amber-200 shrink-0">
            <Link2 className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <div className="text-[15px] font-medium text-amber-700 dark:text-amber-100">
              尚未绑定飞书{kind}《{title}》
            </div>
            <p className="text-[13px] text-ink-3 leading-relaxed max-w-xl">
              {url
                ? "当前填写的链接不是有效的 http(s) 地址，请前往设置页修正。"
                : "在「集成与配置中心」粘贴飞书文档链接后，此处将升级为一键直达入口；本地记录不受影响。"}
            </p>
          </div>
        </div>
        <Link
          href="/settings"
          className="inline-flex items-center justify-center gap-1.5 shrink-0 rounded-2xl border border-amber-300/30 bg-amber-300/10 hover:bg-amber-300/20 px-4 py-2 text-[13px] font-medium text-amber-700 dark:text-amber-100 transition"
        >
          <Settings2 className="h-3.5 w-3.5" />
          去配置链接
        </Link>
      </div>
    );
  }

  return (
    <div className="panel-hero p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[15px] font-semibold text-ink">飞书《{title}》</h2>
          <StatusBadge tone="emerald" dot>
            CONNECTED
          </StatusBadge>
        </div>
        <p className="text-[13px] text-ink-3">{description}</p>
        <p className="truncate text-xs font-mono text-ink-3">{url}</p>
      </div>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className={`${primaryButtonClass} shrink-0`}
      >
        打开飞书{kind}
        <ArrowUpRight className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}
