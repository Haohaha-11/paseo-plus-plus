import { localYmd } from "./dates";
import { fetchXFollowers, fetchZhihuFollowers } from "./followerSources";
import { readCollection, writeCollection } from "./store";
import type { SocialPlatform, SocialStore } from "./types";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const EVERY_MS = 6 * 3600e3;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Platforms whose follower counts can be read without logging in. 小红书 and 公众号 are entered by hand. */
async function fetchFollowers(p: SocialPlatform): Promise<number | null> {
  if (p.id === "github") {
    const login = (p.handle.replace(/^@/, "") || p.profileUrl.match(/github\.com\/([^/?#]+)/)?.[1] || "").trim();
    if (!login || login.startsWith("待填写")) return null;
    return (await getJson<{ followers: number }>(`https://api.github.com/users/${encodeURIComponent(login)}`)).followers;
  }
  if (p.id === "bilibili") {
    const uid = p.profileUrl.match(/space\.bilibili\.com\/(\d+)/)?.[1] ?? p.handle.match(/^\s*(?:UID[:：]?\s*)?(\d{1,12})\s*$/i)?.[1];
    if (!uid) return null;
    const body = await getJson<{ code: number; message?: string; data?: { follower: number } }>(`https://api.bilibili.com/x/relation/stat?vmid=${uid}`);
    if (body.code !== 0 || !body.data) throw new Error(body.message || `code ${body.code}`);
    return body.data.follower;
  }
  // X: the logged-out x.com profile page; 知乎: the public 想法 endpoints (needs at least one public 想法).
  // Both anonymous; see research/followers/REPORT.md.
  if (p.id === "x") return fetchXFollowers(p);
  if (p.id === "zhihu") return fetchZhihuFollowers(p);
  return null;
}

function record(p: SocialPlatform, count: number, today: string) {
  // Placeholder zeros from before the account was linked are not real history.
  if (!p.connected) p.history = [];
  p.followers = count;
  p.history = [...p.history.filter((h) => h.date !== today), { date: today, count }].slice(-120);
  const weekAgo = localYmd(new Date(Date.now() - 7 * 864e5));
  const base = [...p.history].reverse().find((h) => h.date <= weekAgo) ?? p.history[0];
  p.delta7d = count - (base?.count ?? count);
  p.connected = true;
}

let inFlight: Promise<void> | null = null;

/** Refreshes public follower counts at most every six hours; safe to call on every page load. */
export function maybeSyncSocial(force = false): Promise<void> {
  inFlight ??= (async () => {
    const store = await readCollection<SocialStore & { autoSyncedAt?: string }>("social");
    if (!force && store.autoSyncedAt && Date.now() - Date.parse(store.autoSyncedAt) < EVERY_MS) return;
    const today = localYmd();
    const results = await Promise.all(
      store.platforms.map(async (p) => {
        try {
          return { id: p.id, count: await fetchFollowers(p) };
        } catch {
          return { id: p.id, count: null };
        }
      })
    );
    // Re-read so a manual edit made meanwhile is kept.
    const latest = await readCollection<SocialStore & { autoSyncedAt?: string }>("social");
    for (const r of results) {
      const p = latest.platforms.find((x) => x.id === r.id);
      if (p && r.count !== null) record(p, r.count, today);
    }
    await writeCollection("social", { ...latest, autoSyncedAt: new Date().toISOString() });
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
