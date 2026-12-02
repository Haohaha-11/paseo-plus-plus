"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import { HaoceanMark, ThemeToggle } from "@/components/AppShell";

export default function LoginPage() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(json.error || "口令不正确");
    }
  }

  return (
    <div className="ocean-backdrop relative min-h-screen overflow-hidden flex items-center justify-center p-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/bg/hero-light.jpg" alt="" className="absolute inset-0 h-full w-full object-cover dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/bg/hero-dark.jpg" alt="" className="absolute inset-0 hidden h-full w-full object-cover dark:block" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/35" />

      <div className="glass relative w-full max-w-[400px] !rounded-[32px] p-8 space-y-7 animate-rise">
        <div className="flex items-center justify-between">
          <HaoceanMark className="h-11 w-11 text-ink" />
          <span className="rounded-full bg-veil/[0.06] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">
            Private
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display text-[42px] leading-none text-ink">
            Haocean<span className="font-medium">lab</span>
          </h1>
          <p className="text-xs text-ink-3">个人研究与运营工作台</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <label className="flex items-center gap-2.5 rounded-full border border-veil/[0.08] bg-well/70 px-4 h-12 focus-within:ring-4 focus-within:ring-accent/10 transition">
            <Lock className="h-4 w-4 text-ink-3" />
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="访问口令"
              aria-label="访问口令"
              autoFocus
              className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-4 focus:outline-none"
            />
          </label>
          {error && <p className="px-2 text-xs text-rose-600 dark:text-rose-300">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex h-12 items-center justify-center gap-2 rounded-full bg-lemon text-lemon-ink font-semibold text-[13px] hover:brightness-95 disabled:opacity-60 transition cursor-pointer"
          >
            {loading ? "验证中..." : "解锁工作台"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="flex items-center justify-between text-[10.5px] text-ink-4">
          <span>Local-first · HttpOnly session</span>
          <ThemeToggle className="!h-8 !w-8" />
        </div>
      </div>
    </div>
  );
}
