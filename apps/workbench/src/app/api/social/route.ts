import { NextResponse } from "next/server";
import { localYmd } from "@/lib/dates";
import { readCollection, writeCollection } from "@/lib/store";
import { maybeSyncSocial } from "@/lib/socialSync";
import type { SocialStore } from "@/lib/types";

export const dynamic = "force-dynamic";

let queue: Promise<unknown> = Promise.resolve();

/** PATCH { id, handle?, profileUrl?, followers? } — account details and a manual follower count. */
export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const run = queue.then(async () => {
    const store = await readCollection<SocialStore>("social");
    const p = store.platforms.find((x) => x.id === body.id);
    if (!p) throw new Error("没有这个平台");
    // Placeholder zeros recorded before an account was linked are not real history.
    const wasConnected = p.connected;
    if (typeof body.handle === "string") p.handle = body.handle.trim().slice(0, 80);
    if (typeof body.profileUrl === "string") p.profileUrl = body.profileUrl.trim().slice(0, 300);
    const today = localYmd();
    if (typeof body.followers === "number" && Number.isFinite(body.followers) && body.followers >= 0) {
      if (!p.connected) p.history = [];
      p.followers = Math.round(body.followers);
      p.history = [...p.history.filter((h) => h.date !== today), { date: today, count: p.followers }].slice(-120);
      const weekAgo = localYmd(new Date(Date.now() - 7 * 864e5));
      const base = [...p.history].reverse().find((h) => h.date <= weekAgo) ?? p.history[0];
      p.delta7d = p.followers - (base?.count ?? p.followers);
    }
    p.connected = Boolean(p.profileUrl || (p.handle && !p.handle.startsWith("待填写")));
    if (!wasConnected && p.connected && typeof body.followers !== "number") {
      p.history = [];
      p.delta7d = 0;
    }
    await writeCollection("social", { ...store, lastUpdated: today });
    return `${p.name} 已保存`;
  });
  queue = run.catch(() => undefined);
  try {
    const message = await run;
    // A new handle may make a platform auto-syncable; fetch its count right away.
    await maybeSyncSocial(true).catch(() => undefined);
    return NextResponse.json({ ok: true, message });
  } catch (err) {
    return NextResponse.json({ ok: false, message: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
