import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  CollectionName,
  DiaryEntry,
  DistillStore,
  FinanceStore,
  IntegrationConfig,
  KnowledgeItem,
  MeStore,
  ProjectItem,
  SocialStore,
} from "./types";
import { defaultFinanceStore } from "./finance";
import { emptyFeishuDiaryStore } from "./feishuDiary";

// HAOCEANLAB_DATA_DIR lets a throwaway instance run against a copy of the data.
const DATA_DIR = process.env.HAOCEANLAB_DATA_DIR || path.join(process.cwd(), "data");

const COLLECTION_FILES: Record<CollectionName, string> = {
  workspace: "workspace.json",
  diary: "diary.json",
  knowledge: "knowledge.json",
  distill: "distill.json",
  projects: "projects.json",
  social: "social.json",
  me: "me.json",
  finance: "finance.json",
  feishuDiary: "feishu-diary.json",
};

const ARRAY_COLLECTIONS = new Set<CollectionName>([
  "diary",
  "knowledge",
  "projects",
]);

export function isValidCollection(name: string): name is CollectionName {
  return name in COLLECTION_FILES;
}

function assertCollectionShape(name: CollectionName, data: unknown): void {
  if (ARRAY_COLLECTIONS.has(name)) {
    if (!Array.isArray(data)) {
      throw new Error(`Collection "${name}" must be a JSON array`);
    }
    return;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error(`Collection "${name}" must be a JSON object`);
  }
}

/** Collections that are git-ignored, so a fresh clone starts from these instead of a file. */
const DEFAULTS: Partial<Record<CollectionName, () => unknown>> = {
  finance: defaultFinanceStore,
  feishuDiary: emptyFeishuDiaryStore,
};

export async function readCollection<T>(name: CollectionName): Promise<T> {
  const filePath = path.join(DATA_DIR, COLLECTION_FILES[name]);
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch (err) {
    const fallback = DEFAULTS[name];
    if (fallback && (err as NodeJS.ErrnoException).code === "ENOENT") return fallback() as T;
    throw err;
  }
}

export async function writeCollection<T>(
  name: CollectionName,
  data: T
): Promise<T> {
  assertCollectionShape(name, data);
  const filePath = path.join(DATA_DIR, COLLECTION_FILES[name]);
  await fs.mkdir(DATA_DIR, { recursive: true });
  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  // Atomic write via temp file + rename so crashes never leave half-written JSON.
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  await fs.writeFile(tmpPath, serialized, "utf-8");
  try {
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
  return data;
}

export async function readAllWorkbenchData() {
  const [workspace, diary, knowledge, distill, projects, social, me, finance] =
    await Promise.all([
      readCollection<IntegrationConfig>("workspace"),
      readCollection<DiaryEntry[]>("diary"),
      readCollection<KnowledgeItem[]>("knowledge"),
      readCollection<DistillStore>("distill"),
      readCollection<ProjectItem[]>("projects"),
      readCollection<SocialStore>("social"),
      readCollection<MeStore>("me"),
      readCollection<FinanceStore>("finance"),
    ]);

  return { workspace, diary, knowledge, distill, projects, social, me, finance };
}
