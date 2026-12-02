import { NextResponse } from "next/server";
import { readAllWorkbenchData, readCollection } from "@/lib/store";
import { localYmd } from "@/lib/dates";
import { maybeSyncSocial } from "@/lib/socialSync";
import { monthlyTotals, monthlySubscriptionCost, netWorth, round2 } from "@/lib/finance";
import type { FeishuDiaryStore } from "@/lib/types";

export const dynamic = "force-dynamic";

/** A compact read model of the whole workbench, for clients that are not this web app. */
export async function GET() {
  // Public follower counts (GitHub, Bilibili) refresh in the background, at most every 6 hours.
  void maybeSyncSocial().catch(() => undefined);
  const [{ workspace, diary, knowledge, distill, projects, social, me, finance }, feishuDiary] =
    await Promise.all([readAllWorkbenchData(), readCollection<FeishuDiaryStore>("feishuDiary")]);
  const today = localYmd();
  const planDay = feishuDiary.days.find((d) => d.date === today) ?? feishuDiary.days[0] ?? null;
  const month = monthlyTotals(finance.transactions, today, 1)[0];

  return NextResponse.json({
    today,
    owner: { name: workspace.owner.name, heroLyric: workspace.owner.heroLyric ?? "" },
    plan: planDay
      ? { date: planDay.date, isToday: planDay.date === today, tasks: planDay.tasks, notes: planDay.notes.slice(0, 6) }
      : null,
    diary: { url: workspace.feishu.diaryUrl, syncedAt: feishuDiary.syncedAt, error: feishuDiary.error, days: feishuDiary.days.length },
    finance: {
      netWorth: netWorth(finance.accounts),
      monthIncome: month.income,
      monthExpense: month.expense,
      budget: finance.monthlyBudget,
      budgetLeft: round2(finance.monthlyBudget - month.expense),
      subscriptionsMonthly: monthlySubscriptionCost(finance),
      accounts: finance.accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, balance: a.balance })),
      expenseCategories: finance.expenseCategories,
      incomeCategories: finance.incomeCategories,
      recent: [...finance.transactions]
        .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
        .slice(0, 6)
        .map((t) => ({ id: t.id, date: t.date, type: t.type, category: t.category, amount: t.amount, note: t.note })),
    },
    me: {
      nameZh: me.identity.nameZh,
      nameEn: me.identity.nameEn,
      headline: me.identity.headline,
      thesis: me.identity.thesis,
      facts: me.facts.map((f) => ({ label: f.label, value: f.value })),
      memories: me.memories.length,
    },
    counts: {
      diary: diary.length,
      feishuDays: feishuDiary.days.length,
      knowledge: knowledge.length,
      distill: distill.items.length,
      activeProjects: projects.filter((p) => p.status === "进行中").length,
      followers: social.platforms.reduce((s, p) => s + p.followers, 0),
    },
    projects: projects
      .filter((p) => p.pinned)
      .map((p) => ({ name: p.name, status: p.status, next: p.nextMilestone, url: p.repoUrl })),
    home: {
      tagline: workspace.owner.tagline,
      homepageUrl: workspace.homepage.liveUrl,
      homepageChecklist: {
        done: workspace.homepage.checklist.filter((c) => c.done).length,
        total: workspace.homepage.checklist.length,
      },
      checklist: workspace.tomorrowChecklist.map((c) => ({ id: c.id, title: c.title, done: c.done })),
      quickLinks: workspace.quickLinks
        .filter((l) => l.url)
        .map((l) => ({ label: l.label, url: l.url })),
      integration: [
        { label: "GitHub", done: projects.length > 0 },
        { label: "个人主页", done: Boolean(workspace.homepage.liveUrl) },
        { label: "飞书日记", done: Boolean(workspace.feishu.diaryUrl) },
        { label: "飞书知识库", done: Boolean(workspace.feishu.wikiUrl) },
        { label: "社媒", done: social.platforms.filter((p) => p.connected).length > 1 },
      ],
      distillTracks: {
        people: (distill.people ?? []).map((p) => ({ ...p, notes: p.notes.slice(0, 20) })),
        learning: distill.learning ?? [],
      },
      distill: {
        stages: (["discover", "filter", "verify", "transform"] as const).map(
          (stage) => distill.items.filter((i) => i.stage === stage).length
        ),
        quota: distill.weeklyQuota,
      },
      social: {
        platforms: social.platforms.map((p) => ({
          id: p.id,
          name: p.name,
          handle: p.handle,
          profileUrl: p.profileUrl,
          role: p.role,
          followers: p.followers,
          delta7d: p.delta7d,
          connected: p.connected,
          history: p.history.slice(-30),
        })),
        posts: social.posts.length,
        works: social.posts.map((w) => ({
          id: w.id,
          title: w.title,
          platforms: w.platforms?.length ? w.platforms : w.platformId ? [w.platformId] : [],
          stage: w.stage,
          scheduledDate: w.scheduledDate,
          url: w.url,
          notes: w.notes,
          publishedAt: w.publishedAt ?? "",
        })),
      },
      markedDates: [
        ...new Set([
          ...feishuDiary.days.map((d) => d.date),
          ...diary.map((d) => d.date),
          ...distill.items.map((i) => i.createdAt),
        ]),
      ],
      latestJournal: diary[0] ? { date: diary[0].date, title: diary[0].title, next: diary[0].nextAction } : null,
      repos: projects.map((p) => ({
        name: p.name,
        url: p.repoUrl,
        category: p.category,
        language: p.language,
        updatedAt: p.updatedAt,
        status: p.status,
        pinned: p.pinned,
        visibility: p.visibility,
        next: p.nextMilestone,
        description: p.description,
      })),
    },
  });
}
