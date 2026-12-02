import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { localYmd } from "./dates";

const run = promisify(execFile);

/** The personal homepage clone (Jekyll; pushing master publishes it through GitHub Actions). */
export const SITE_DIR = process.env.HOMEPAGE_REPO || path.join(os.homedir(), "homepage");
export const SITE_URL = (process.env.HOMEPAGE_URL || "").replace(/\/+$/, "");
const SITE_REPO = process.env.HOMEPAGE_GITHUB_REPO || "";
const POSTS = path.join(SITE_DIR, "_posts");
/** Drafts never go into the public repo; they live in this private workbench (git-ignored). */
const DRAFTS_FILE = path.join(process.env.HAOCEANLAB_DATA_DIR || path.join(process.cwd(), "data"), "blog-drafts.json");

const ENV = {
  ...process.env,
  PATH: [path.join(os.homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH ?? ""].join(":"),
  GIT_TERMINAL_PROMPT: "0",
};

export interface BlogMeta {
  title: string;
  date: string; // YYYY-MM-DD
  summary: string;
  tags: string[];
  slug: string;
}

export interface BlogDraft extends BlogMeta {
  id: string;
  body: string;
  /** _posts file this draft edits, "" for a new post. */
  sourceFile: string;
  updatedAt: string;
}

export interface BlogPost extends BlogMeta {
  id: string;
  file: string;
  url: string;
  words: number;
}

/* ---------------- front matter ---------------- */

function unquote(v: string): string {
  const t = v.trim();
  if (t.startsWith('"') && t.endsWith('"')) {
    try {
      return JSON.parse(t) as string;
    } catch {
      return t.slice(1, -1);
    }
  }
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  return t;
}

/** Reads the handful of keys the blog uses and keeps every other front-matter line as-is. */
export function parsePost(text: string): { meta: Omit<BlogMeta, "slug">; extra: string[]; body: string } {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const meta = { title: "", date: "", summary: "", tags: [] as string[] };
  if (!m) return { meta, extra: [], body: text };
  const lines = m[1].split(/\r?\n/);
  const extra: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const kv = lines[i].match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) {
      extra.push(lines[i]);
      continue;
    }
    const [, key, value] = kv;
    if (key === "tags") {
      if (value.trim().startsWith("[")) {
        meta.tags = value.trim().replace(/^\[|\]$/g, "").split(",").map(unquote).filter(Boolean);
      } else if (value.trim()) {
        meta.tags = value.trim().split(/\s+/).map(unquote);
      } else {
        while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) meta.tags.push(unquote(lines[++i].replace(/^\s*-\s+/, "")));
      }
    } else if (key === "title" || key === "summary") {
      meta[key] = unquote(value);
    } else if (key === "date") {
      meta.date = unquote(value).slice(0, 10);
    } else {
      extra.push(lines[i]);
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) extra.push(lines[++i]);
    }
  }
  return { meta, extra, body: m[2].replace(/^\n+/, "") };
}

function frontMatter(meta: BlogMeta, extra: string[], time: string): string {
  const out = ["---", `title: ${JSON.stringify(meta.title)}`, `date: ${meta.date} ${time} +0800`];
  if (meta.summary) out.push(`summary: ${JSON.stringify(meta.summary)}`);
  if (meta.tags.length) out.push("tags:", ...meta.tags.map((t) => `  - ${JSON.stringify(t)}`));
  out.push(...extra.filter((l) => l.trim()), "---", "");
  return out.join("\n");
}

/** Same rule as scripts/new_post.py: lower case, word characters (any script) and dashes. */
export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\s-]/gu, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function postUrl(date: string, slug: string) {
  const [y, mo, d] = date.split("-");
  return `${SITE_URL}/blog/${y}/${mo}/${d}/${encodeURIComponent(slug)}/`;
}

/* ---------------- posts & drafts ---------------- */

export async function listPosts(): Promise<BlogPost[]> {
  const files = (await fs.readdir(POSTS).catch(() => [] as string[])).filter((f) => /^\d{4}-\d{2}-\d{2}-.+\.(md|markdown)$/.test(f));
  const posts = await Promise.all(
    files.map(async (file) => {
      const { meta, body } = parsePost(await fs.readFile(path.join(POSTS, file), "utf-8"));
      const date = meta.date || file.slice(0, 10);
      const slug = file.slice(11).replace(/\.(md|markdown)$/, "");
      return {
        id: `post:${file}`,
        file,
        title: meta.title || slug,
        date,
        summary: meta.summary,
        tags: meta.tags,
        slug,
        url: postUrl(file.slice(0, 10), slug),
        words: body.replace(/\s+/g, "").length,
      };
    })
  );
  return posts.sort((a, b) => b.date.localeCompare(a.date) || b.file.localeCompare(a.file));
}

export async function readDrafts(): Promise<BlogDraft[]> {
  try {
    return JSON.parse(await fs.readFile(DRAFTS_FILE, "utf-8")) as BlogDraft[];
  } catch {
    return [];
  }
}

