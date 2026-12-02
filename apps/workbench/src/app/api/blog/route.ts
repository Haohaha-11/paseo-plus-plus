import { NextResponse } from "next/server";
import { marked } from "marked";
import { deleteDraft, deployStatus, getItem, listPosts, publish, readDrafts, saveDraft, SITE_URL, slugify } from "@/lib/blog";

export const dynamic = "force-dynamic";

/** GET /api/blog — published posts, private drafts, and the latest site deploy. */
export async function GET() {
  const [posts, drafts, deploy] = await Promise.all([listPosts(), readDrafts(), deployStatus()]);
  return NextResponse.json({
    siteUrl: SITE_URL,
    posts,
    drafts: drafts.map(({ body, ...d }) => ({ ...d, words: body.replace(/\s+/g, "").length })),
    deploy,
  });
}

/** POST /api/blog { action: get | save | delete | preview | publish, … } */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : undefined);
  try {
    switch (body.action) {
      case "get":
        return NextResponse.json({ ok: true, item: await getItem(str("id") ?? "") });
      case "save": {
        const tags = Array.isArray(body.tags) ? (body.tags as unknown[]).filter((t): t is string => typeof t === "string") : undefined;
        const draft = await saveDraft({
          id: str("id"),
          title: str("title"),
          date: str("date"),
          summary: str("summary"),
          slug: str("slug"),
          body: str("body"),
          sourceFile: str("sourceFile"),
          tags,
        });
        return NextResponse.json({ ok: true, item: draft, message: "已保存" });
      }
      case "delete":
        await deleteDraft(str("id") ?? "");
        return NextResponse.json({ ok: true, message: "草稿已删除" });
      case "preview":
        return NextResponse.json({ ok: true, html: await marked.parse(str("body") ?? "", { gfm: true }), slug: slugify(str("title") ?? "") });
      case "publish": {
        const res = await publish(str("id") ?? "");
        return NextResponse.json({ ok: true, ...res, message: "已推送，GitHub 正在部署，1–2 分钟后上线" });
      }
      default:
        return NextResponse.json({ ok: false, message: "未知操作" }, { status: 400 });
    }
  } catch (err) {
    const raw = err as { stderr?: string; message?: string };
    const message = (raw.stderr || raw.message || String(err)).trim().slice(0, 300);
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
