/**
 * Zhihu public collection (收藏夹) -> reading-log entries, with no account and no cookie.
 *
 * Checked on 2026-11-30 from the Windows PC (mainland network, direct, anonymous):
 *   GET https://api.zhihu.com/collections/{id}/contents?offset=&limit=  -> 200, items newest-collected first
 *   GET https://www.zhihu.com/api/v4/collections/{id}                    -> 200, title / is_public / item_count
 *   GET https://www.zhihu.com/api/v4/collections/{id}/items             -> 401 (the endpoint RSSHub uses; needs a cookie)
 *
 * Written with erasable TypeScript only, so Node 22.18+/24 runs it directly and it can be
 * dropped into paseo-plugin/server/input/ with the import paths adjusted.
 */
import crypto from "node:crypto";

/** AbortSignal.timeout without relying on newer lib typings. */
function timeoutSignal(ms: number): AbortSignal {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  (t as { unref?: () => void }).unref?.();
  return c.signal;
}


export type ReadingStatus = "待读" | "已读" | "已整理";

/** Same shape as ReadingEntry in paseo-plugin/server/input/reading.ts; `source` gains "zhihu" / "browser". */
export interface ImportedEntry {
  id: string;
  platform: "zhihu";
  url: string;
  title: string;
  author: string;
  summary: string;
  image: string;
  takeaway: string;
  status: ReadingStatus;
  tags: string[];
  date: string;
  createdAt: string;
  source: "zhihu" | "browser";
}

/** One collection to follow and the status its new items get. */
export interface CollectionSource {
  /** Collection URL (https://www.zhihu.com/collection/123) or bare id. */
  collection: string;
  status: "待读" | "已读";
  tags?: string[];
}

export interface CollectionState {
  title: string;
  /** collect_time (unix seconds) of the newest item already handled. */
  lastCollectTime: number;
  /** "type:id" of items already handled, so an entry deleted in the workbench is not re-added. */
  seen: string[];
  lastRunAt: string;
  lastError: string;
}

export type ZhihuErrorKind = "not_found" | "private_or_login" | "blocked" | "http" | "network";

export class ZhihuError extends Error {
  kind: ZhihuErrorKind;
  status: number;
  constructor(message: string, kind: ZhihuErrorKind, status = 0) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const SEEN_CAP = 3000;

/* ------------------------------------------------------------------ */
/* Small helpers (copies of store.ts ones so this file stands alone)   */
/* ------------------------------------------------------------------ */

export function cnDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function hashId(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join("\n")).digest("hex").slice(0, 16);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function stripHtml(html: string): string {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, ""));
}

