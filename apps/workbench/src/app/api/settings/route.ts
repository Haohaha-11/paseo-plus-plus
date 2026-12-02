import { NextResponse } from "next/server";
import { readCollection, writeCollection } from "@/lib/store";
import type { FinanceStore, IntegrationConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** The editable workbench settings, flattened for clients other than the web settings page. */
interface WorkbenchSettings {
  tagline: string;
  heroLyric: string;
  diaryUrl: string;
  wikiUrl: string;
  projectsUrl: string;
  homepageUrl: string;
  homepageRepoUrl: string;
  syncMode: IntegrationConfig["feishu"]["syncMode"];
  monthlyBudget: number;
}

async function current(): Promise<WorkbenchSettings> {
  const [w, f] = await Promise.all([
    readCollection<IntegrationConfig>("workspace"),
    readCollection<FinanceStore>("finance"),
  ]);
  return {
    tagline: w.owner.tagline,
    heroLyric: w.owner.heroLyric ?? "",
    diaryUrl: w.feishu.diaryUrl,
    wikiUrl: w.feishu.wikiUrl,
    projectsUrl: w.feishu.projectsUrl ?? "",
    homepageUrl: w.homepage.liveUrl,
    homepageRepoUrl: w.homepage.repoUrl,
    syncMode: w.feishu.syncMode,
    monthlyBudget: f.monthlyBudget,
  };
}

export async function GET() {
  return NextResponse.json(await current());
}

let queue: Promise<unknown> = Promise.resolve();

export async function PATCH(request: Request) {
  const patch = (await request.json().catch(() => ({}))) as Partial<Record<keyof WorkbenchSettings, unknown>>;
  const text = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
  const url = (v: unknown) => {
    const t = text(v, 500);
    if (t === undefined) return undefined;
    if (t && !isHttpUrl(t)) throw new Error(`不是有效的链接：${t}`);
    return t;
  };

  const run = queue.then(async () => {
    const w = await readCollection<IntegrationConfig>("workspace");
    const next: IntegrationConfig = {
      ...w,
      owner: {
        ...w.owner,
        tagline: text(patch.tagline) ?? w.owner.tagline,
        heroLyric: text(patch.heroLyric, 120) ?? w.owner.heroLyric,
      },
      feishu: {
        ...w.feishu,
        diaryUrl: url(patch.diaryUrl) ?? w.feishu.diaryUrl,
        wikiUrl: url(patch.wikiUrl) ?? w.feishu.wikiUrl,
        projectsUrl: url(patch.projectsUrl) ?? w.feishu.projectsUrl ?? "",
        syncMode:
          patch.syncMode === "manual-link" || patch.syncMode === "lark-cli" || patch.syncMode === "openapi"
            ? patch.syncMode
            : w.feishu.syncMode,
      },
      homepage: {
        ...w.homepage,
        liveUrl: url(patch.homepageUrl) ?? w.homepage.liveUrl,
        repoUrl: url(patch.homepageRepoUrl) ?? w.homepage.repoUrl,
      },
    };
    await writeCollection("workspace", next);
    if (typeof patch.monthlyBudget === "number" && Number.isFinite(patch.monthlyBudget) && patch.monthlyBudget >= 0) {
      const f = await readCollection<FinanceStore>("finance");
      await writeCollection("finance", { ...f, monthlyBudget: Math.round(patch.monthlyBudget * 100) / 100 });
    }
    return current();
  });
  queue = run.catch(() => undefined);
  try {
    return NextResponse.json({ ok: true, settings: await run });
  } catch (err) {
    return NextResponse.json({ ok: false, message: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
