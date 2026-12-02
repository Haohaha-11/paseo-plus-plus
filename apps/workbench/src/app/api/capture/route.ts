import { NextResponse } from "next/server";
import { readCollection, writeCollection } from "@/lib/store";
import { localYmd } from "@/lib/dates";
import type { DiaryEntry, DistillStore } from "@/lib/types";

export const dynamic = "force-dynamic";

let queue: Promise<unknown> = Promise.resolve();

/** Quick capture from outside the web app: { mode: "diary" | "distill", text }. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { mode?: string; text?: string };
  const mode = body.mode === "distill" ? "distill" : "diary";
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
  if (!text) return NextResponse.json({ ok: false, message: "没有内容" }, { status: 400 });

  const run = queue.then(async () => {
    const today = localYmd();
    if (mode === "distill") {
      const store = await readCollection<DistillStore>("distill");
      await writeCollection("distill", {
        ...store,
        items: [
          {
            id: `dist-${Date.now()}`,
            title: text.slice(0, 120),
            sourceChannel: "X",
            sourceUrl: (text.match(/https?:\/\/\S+/) ?? [""])[0],
            stage: "discover",
            signalScore: 7,
            insight: text.length > 120 ? text : "从 Paseo 快速捕捉，待进入蒸馏模块筛选核查。",
            targetOutput: "知识库",
            createdAt: today,
          },
          ...store.items,
        ],
      } satisfies DistillStore);
      return "已放进「蒸馏 · 发现」";
    }
    const diary = await readCollection<DiaryEntry[]>("diary");
    const entry: DiaryEntry = {
      id: `diary-${Date.now()}`,
      date: today,
      title: text.slice(0, 36),
      mood: "focus",
      tags: ["闪记"],
      summary: text,
      nextAction: "",
      syncedToFeishu: false,
    };
    await writeCollection("diary", [entry, ...diary].sort((a, b) => b.date.localeCompare(a.date)));
    return "已记进工作台日记";
  });
  queue = run.catch(() => undefined);
  try {
    return NextResponse.json({ ok: true, message: await run });
  } catch (err) {
    return NextResponse.json({ ok: false, message: String(err) }, { status: 500 });
  }
}
