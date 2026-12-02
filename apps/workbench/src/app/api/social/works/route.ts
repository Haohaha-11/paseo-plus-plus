import { NextResponse } from "next/server";
import { localYmd } from "@/lib/dates";
import { readCollection, writeCollection } from "@/lib/store";
import type { ContentPost, SocialStore } from "@/lib/types";

export const dynamic = "force-dynamic";

const STAGES: ContentPost["stage"][] = ["灵感池", "撰写中", "待发布", "已发布"];
let queue: Promise<unknown> = Promise.resolve();
const str = (v: unknown, max = 400) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

/** POST { action: add | update | remove, id?, title, platforms[], stage, scheduledDate, url, notes } — 作品管理. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const run = queue.then(async () => {
    const store = await readCollection<SocialStore>("social");
    const names = new Map(store.platforms.map((p) => [p.id, p.name]));
    const posts = [...store.posts];
    const platforms = Array.isArray(body.platforms) ? (body.platforms as unknown[]).filter((x): x is string => typeof x === "string" && names.has(x)) : undefined;
    const date = str(body.scheduledDate, 10);
    const stage = STAGES.includes(body.stage as ContentPost["stage"]) ? (body.stage as ContentPost["stage"]) : undefined;
    const apply = (p: ContentPost) => {
      const title = str(body.title, 200);
      if (title !== undefined) p.title = title;
      if (platforms) {
        p.platforms = platforms;
        p.platformId = platforms[0] ?? "";
        p.platformName = names.get(p.platformId) ?? "";
      }
      if (stage) {
        if (stage === "已发布" && p.stage !== "已发布") p.publishedAt = localYmd();
        p.stage = stage;
      }
      if (date !== undefined && (date === "" || /^\d{4}-\d{2}-\d{2}$/.test(date))) p.scheduledDate = date;
      const url = str(body.url);
      if (url !== undefined) p.url = url;
      const notes = str(body.notes, 2000);
      if (notes !== undefined) p.notes = notes;
    };
    let message = "";
    if (body.action === "add") {
      if (!str(body.title)) throw new Error("要写作品标题");
      const post: ContentPost = { id: `post-${Date.now()}`, title: "", platformId: "", platformName: "", platforms: [], stage: "灵感池", scheduledDate: "", url: "", notes: "" };
      apply(post);
      posts.unshift(post);
      message = `加进作品：${post.title}`;
    } else if (body.action === "update") {
      const p = posts.find((x) => x.id === body.id);
      if (!p) throw new Error("找不到这个作品");
      apply(p);
      message = "已保存";
    } else if (body.action === "remove") {
      const i = posts.findIndex((x) => x.id === body.id);
      if (i < 0) throw new Error("找不到这个作品");
      posts.splice(i, 1);
      message = "已删除";
    } else throw new Error("未知操作");
    await writeCollection("social", { ...store, posts });
    return message;
  });
  queue = run.catch(() => undefined);
  try {
    return NextResponse.json({ ok: true, message: await run });
  } catch (err) {
    return NextResponse.json({ ok: false, message: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
