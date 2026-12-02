import fs from "node:fs/promises";
import path from "node:path";
import { larkJson } from "./larkCli";
import { readCollection } from "./store";
import type { IntegrationConfig } from "./types";

/**
 * 《我的Projects》 is a Feishu page of dated sections ("### 11.25理一下"), each a checklist of
 * projects whose ⭐ count is the priority; plain bullets under a project are its notes.
 * The workbench mirrors it read-only; changes are made in Feishu.
 */
export interface FeishuProject {
  name: string;
  done: boolean;
  stars: number;
  notes: string[];
}
export interface ProjectSection {
  title: string;
  items: FeishuProject[];
  notes: string[];
}
export interface FeishuProjectsStore {
  url: string;
  title: string;
  syncedAt: string;
  error: string;
  sections: ProjectSection[];
}

const FILE = path.join(process.env.HAOCEANLAB_DATA_DIR || path.join(process.cwd(), "data"), "feishu-projects.json");
const TTL = 10 * 60_000;

export function parseProjects(md: string): ProjectSection[] {
  const sections: ProjectSection[] = [];
  let cur: ProjectSection | null = null;
  let last: FeishuProject | null = null;
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const head = line.match(/^#{2,4}\s+(.+)$/);
    if (head) {
      cur = { title: head[1].trim(), items: [], notes: [] };
      sections.push(cur);
      last = null;
      continue;
    }
    if (/^#\s/.test(line) || /^-{3,}$/.test(line.trim()) || !line.trim()) continue;
    cur ??= (sections.push({ title: "", items: [], notes: [] }), sections[sections.length - 1]);
    const task = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/);
    if (task) {
      const text = task[2].trim();
      const stars = (text.match(/⭐|★/g) ?? []).length;
      last = { name: text.replace(/[⭐★]+/g, "").replace(/\s+$/, "").trim(), done: task[1].toLowerCase() === "x", stars, notes: [] };
      cur.items.push(last);
      continue;
    }
    const bullet = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/)?.[1] ?? line.trim();
    if (last) last.notes.push(bullet);
    else cur.notes.push(bullet);
  }
  return sections.filter((s) => s.items.length || s.notes.length);
}

async function readStore(): Promise<FeishuProjectsStore | null> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf-8")) as FeishuProjectsStore;
  } catch {
    return null;
  }
}

let inFlight: Promise<FeishuProjectsStore> | null = null;

/** The mirrored page; re-reads Feishu when the copy is older than 10 minutes or on request. */
export async function feishuProjects(refresh = false): Promise<FeishuProjectsStore> {
  const cached = await readStore();
  if (!refresh && cached && !cached.error && Date.now() - Date.parse(cached.syncedAt) < TTL) return cached;
  inFlight ??= (async () => {
    const workspace = await readCollection<IntegrationConfig>("workspace");
    const url = workspace.feishu.projectsUrl ?? "";
    if (!url) return { url: "", title: "", syncedAt: "", error: "设置里还没填《我的Projects》的飞书链接", sections: [] };
    try {
      const res = await larkJson<{ ok?: boolean; data?: { document?: { content?: string } }; error?: { message?: string } }>(
        ["docs", "+fetch", "--as", "user", "--doc", url, "--doc-format", "markdown"],
        60_000
      );
      const content = res.data?.document?.content;
      if (!res.ok || typeof content !== "string") throw new Error(res.error?.message || "飞书返回的内容为空");
      const next: FeishuProjectsStore = {
        url,
        title: content.match(/^#\s+(.+)$/m)?.[1]?.trim() || "我的Projects",
        syncedAt: new Date().toISOString(),
        error: "",
        sections: parseProjects(content),
      };
      await fs.writeFile(FILE, JSON.stringify(next, null, 2), "utf-8");
      return next;
    } catch (err) {
      // Keep the last good copy and say why this attempt failed.
      const message = err instanceof Error ? err.message : String(err);
      return { ...(cached ?? { url, title: "我的Projects", syncedAt: "", sections: [] }), error: message.slice(0, 300) };
    }
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
