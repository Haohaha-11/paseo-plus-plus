"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import {
  ArrowUpRight,
  BookMarked,
  BookOpenText,
  Command,
  FlaskConical,
  FolderGit2,
  Github,
  Globe,
  LayoutGrid,
  Menu,
  Moon,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  Sun,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { useTheme } from "@/lib/theme";

interface NavItem {
  href: string;
  code: string;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", code: "00", label: "工作台总览", sub: "Command Center", icon: LayoutGrid },
  { href: "/homepage", code: "01", label: "个人主页", sub: "GitHub Pages", icon: Globe },
  { href: "/diary", code: "02", label: "我的日记", sub: "飞书文档 & 随记", icon: BookOpenText },
  { href: "/knowledge", code: "03", label: "我的知识库", sub: "Wiki & 研究沉淀", icon: BookMarked },
  { href: "/distill", code: "04", label: "我的蒸馏", sub: "发现 → 筛选 → 核查 → 转化", icon: FlaskConical },
  { href: "/projects", code: "05", label: "Projects", sub: "科研与工程看板", icon: FolderGit2 },
  { href: "/social", code: "06", label: "社媒与粉丝", sub: "增长趋势 & 排期", icon: Radio },
  { href: "/me", code: "07", label: "数字我", sub: "个人档案 & 记忆碎片", icon: UserRound },
  { href: "/finance", code: "08", label: "理财", sub: "净资产 · 记账 · 预算", icon: Wallet },
];

const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  code: "SYS",
  label: "集成与配置",
  sub: "飞书 · GitHub · 安全",
  icon: Settings2,
};

const ALL_NAV_ITEMS = [...NAV_ITEMS, SETTINGS_ITEM];

