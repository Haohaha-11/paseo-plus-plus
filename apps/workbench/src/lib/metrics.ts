import type { DistillItem, SocialPlatform } from "./types";

type HistoryPoint = SocialPlatform["history"][number];

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Replaces the snapshot for `date` if there is one, otherwise adds it; sorted by date. */
export function upsertSnapshot(
  history: HistoryPoint[],
  date: string,
  count: number
): HistoryPoint[] {
  return [...history.filter((p) => p.date !== date), { date, count }].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

/**
 * Change against the last snapshot taken at least 7 days before `today`.
 * With less than a week of data, falls back to the earliest snapshot.
 */
export function computeDelta7d(
  history: HistoryPoint[],
  today: string,
  followers: number
): number {
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const cutoff = shiftDate(today, -7);
  const baseline = sorted.filter((p) => p.date <= cutoff).at(-1) ?? sorted[0];
  return baseline ? followers - baseline.count : 0;
}

/**
 * Applies a manual follower update. The seeded "0 followers" point of a platform that
 * has never been connected is a placeholder, so first binding starts a fresh baseline
 * instead of reporting the whole audience as this week's growth.
 */
export function recordFollowers(
  platform: SocialPlatform,
  patch: Pick<SocialPlatform, "handle" | "profileUrl" | "followers" | "connected">,
  today: string
): SocialPlatform {
  if (!patch.connected) {
    // Pausing a platform keeps its last known numbers and history.
    return {
      ...platform,
      handle: patch.handle,
      profileUrl: patch.profileUrl,
      connected: false,
    };
  }
  const isPlaceholder =
    !platform.connected && platform.history.every((p) => p.count === 0);
  const base = isPlaceholder ? [] : platform.history;
  const history = upsertSnapshot(base, today, patch.followers);
  return {
    ...platform,
    ...patch,
    history,
    delta7d: computeDelta7d(history, today, patch.followers),
  };
}

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return shiftDate(date, -((day + 6) % 7));
}

/**
 * Weekly quota progress. A card's stage is the furthest step it has reached, so a card
 * in 转化 still counts as a candidate and as verified. Transformed cards split by
 * target: 知识库 / 日记 are notes, 项目实验 / 社媒选题 are actions.
 */
export function distillProgress(items: DistillItem[]) {
  const transformed = items.filter((i) => i.stage === "transform");
  const isNote = (i: DistillItem) =>
    i.targetOutput === "知识库" || i.targetOutput === "我的日记";
  return {
    candidates: items.length,
    verified: items.filter((i) => i.stage === "verify" || i.stage === "transform").length,
    notes: transformed.filter(isNote).length,
    actions: transformed.filter((i) => !isNote(i)).length,
  };
}