/** Drops Zhihu's inline placeholders and squeezes whitespace. */
function tidy(s: unknown): string {
  return String(s ?? "")
    .replace(/\[(图片|视频|公式)\]/g, " ")
    .replace(/[ \t　]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

function firstLine(s: string, max: number): string {
  const line = s.split("\n").find((l) => l.trim()) ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/* ------------------------------------------------------------------ */
/* URLs                                                                 */
/* ------------------------------------------------------------------ */

export function parseCollectionId(input: string): string {
  const s = input.trim();
  if (/^\d{3,}$/.test(s)) return s;
  const m = s.match(/zhihu\.com\/collection\/(\d+)/i);
  if (m) return m[1];
  throw new Error("认不出收藏夹：贴 https://www.zhihu.com/collection/数字 这样的链接，或者只贴数字 id");
}

/** One stable URL per piece of content: no query, no trailing slash, https, www for the main site. */
export function canonicalZhihuUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return raw.trim();
  }
  const host = u.hostname.toLowerCase();
  if (!/(^|\.)zhihu\.com$/.test(host)) return raw.trim();
  const p = u.pathname.replace(/\/+$/, "");
  let m: RegExpMatchArray | null;
  if ((m = p.match(/^\/question\/(\d+)\/answer\/(\d+)/))) return `https://www.zhihu.com/question/${m[1]}/answer/${m[2]}`;
  if (host === "zhuanlan.zhihu.com" && (m = p.match(/^\/p\/(\d+)/))) return `https://zhuanlan.zhihu.com/p/${m[1]}`;
  if ((m = p.match(/^\/(answer|pin|zvideo|question)\/(\d+)/))) return `https://www.zhihu.com/${m[1]}/${m[2]}`;
  return `https://${host === "zhihu.com" ? "www.zhihu.com" : host}${p}`;
}

/** Dedupe key: "answer:123", "article:456", … The same answer reached by two URL forms gets one key. */
export function zhihuKey(url: string): string {
  const c = canonicalZhihuUrl(url);
  let m: RegExpMatchArray | null;
  if ((m = c.match(/\/answer\/(\d+)$/))) return `answer:${m[1]}`;
  if ((m = c.match(/^https:\/\/zhuanlan\.zhihu\.com\/p\/(\d+)$/))) return `article:${m[1]}`;
  if ((m = c.match(/^https:\/\/www\.zhihu\.com\/(pin|zvideo|question)\/(\d+)$/))) return `${m[1]}:${m[2]}`;
  return c;
}

/* ------------------------------------------------------------------ */
/* Mapping one collection item                                          */
/* ------------------------------------------------------------------ */

/** Turns one item of /collections/{id}/contents into a reading-log entry. Returns null for deleted or unknown items. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapCollectionItem(item: any, source: CollectionSource): ImportedEntry | null {
  const type = String(item?.type ?? "");
  const id = String(item?.id ?? "");
  if (!type || !id || item.is_deleted) return null;

  let url = "";
  let title = "";
  let summary = "";
  let image = "";
  switch (type) {
    case "answer":
      url = item.url || `https://www.zhihu.com/question/${item.question?.id}/answer/${id}`;
      title = item.question?.title ?? "";
      summary = item.excerpt ?? "";
      image = item.thumbnail ?? "";
      break;
    case "article":
      url = `https://zhuanlan.zhihu.com/p/${id}`;
      title = item.title ?? "";
      summary = item.excerpt ?? "";
      image = item.image_url ?? "";
      break;
    case "pin": {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const blocks: any[] = Array.isArray(item.content) ? item.content : [];
      const text = tidy(blocks.filter((b) => b?.type === "text").map((b) => stripHtml(String(b.content ?? b.own_text ?? ""))).join("\n")).replace(
        /\s*(收起|展开阅读全文)$/,
        ""
      );
      url = `https://www.zhihu.com/pin/${id}`;
      title = firstLine(text, 60) || item.excerpt_title || "想法";
      summary = text;
      image = blocks.find((b) => b?.type === "image")?.url ?? "";
      break;
    }
    case "zvideo":
      url = item.url || `https://www.zhihu.com/zvideo/${id}`;
      title = item.title ?? "";
      summary = item.description || item.excerpt || "";
      image = item.image_url ?? "";
      break;
    default:
      url = item.url ?? "";
      title = item.title || item.question?.title || item.excerpt_title || "";
      summary = item.excerpt ?? "";
  }
  url = canonicalZhihuUrl(String(url));
  if (!/^https:\/\//.test(url)) return null;

  const collected = Number(item.collect_time) > 0 ? new Date(Number(item.collect_time) * 1000) : new Date();
  return {
    id: hashId("zhihu", zhihuKey(url)),
    platform: "zhihu",
    url,
    title: tidy(title).slice(0, 200),
    author: String(item.author?.name ?? "").slice(0, 60),
    summary: tidy(summary).slice(0, 400),
    image: String(image || ""),
    takeaway: "",
    status: source.status,
    tags: (source.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 8),
    date: cnDate(collected),
    createdAt: collected.toISOString(),
    source: "zhihu",
  };
}

/* ------------------------------------------------------------------ */
/* Network                                                              */
/* ------------------------------------------------------------------ */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function classify(status: number, body: any): ZhihuError {
  const err = body?.error ?? {};
  const detail = `HTTP ${status}${err.code ? ` code ${err.code}` : ""}${err.message ? ` ${err.message}` : ""}`;
  if (status === 404) return new ZhihuError(`收藏夹不存在或已删除（${detail}）`, "not_found", status);
  if (status === 401 || err.need_login) return new ZhihuError(`收藏夹不是公开的，或知乎不再允许匿名读取（${detail}）`, "private_or_login", status);
  if (status === 403 || status === 429 || err.code === 10003 || err.code === 40352) return new ZhihuError(`被知乎拦了，下一轮再试（${detail}）`, "blocked", status);
  return new ZhihuError(`知乎返回异常（${detail}）`, "http", status);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getJson(url: string, referer: string, fetchImpl: FetchLike): Promise<any> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      headers: { "User-Agent": UA, Accept: "application/json", Referer: referer },
      signal: timeoutSignal(15_000),
    });
  } catch (err) {
    throw new ZhihuError(`网络错误：${(err as Error).message}`, "network");
  }
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* non-JSON bodies are classified by status below */
  }
  if (!res.ok || body?.error) throw classify(res.status, body);
  return body;
}

export async function fetchCollectionMeta(id: string, fetchImpl: FetchLike = fetch) {
  const body = await getJson(`https://www.zhihu.com/api/v4/collections/${id}`, `https://www.zhihu.com/collection/${id}`, fetchImpl);
  const c = body?.collection ?? {};
  return { title: String(c.title ?? ""), isPublic: c.is_public !== false, itemCount: Number(c.item_count ?? 0) };
}