async function writeDrafts(drafts: BlogDraft[]) {
  const tmp = `${DRAFTS_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(drafts, null, 2), "utf-8");
  await fs.rename(tmp, DRAFTS_FILE);
}

/** A draft, a published post opened for editing (its draft if one exists), or a blank page. */
export async function getItem(id: string): Promise<BlogDraft> {
  const drafts = await readDrafts();
  const draft = drafts.find((d) => d.id === id);
  if (draft) return draft;
  if (id.startsWith("post:")) {
    const file = path.basename(id.slice(5));
    const editing = drafts.find((d) => d.sourceFile === file);
    if (editing) return editing;
    const { meta, body } = parsePost(await fs.readFile(path.join(POSTS, file), "utf-8"));
    return {
      id: "",
      title: meta.title,
      date: meta.date || file.slice(0, 10),
      summary: meta.summary,
      tags: meta.tags,
      slug: file.slice(11).replace(/\.(md|markdown)$/, ""),
      body,
      sourceFile: file,
      updatedAt: "",
    };
  }
  return { id: "", title: "", date: localYmd(), summary: "", tags: [], slug: "", body: "", sourceFile: "", updatedAt: "" };
}

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn);
  queue = next.catch(() => undefined);
  return next;
}

export function saveDraft(input: Partial<BlogDraft>): Promise<BlogDraft> {
  return serial(async () => {
    const drafts = await readDrafts();
    const existing = drafts.find((d) => d.id === input.id) ?? (input.sourceFile ? drafts.find((d) => d.sourceFile === input.sourceFile) : undefined);
    const draft: BlogDraft = {
      id: existing?.id || `draft-${Date.now()}`,
      title: (input.title ?? existing?.title ?? "").slice(0, 200),
      date: /^\d{4}-\d{2}-\d{2}$/.test(input.date ?? "") ? input.date! : existing?.date || localYmd(),
      summary: (input.summary ?? existing?.summary ?? "").slice(0, 400),
      tags: (input.tags ?? existing?.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 12),
      slug: slugify(input.slug ?? existing?.slug ?? ""),
      body: input.body ?? existing?.body ?? "",
      sourceFile: input.sourceFile ?? existing?.sourceFile ?? "",
      updatedAt: new Date().toISOString(),
    };
    await writeDrafts([draft, ...drafts.filter((d) => d.id !== draft.id)]);
    return draft;
  });
}

export function deleteDraft(id: string): Promise<void> {
  return serial(async () => writeDrafts((await readDrafts()).filter((d) => d.id !== id)));
}

/* ---------------- publishing ---------------- */

async function git(...args: string[]) {
  const { stdout } = await run("git", args, { cwd: SITE_DIR, env: ENV, timeout: 90_000, maxBuffer: 8 * 1024 * 1024 });
  return stdout.trim();
}

function nowTime(date: string) {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  return date === localYmd() ? fmt.format(new Date()) : "09:00:00";
}

/** Writes the draft into _posts, commits only that file, and pushes master (GitHub Actions deploys it). */
export function publish(id: string): Promise<{ url: string; commit: string; file: string }> {
  return serial(async () => {
    const drafts = await readDrafts();
    const d = drafts.find((x) => x.id === id);
    if (!d) throw new Error("找不到这篇草稿，先保存一次");
    if (!d.title.trim()) throw new Error("还没写标题");
    if (!d.body.trim()) throw new Error("正文是空的");
    const slug = slugify(d.slug || d.title) || `post-${Date.now()}`;

    await git("pull", "--rebase", "--autostash", "-q", "origin", "master");

    let extra: string[] = [];
    let time = nowTime(d.date);
    if (d.sourceFile) {
      try {
        const old = await fs.readFile(path.join(POSTS, d.sourceFile), "utf-8");
        extra = parsePost(old).extra;
        time = old.match(/^date:\s*\S+\s+(\d{2}:\d{2}:\d{2})/m)?.[1] ?? time;
      } catch {
        /* the old file is gone; publish as new */
      }
    }
    const file = `${d.date}-${slug}.md`;
    await fs.writeFile(path.join(POSTS, file), frontMatter({ ...d, slug }, extra, time) + d.body.replace(/\s+$/, "") + "\n", "utf-8");
    const paths = [`_posts/${file}`];
    if (d.sourceFile && d.sourceFile !== file) {
      await fs.rm(path.join(POSTS, d.sourceFile), { force: true });
      paths.push(`_posts/${d.sourceFile}`);
    }
    await git("add", "-A", "--", ...paths);
    const changed = await git("diff", "--cached", "--name-only", "--", ...paths);
    if (changed) {
      await git("commit", "-q", "-m", `${d.sourceFile ? "blog: update" : "blog:"} ${d.title}`, "--", ...paths);
      await git("push", "-q", "origin", "HEAD:master");
    }
    const commit = await git("rev-parse", "--short", "HEAD");
    await writeDrafts(drafts.filter((x) => x.id !== id));
    deployCache = null;
    return { url: postUrl(d.date, slug), commit, file };
  });
}

/* ---------------- deploy status ---------------- */

export interface DeployStatus {
  status: string;
  conclusion: string;
  title: string;
  url: string;
  at: string;
}

let deployCache: { at: number; value: DeployStatus | null } | null = null;

export async function deployStatus(): Promise<DeployStatus | null> {
  if (deployCache && Date.now() - deployCache.at < 15_000) return deployCache.value;
  if (!SITE_REPO) return null;
  try {
    const { stdout } = await run(
      "gh",
      ["run", "list", "--repo", SITE_REPO, "--limit", "1", "--json", "status,conclusion,displayTitle,url,createdAt"],
      { env: ENV, timeout: 20_000 }
    );
    const r = (JSON.parse(stdout) as Array<{ status: string; conclusion: string; displayTitle: string; url: string; createdAt: string }>)[0];
    const value = r ? { status: r.status, conclusion: r.conclusion, title: r.displayTitle, url: r.url, at: r.createdAt } : null;
    deployCache = { at: Date.now(), value };
    return value;
  } catch {
    return null;
  }
}
