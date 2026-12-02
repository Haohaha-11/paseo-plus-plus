import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import { larkJson } from "./larkCli";
import { readCollection } from "./store";
import type { IntegrationConfig } from "./types";

/**
 * Hao's knowledge base is a Feishu wiki (《我的知识库》). This reads its node tree and pages
 * through lark-cli (read-only) and caches them, including the pictures, on this Mac.
 */
const DATA_DIR = process.env.HAOCEANLAB_DATA_DIR || path.join(process.cwd(), "data");
const MEDIA_DIR = path.join(DATA_DIR, "kb-media");
const TREE_TTL = 10 * 60_000;
const DOC_TTL = 10 * 60_000;

export interface KbNode {
  token: string;
  title: string;
  depth: number;
  parent: string;
  hasChild: boolean;
  objType: string;
  url: string;
}

interface RawNode {
  node_token: string;
  title?: string;
  has_child?: boolean;
  obj_type?: string;
  parent_node_token?: string;
  space_id?: string;
}

function host(wikiUrl: string) {
  return wikiUrl.match(/^https?:\/\/[^/]+/)?.[0] ?? "https://feishu.cn";
}

async function rootOf(): Promise<{ token: string; wikiUrl: string }> {
  const workspace = await readCollection<IntegrationConfig>("workspace");
  const wikiUrl = workspace.feishu.wikiUrl;
  const token = wikiUrl.match(/\/wiki\/([A-Za-z0-9]+)/)?.[1];
  if (!token) throw new Error("设置里还没填《我的知识库》的飞书链接");
  return { token, wikiUrl };
}

let treeCache: { at: number; value: { title: string; url: string; nodes: KbNode[] } } | null = null;

export async function kbTree(refresh = false) {
  if (!refresh && treeCache && Date.now() - treeCache.at < TREE_TTL) return treeCache.value;
  const { token, wikiUrl } = await rootOf();
  const base = host(wikiUrl);
  const root = await larkJson<{ ok?: boolean; data?: RawNode; error?: { message?: string } }>(["wiki", "+node-get", "--as", "user", "--node-token", token]);
  if (!root.ok || !root.data) throw new Error(root.error?.message || "读不到知识库首页");
  const space = root.data.space_id ?? "";
  const nodes: KbNode[] = [
    { token, title: root.data.title || "知识库", depth: 0, parent: "", hasChild: Boolean(root.data.has_child), objType: root.data.obj_type ?? "docx", url: `${base}/wiki/${token}` },
  ];
  async function walk(parent: string, depth: number) {
    const res = await larkJson<{ ok?: boolean; data?: { nodes?: RawNode[] } }>([
      "wiki", "+node-list", "--as", "user", "--space-id", space, "--parent-node-token", parent, "--page-all",
    ]);
    for (const n of res.data?.nodes ?? []) {
      nodes.push({
        token: n.node_token,
        title: n.title || "（无标题）",
        depth,
        parent,
        hasChild: Boolean(n.has_child),
        objType: n.obj_type ?? "",
        url: `${base}/wiki/${n.node_token}`,
      });
      if (n.has_child && depth < 5) await walk(n.node_token, depth + 1);
    }
  }
  if (root.data.has_child) await walk(token, 1);
  const value = { title: nodes[0].title, url: nodes[0].url, nodes };
  treeCache = { at: Date.now(), value };
  return value;
}

/* ---------------- pictures: signed links so only pages we rendered can load them ---------------- */

let secret: string | null = null;
async function signingKey() {
  if (secret) return secret;
  const file = path.join(DATA_DIR, ".kb-media-key");
  try {
    secret = (await fs.readFile(file, "utf-8")).trim();
  } catch {
    secret = crypto.randomBytes(32).toString("hex");
    await fs.writeFile(file, secret, { mode: 0o600 });
  }
  return secret;
}

export async function signMedia(token: string) {
  return crypto.createHmac("sha256", await signingKey()).update(token).digest("hex").slice(0, 32);
}

export async function mediaFile(token: string, sig: string): Promise<{ file: string; type: string } | null> {
  if (!/^[A-Za-z0-9]{10,64}$/.test(token)) return null;
  const want = await signMedia(token);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  const existing = (await fs.readdir(MEDIA_DIR)).find((f) => f.startsWith(`${token}.`));
  let file = existing ? path.join(MEDIA_DIR, existing) : "";
  if (!file) {
    const res = await larkJson<{ ok?: boolean; data?: { saved_path?: string } }>(
      ["docs", "+media-download", "--as", "user", "--token", token, "--output", path.join(MEDIA_DIR, token), "--overwrite"],
      60_000
    );
    if (!res.ok || !res.data?.saved_path) return null;
    file = res.data.saved_path;
  }
  const ext = path.extname(file).slice(1).toLowerCase();
  const type = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" }[ext] ?? "application/octet-stream";
  return { file, type };
}

/* ---------------- pages ---------------- */

const docCache = new Map<string, { at: number; value: { title: string; html: string; url: string } }>();

export async function kbDoc(token: string, refresh = false) {
  const hit = docCache.get(token);
  if (!refresh && hit && Date.now() - hit.at < DOC_TTL) return hit.value;
  const tree = await kbTree();
  const node = tree.nodes.find((n) => n.token === token);
  if (!node) throw new Error("知识库里没有这一页");
  if (node.objType && node.objType !== "docx" && node.objType !== "doc") {
    const value = { title: node.title, html: `<p>这一页是飞书${node.objType === "sheet" ? "表格" : node.objType === "bitable" ? "多维表格" : "文件"}，在飞书里打开查看。</p>`, url: node.url };
    docCache.set(token, { at: Date.now(), value });
    return value;
  }
  const res = await larkJson<{ ok?: boolean; data?: { document?: { content?: string } }; error?: { message?: string } }>(
    ["docs", "+fetch", "--as", "user", "--doc", node.url, "--doc-format", "markdown"],
    60_000
  );
  if (!res.ok) throw new Error(res.error?.message || "读不到这一页");
  let md = res.data?.document?.content ?? "";
  // The page title is shown separately.
  md = md.replace(/^#\s+.*\n+/, "");
  // Feishu pictures need a login; point them at this server's signed media route instead.
  const tokens = [...new Set([...md.matchAll(/\]\(https:\/\/[^)\s]*feishu\.cn\/file\/([A-Za-z0-9]+)\)/g)].map((m) => m[1]))];
  for (const t of tokens) {
    const s = await signMedia(t);
    md = md.replaceAll(new RegExp(`\\(https://[^)\\s]*feishu\\.cn/file/${t}\\)`, "g"), `(/api/knowledge/media/${t}?s=${s})`);
  }
  const html = await marked.parse(md, { gfm: true });
  const value = { title: node.title, html, url: node.url };
  docCache.set(token, { at: Date.now(), value });
  return value;
}