export async function fetchContentsPage(id: string, offset: number, limit: number, fetchImpl: FetchLike = fetch) {
  const body = await getJson(
    `https://api.zhihu.com/collections/${id}/contents?offset=${offset}&limit=${limit}`,
    `https://www.zhihu.com/collection/${id}`,
    fetchImpl
  );
  if (!Array.isArray(body?.data)) throw new ZhihuError("知乎返回的格式变了（没有 data 数组）", "http", 200);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { items: body.data as any[], totals: Number(body.paging?.totals ?? 0), isEnd: Boolean(body.paging?.is_end) };
}

/* ------------------------------------------------------------------ */
/* Polling                                                              */
/* ------------------------------------------------------------------ */

export interface PollOptions {
  /** First run only: import what was collected in the last N days, so an old collection does not flood the log. */
  firstRunDays?: number;
  pageSize?: number;
  /** Hard cap on requests per run. */
  maxPages?: number;
  /** Gap between requests. */
  pauseMs?: number;
  now?: Date;
  fetchImpl?: FetchLike;
}

/**
 * Reads the newest items of one public collection and returns the ones not handled before.
 * A normal run is one request (20 items); it pages further only when more than a page arrived since last time.
 */
export async function pollCollection(source: CollectionSource, prev: CollectionState | undefined, opts: PollOptions = {}) {
  const id = parseCollectionId(source.collection);
  const pageSize = opts.pageSize ?? 20;
  const maxPages = opts.maxPages ?? 5;
  const pauseMs = opts.pauseMs ?? 1500;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const nowSec = Math.floor((opts.now ?? new Date()).getTime() / 1000);
  const seen = new Set(prev?.seen ?? []);
  const cutoff = prev ? prev.lastCollectTime : nowSec - (opts.firstRunDays ?? 14) * 86400;

  let requests = 0;
  let title = prev?.title ?? "";
  if (!prev) {
    // First run: check it exists and is public, and learn its name.
    const meta = await fetchCollectionMeta(id, fetchImpl);
    requests++;
    if (!meta.isPublic) throw new ZhihuError("这个收藏夹是私密的：在知乎里把它改成公开", "private_or_login");
    title = meta.title;
  }

  const fresh: ImportedEntry[] = [];
  let newest = prev?.lastCollectTime ?? 0;
  for (let page = 0; page < maxPages; page++) {
    if (requests > 0) await sleep(pauseMs);
    const { items, isEnd } = await fetchContentsPage(id, page * pageSize, pageSize, fetchImpl);
    requests++;
    let reachedOld = false;
    for (const item of items) {
      const t = Number(item?.collect_time) || 0;
      newest = Math.max(newest, t);
      if (t && t < cutoff) {
        reachedOld = true;
        continue;
      }
      const key = `${item?.type}:${item?.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = mapCollectionItem(item, source);
      if (entry) fresh.push(entry);
    }
    if (reachedOld || isEnd || items.length < pageSize) break;
  }

  const state: CollectionState = {
    title,
    lastCollectTime: newest,
    seen: [...seen].slice(-SEEN_CAP),
    lastRunAt: new Date().toISOString(),
    lastError: "",
  };
  return { entries: fresh.reverse(), state, requests };
}

/* ------------------------------------------------------------------ */
/* Merging into the reading log                                         */
/* ------------------------------------------------------------------ */

interface LogEntry {
  url: string;
  status: ReadingStatus;
  createdAt: string;
}

/**
 * Adds imported entries to the log without duplicates (matched by content, so a link pasted by hand counts).
 * An entry already in the log is never overwritten; the only change allowed is 待读 -> 已读.
 * Keeps the log newest-first by createdAt, which is how the reading screen lists it.
 */
export function mergeIntoReading<T extends LogEntry>(existing: T[], incoming: ImportedEntry[], cap = 3000) {
  const next: Array<T | ImportedEntry> = [...existing];
  const index = new Map<string, number>();
  next.forEach((e, i) => index.set(zhihuKey(e.url), i));
  let added = 0;
  let upgraded = 0;
  for (const entry of incoming) {
    const key = zhihuKey(entry.url);
    const at = index.get(key);
    if (at !== undefined) {
      const old = next[at];
      if (old.status === "待读" && entry.status === "已读") {
        next[at] = { ...old, status: "已读" };
        upgraded++;
      }
      continue;
    }
    index.set(key, next.length);
    next.push(entry);
    added++;
  }
  next.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  return { next: next.slice(0, cap), added, upgraded };
}