/** Haoceanlab mark: two stacked waves inside a pebble. */
export function HaoceanMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <rect width="32" height="32" rx="11" fill="currentColor" />
      <path
        d="M7 19.2c2.3-2.9 4.6-2.9 6.9 0s4.6 2.9 6.9 0c1-1.2 2-1.9 3.2-2.2"
        stroke="var(--color-lemon)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M7 13.2c2.3-2.9 4.6-2.9 6.9 0s4.6 2.9 6.9 0c1-1.2 2-1.9 3.2-2.2"
        stroke="var(--color-paper)"
        strokeOpacity="0.55"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function RailLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-label={item.label}
      className={clsx(
        "group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition",
        active
          ? "bg-well text-ink shadow-[0_10px_24px_-12px_rgba(60,50,20,0.45)] dark:bg-veil/[0.12] dark:shadow-none"
          : "text-ink-3 hover:text-ink hover:bg-well/50 dark:hover:bg-veil/[0.06]"
      )}
    >
      <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2 : 1.6} />
      <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-[11px] font-medium text-paper opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100 z-50">
        {item.label}
        <span className="ml-1.5 font-mono text-[10px] opacity-60">{item.code}</span>
      </span>
    </Link>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "切换到亮色" : "切换到暗色"}
      title={theme === "dark" ? "亮色模式" : "暗色模式"}
      className={clsx(
        "inline-flex h-10 w-10 items-center justify-center rounded-full border border-veil/[0.08] bg-well/55 text-ink-2 hover:text-ink hover:bg-well/85 backdrop-blur-md transition cursor-pointer",
        className
      )}
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [cmdIndex, setCmdIndex] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdIndex(0);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  const currentNav = useMemo(
    () => ALL_NAV_ITEMS.find((item) => isActive(pathname, item.href)) ?? ALL_NAV_ITEMS[0],
    [pathname]
  );

  const filteredCmd = useMemo(() => {
    const q = cmdQuery.toLowerCase();
    return ALL_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [cmdQuery]);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  async function handleGitHubSync() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await fetch("/api/github/sync", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        updatedCount?: number;
        addedCount?: number;
        error?: string;
      };
      if (data.ok) {
        setSyncMsg(`已同步 · 更新 ${data.updatedCount ?? 0} / 新增 ${data.addedCount ?? 0}`);
        router.refresh();
      } else {
        setSyncMsg(data.error || "同步失败");
      }
    } catch {
      setSyncMsg("网络或本地接口不可达");
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncMsg(null), 4000);
    }
  }

  function go(href: string) {
    router.push(href);
    setCmdOpen(false);
    setCmdQuery("");
  }

  function handleCmdKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCmdIndex((i) => Math.min(i + 1, Math.max(0, filteredCmd.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCmdIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && filteredCmd[cmdIndex]) {
      e.preventDefault();
      go(filteredCmd[cmdIndex].href);
    }
  }

  return (
    <div className="min-h-screen ocean-backdrop">
      {/* Desktop icon rail */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-[92px] flex-col items-center py-5">
        <Link href="/" aria-label="Haoceanlab 首页" className="mb-5 shrink-0 text-ink">
          <HaoceanMark className="h-11 w-11" />
        </Link>
        <nav className="flex min-h-0 flex-1 flex-col items-center gap-1.5">
          {NAV_ITEMS.map((item) => (
            <RailLink key={item.href} item={item} active={isActive(pathname, item.href)} />
          ))}
          <div className="my-2 h-px w-6 bg-veil/10" />
          <RailLink item={SETTINGS_ITEM} active={isActive(pathname, SETTINGS_ITEM.href)} />
        </nav>
        <div className="flex shrink-0 flex-col items-center gap-3 pt-3">
          <ThemeToggle />
          <Link
            href="/me"
            aria-label="数字我"
            title="数字我"
            className="block h-12 w-12 overflow-hidden rounded-full bg-lilac shadow-[0_10px_24px_-12px_rgba(80,60,180,0.7)] ring-4 ring-well/60 transition hover:scale-105"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/me/hao-wave.png" alt="" className="h-[230%] w-full max-w-none object-cover object-top" />
          </Link>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-well/40 backdrop-blur-md flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="glass m-3 w-72 max-w-[84vw] p-4 space-y-1 self-start"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3">
              <Link href="/" className="flex items-center gap-2.5 text-ink">
                <HaoceanMark className="h-9 w-9" />
                <span className="font-display text-xl">Haoceanlab</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1 text-ink-3 hover:text-ink"
                aria-label="关闭导航菜单"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {ALL_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={clsx(
                    "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13px] transition",
                    active ? "bg-ink text-paper" : "text-ink-2 hover:bg-veil/[0.05]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate font-medium">{item.label}</span>
                  <span className="font-mono text-[10px] opacity-60">{item.code}</span>
                </Link>
              );
            })}
          </aside>
        </div>
      )}

      <div className="lg:pl-[92px] min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 px-4 sm:px-6 lg:px-8 pt-4">
          <div className="glass mx-auto max-w-[1360px] !rounded-full h-14 pl-3 pr-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-2 hover:bg-veil/[0.06]"
                aria-label="打开导航菜单"
              >
                <Menu className="h-4 w-4" />
              </button>
              <Link href="/" className="hidden sm:flex items-center gap-2 pl-2 pr-3 text-ink">
                <span className="font-display text-[19px] font-normal tracking-tight">
                  Haocean<span className="font-medium">lab</span>
                </span>
              </Link>
              <span className="hidden md:block h-5 w-px bg-veil/10" />
              <div className="hidden md:flex items-center gap-2 px-2 text-xs min-w-0">
                <span className="font-mono text-[10.5px] text-ink-4">{currentNav.code}</span>
                <span className="font-medium text-ink-2 truncate">{currentNav.label}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setCmdIndex(0);
              }}
              className="flex items-center gap-2.5 rounded-full border border-veil/[0.07] bg-well/55 hover:bg-well/85 px-4 h-10 text-xs text-ink-3 transition w-40 sm:w-72 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1 text-left truncate">搜索 / 跳转模块</span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-full bg-veil/[0.06] px-2 py-0.5 text-[10px] font-mono text-ink-3">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {syncMsg && (
                <span className="hidden xl:inline rounded-full bg-lemon px-3 py-1 text-[11px] font-medium text-lemon-ink">
                  {syncMsg}
                </span>
              )}
              <button
                type="button"
                onClick={handleGitHubSync}
                disabled={syncing}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-xs font-medium text-paper hover:opacity-90 transition disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={clsx("h-3.5 w-3.5", syncing && "animate-spin")} />
                <span className="hidden sm:inline">{syncing ? "同步中" : "同步 GitHub"}</span>
              </button>
              <ThemeToggle className="lg:hidden" />
              <Link
                href="/settings"
                aria-label="集成与配置"
                className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-full border border-veil/[0.08] bg-well/55 text-ink-2 hover:text-ink hover:bg-well/85 transition"
              >
                <Settings2 className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-7 max-w-[1424px] w-full mx-auto animate-rise">
          {children}
          <footer className="mt-12 mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-4">
            <span>Haoceanlab · private workbench · local-first</span>
            <a
              href="https://github.com/Haohaha-11/paseo-plus-plus"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-ink-2 transition"
            >
              <Github className="h-3 w-3" />
              paseo-plus-plus
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </footer>
        </main>
      </div>

      {/* Command palette */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 bg-well/40 backdrop-blur-md flex items-start justify-center pt-[14vh] px-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="glass w-full max-w-lg overflow-hidden !bg-surface/85 animate-rise"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-veil/[0.07]">
              <Search className="h-4 w-4 text-ink-3" />
              <input
                type="text"
                autoFocus
                value={cmdQuery}
                onChange={(e) => {
                  setCmdQuery(e.target.value);
                  setCmdIndex(0);
                }}
                onKeyDown={handleCmdKeyDown}
                placeholder="输入模块名或编号（01 主页、02 日记、04 蒸馏…）"
                className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-4 focus:outline-none"
              />
              <kbd className="rounded-full bg-veil/[0.06] px-2 py-0.5 text-[10px] font-mono text-ink-3">
                ESC
              </kbd>
            </div>
            <div className="p-2 max-h-80 overflow-y-auto space-y-0.5">
              {filteredCmd.map((item, idx) => {
                const Icon = item.icon;
                const selected = idx === cmdIndex;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onMouseEnter={() => setCmdIndex(idx)}
                    onClick={() => go(item.href)}
                    className={clsx(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition cursor-pointer",
                      selected ? "bg-ink text-paper" : "text-ink-2"
                    )}
                  >
                    <span
                      className={clsx(
                        "flex h-8 w-8 items-center justify-center rounded-full",
                        selected ? "bg-lemon text-lemon-ink" : "bg-veil/[0.06]"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-medium truncate">{item.label}</div>
                      <div className={clsx("text-[11px] truncate", selected ? "opacity-60" : "text-ink-3")}>
                        {item.sub}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] opacity-60">{item.code}</span>
                  </button>
                );
              })}
              {filteredCmd.length === 0 && (
                <div className="py-10 text-center text-xs text-ink-3">没有匹配的模块</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
