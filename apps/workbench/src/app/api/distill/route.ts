import { NextResponse } from "next/server";
import { localYmd } from "@/lib/dates";
import { readCollection, writeCollection } from "@/lib/store";
import type { DistillLearning, DistillPerson, DistillStore } from "@/lib/types";

export const dynamic = "force-dynamic";

let queue: Promise<unknown> = Promise.resolve();

const str = (v: unknown, max = 400) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const STAGES = ["学", "懂", "用"] as const;

type Body = Record<string, unknown> & { action?: string };

async function apply(body: Body): Promise<string> {
  const store = await readCollection<DistillStore>("distill");
  const people = store.people ?? [];
  const learning = store.learning ?? [];
  const today = localYmd();
  const id = str(body.id, 80);
  let message = "";

  switch (body.action) {
    case "add-person": {
      const name = str(body.name, 60);
      if (!name) throw new Error("要写名字");
      const person: DistillPerson = {
        id: `person-${Date.now()}`,
        name,
        role: str(body.role, 120),
        focus: str(body.focus),
        url: str(body.url),
        notes: [],
        createdAt: today,
      };
      people.unshift(person);
      message = `加进「蒸馏 · 人」：${name}`;
      break;
    }
    case "update-person": {
      const p = people.find((x) => x.id === id);
      if (!p) throw new Error("找不到这个人");
      for (const key of ["name", "role", "focus", "url"] as const) if (typeof body[key] === "string") p[key] = str(body[key]);
      message = "已保存";
      break;
    }
    case "note": {
      const p = people.find((x) => x.id === id);
      const text = str(body.text, 1000);
      if (!p || !text) throw new Error("找不到这个人或内容为空");
      p.notes.unshift({ date: today, text });
      message = `记下了从 ${p.name} 身上学到的一条`;
      break;
    }
    case "add-learning": {
      const topic = str(body.topic, 120);
      if (!topic) throw new Error("要写主题");
      const item: DistillLearning = {
        id: `learn-${Date.now()}`,
        topic,
        from: str(body.from, 120),
        takeaway: str(body.takeaway, 1000),
        stage: "学",
        url: str(body.url),
        createdAt: today,
        updatedAt: today,
      };
      learning.unshift(item);
      message = `加进「蒸馏 · 学」：${topic}`;
      break;
    }
    case "update-learning": {
      const l = learning.find((x) => x.id === id);
      if (!l) throw new Error("找不到这个主题");
      for (const key of ["topic", "from", "takeaway", "url"] as const) if (typeof body[key] === "string") l[key] = str(body[key], 1000);
      if (STAGES.includes(body.stage as (typeof STAGES)[number])) l.stage = body.stage as DistillLearning["stage"];
      l.updatedAt = today;
      message = "已保存";
      break;
    }
    case "remove": {
      const before = people.length + learning.length;
      const nextPeople = people.filter((x) => x.id !== id);
      const nextLearning = learning.filter((x) => x.id !== id);
      if (nextPeople.length + nextLearning.length === before) throw new Error("找不到要删的条目");
      await writeCollection("distill", { ...store, people: nextPeople, learning: nextLearning });
      return "已删除";
    }
    default:
      throw new Error("未知操作");
  }
  await writeCollection("distill", { ...store, people, learning });
  return message;
}

export async function GET() {
  const store = await readCollection<DistillStore>("distill");
  return NextResponse.json({ people: store.people ?? [], learning: store.learning ?? [] });
}

/** POST { action: add-person | update-person | note | add-learning | update-learning | remove, … } */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Body;
  const run = queue.then(() => apply(body));
  queue = run.catch(() => undefined);
  try {
    return NextResponse.json({ ok: true, message: await run });
  } catch (err) {
    return NextResponse.json({ ok: false, message: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
