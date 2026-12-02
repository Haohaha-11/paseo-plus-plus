import { NextResponse } from "next/server";
import { parseFeishuDiary } from "@/lib/feishuDiary";
import { larkJson } from "@/lib/larkCli";
import { readCollection, writeCollection } from "@/lib/store";
import type { FeishuDiaryStore, IntegrationConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

let inFlight: Promise<FeishuDiaryStore> | null = null;

async function syncDiary(): Promise<FeishuDiaryStore> {
  const [workspace, previous] = await Promise.all([
    readCollection<IntegrationConfig>("workspace"),
    readCollection<FeishuDiaryStore>("feishuDiary"),
  ]);
  const url = workspace.feishu.diaryUrl;
  if (!url) {
    const next = { ...previous, error: "还没有在设置里填写飞书日记链接" };
    await writeCollection("feishuDiary", next);
    return next;
  }

  try {
    const parsed = await larkJson<{
      ok?: boolean;
      data?: { document?: { content?: string; title?: string } };
      error?: { message?: string; hint?: string };
    }>(["docs", "+fetch", "--doc", url, "--doc-format", "markdown", "--as", "user"]);
    const content = parsed.data?.document?.content;
    if (!parsed.ok || typeof content !== "string") {
      throw new Error(parsed.error?.message || "飞书返回的内容为空");
    }
    const title = content.match(/^#\s+(.+)$/m)?.[1]?.trim() || workspace.feishu.diaryTitle;
    const next: FeishuDiaryStore = {
      docUrl: url,
      docTitle: title,
      syncedAt: new Date().toISOString(),
      error: "",
      days: parseFeishuDiary(content),
    };
    await writeCollection("feishuDiary", next);
    return next;
  } catch (err) {
    // Keep the last good copy; only record why this attempt failed. larkJson already explains auth errors.
    const message = err instanceof Error ? err.message : String(err);
    const next = { ...previous, error: message.slice(0, 300) };
    await writeCollection("feishuDiary", next);
    return next;
  }
}

export async function GET() {
  return NextResponse.json(await readCollection<FeishuDiaryStore>("feishuDiary"));
}

export async function POST() {
  inFlight ??= syncDiary().finally(() => {
    inFlight = null;
  });
  const result = await inFlight;
  return NextResponse.json(result, { status: result.error ? 502 : 200 });
}
