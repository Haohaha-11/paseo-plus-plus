/**
 * Proof of concept: turn 公众号 article lists (from 微信读书 Web, or from a wewe-rss /
 * we-mp-rss style RSS/Atom/JSON feed) into 待读 entries for the workbench reading log.
 *
 * Pure functions only, no network and no credentials. Shapes follow the documented
 * response formats (see ../REPORT.md, section "接口与数据形状").
 * Runs on Node >= 22.18 / 24 with built-in type stripping (no build step).
 */
import crypto from "node:crypto";

/** AbortSignal.timeout without relying on newer lib typings. */
function timeoutSignal(ms: number): AbortSignal {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  (t as { unref?: () => void }).unref?.();
  return c.signal;
}


/* ---------- workbench types (mirrors paseo-plugin/server/input/reading.ts) ---------- */

export type ReadingStatus = "待读" | "已读" | "已整理";

export interface ReadingEntry {
  id: string;
  platform: "wechat" | "xhs" | "zhihu" | "other";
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
  /** "weread" is new: entries pulled automatically from 微信读书. */
  source: "manual" | "feishu" | "weread";
}

/** One article as seen by any upstream (微信读书 list, cover, RSS item). */
export interface InboxItem {
  url: string;
  title: string;
  author: string;
  summary: string;
  image: string;
  /** ISO time the article was published, "" when unknown. */
  publishedAt: string;
  /** Upstream id, e.g. 微信读书 reviewId "MP_WXS_3xxxx_<token>". */
  upstreamId: string;
}

/* ---------- URLs and dedupe keys ---------- */

const TZ = "Asia/Shanghai";

export function cnDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function hashId(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join("\n")).digest("hex").slice(0, 16);
}

/**
 * 微信读书 writes the "_" of a 公众号 short-link token as "~". The link only opens after
 * mapping it back (reported by we-mp-rss, checked live by poc.ts --live).
 */
export function mpUrlFromToken(token: string): string {
  const t = String(token ?? "").trim().replace(/~/g, "_");
  return t ? `https://mp.weixin.qq.com/s/${encodeURIComponent(t)}` : "";
}

/** reviewId looks like MP_WXS_<digits>_<token>; the last segment is the short-link token. */
export function mpUrlFromReviewId(reviewId: string, bookId = ""): string {
  let id = String(reviewId ?? "").trim();
  if (!id) return "";
  if (bookId && id.startsWith(`${bookId}_`)) id = id.slice(bookId.length + 1);
  else if (/^MP_WXS_\d+_/.test(id)) id = id.replace(/^MP_WXS_\d+_/, "");
  // Split on the real "_" first, then restore "~" -> "_" inside the token.
  return mpUrlFromToken(id);
}

/**
 * Stable key for one 公众号 article, used for dedupe. Two URL shapes exist:
 *   short: https://mp.weixin.qq.com/s/<token>
 *   long:  https://mp.weixin.qq.com/s?__biz=..&mid=..&idx=..&sn=..&chksm=..&scene=..
 * The long form is reduced to biz/mid/idx (sn and tracking params dropped). The two
 * shapes of the same article only collapse after fetching the page (see canonicalFromHtml).
 */
export function mpKey(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim().replace(/^http:/, "https:").replace(/&amp;/g, "&"));
  } catch {
    return "";
  }
  if (!/(^|\.)mp\.weixin\.qq\.com$/i.test(u.hostname)) return "";
  const short = u.pathname.match(/^\/s\/([A-Za-z0-9_~-]+)/)?.[1];
  if (short) return `s:${short.replace(/~/g, "_")}`;
  const biz = u.searchParams.get("__biz");
  const mid = u.searchParams.get("mid") ?? u.searchParams.get("appmsgid");
  const idx = u.searchParams.get("idx") ?? u.searchParams.get("itemidx") ?? "1";
  if (biz && mid) return `m:${biz}:${mid}:${idx}`;
  return "";
}

/** Clean link to store and open: short links as-is, long links without tracking params. */
export function cleanMpUrl(raw: string): string {
  const key = mpKey(raw);
  if (key.startsWith("s:")) return `https://mp.weixin.qq.com/s/${key.slice(2)}`;
  if (key.startsWith("m:")) {
    const u = new URL(raw.trim().replace(/^http:/, "https:").replace(/&amp;/g, "&"));
    const keep = new URLSearchParams();
    for (const k of ["__biz", "mid", "idx", "sn"]) {
      const v = u.searchParams.get(k);
      if (v) keep.set(k, v);
    }
    return `https://mp.weixin.qq.com/s?${keep.toString()}`;
  }
  return raw.trim();
}

/** From an article page: the long-form key (biz/mid/idx), so short and long links can be merged. */
export function canonicalFromHtml(html: string): string {
  const biz = html.match(/var\s+biz\s*=\s*["']([^"']+)["']/)?.[1] ?? html.match(/__biz=([A-Za-z0-9=%]+)/)?.[1] ?? "";
  const mid = html.match(/var\s+mid\s*=\s*["']?(\d+)/)?.[1] ?? html.match(/[?&;]mid=(\d+)/)?.[1] ?? "";
  const idx = html.match(/var\s+idx\s*=\s*["']?(\d+)/)?.[1] ?? html.match(/[?&;]idx=(\d+)/)?.[1] ?? "1";
  return biz && mid ? `m:${decodeURIComponent(biz)}:${mid}:${idx}` : "";
}

/* ---------- upstream parsers ---------- */

function toIso(sec: unknown): string {
  const n = Number(sec);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : "";
}

function clip(s: unknown, n: number): string {
  return String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
}

export class WereadError extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
  /** Login expired or risk control: stop this run, do not retry (per we-mp-rss / obsidian-weread-plugin). */
  get fatal(): boolean {
    return [-2010, -2012, -2041, -2014].includes(this.code);
  }
}

export function assertWereadOk(payload: unknown): void {
  if (!payload || typeof payload !== "object") throw new WereadError(0, "not a JSON object");
  const p = payload as Record<string, any>;
  // Errors come flat ({errCode, errMsg}) or wrapped by the web gateway ({statusCode: 401, data: {errcode}}).
  const inner = p.data && typeof p.data === "object" && !Array.isArray(p.data) ? p.data : {};
  const code = Number(p.errCode ?? p.errcode ?? inner.errcode ?? inner.errCode ?? 0);
  if (code) throw new WereadError(code, String(p.errMsg ?? p.errmsg ?? inner.errmsg ?? inner.errMsg ?? code));
  if (Number(p.statusCode) >= 400) throw new WereadError(-Number(p.statusCode), String(p.statusMessage ?? p.statusCode));
}

/**
 * 微信读书 article list for one 公众号 "book" (bookId MP_WXS_*):
 *   Web   GET https://weread.qq.com/web/mp/articles?bookId=..&offset=..   (cookie)
 *   App   GET https://i.weread.qq.com/book/articles?bookId=..&count=20&offset=0
 * Both return { reviews: [ { createTime, subReviews: [ { review: { reviewId, mpInfo } } ] } ] }
 * or, in the app variant, { reviews: [ { review: { reviewId, mpInfo } } ] }.
 */
export function parseWereadArticles(payload: unknown, accountName: string): InboxItem[] {
  assertWereadOk(payload);
  const groups = ((payload as { reviews?: unknown[] }).reviews ?? []) as Array<Record<string, any>>;
  const out: InboxItem[] = [];
  for (const g of groups) {
    const subs: Array<Record<string, any>> = Array.isArray(g?.subReviews) ? g.subReviews : [g];
    for (const sub of subs) {
      const review = sub?.review ?? {};
      const mp = review?.mpInfo ?? {};
      const reviewId = String(review.reviewId ?? sub?.reviewId ?? "");
      const url = mp.originalId ? mpUrlFromToken(mp.originalId) : mp.doc_url || mp.url || mpUrlFromReviewId(reviewId, String(review.bookId ?? ""));
      if (!mp.title || !url) continue;
      out.push({
        url: cleanMpUrl(url),
        title: clip(mp.title, 200),
        author: clip(mp.mp_name || mp.mpName || accountName, 60),
        summary: clip(mp.content ?? review.content, 400),
        image: String(mp.pic_url ?? mp.picUrl ?? ""),
        publishedAt: toIso(mp.time ?? review.createTime ?? g?.createTime),
        upstreamId: reviewId,
      });
    }
  }
  return out;
}

/** GET https://weread.qq.com/api/mp/cover?bookId=..  -> latest article only: { name, title, pic, reviewId, digest? }. */
export function parseWereadCover(payload: unknown, bookId: string): InboxItem[] {
  assertWereadOk(payload);
  const p = payload as Record<string, any>;
  const url = mpUrlFromReviewId(String(p.reviewId ?? ""), bookId);
  if (!p.title || !url) return [];
  return [
    {
      url: cleanMpUrl(url),
      title: clip(p.title, 200),
      author: clip(p.name, 60),
      summary: clip(p.digest, 400),
      image: String(p.pic ?? ""),
      publishedAt: toIso(p.time ?? p.createTime),
      upstreamId: String(p.reviewId),
    },
  ];
}

/**
 * No-login source for accounts that file posts into a 合集 (album):
 *   GET https://mp.weixin.qq.com/mp/appmsgalbum?__biz=..&action=getalbum&album_id=..&count=10&f=json
 * -> { base_resp: { ret }, getalbum_resp: { base_info: { title, nickname }, article_list: [ { title, url, create_time, cover_img_1_1, key } ] } }
 */
export function parseAlbum(payload: unknown): InboxItem[] {
  const p = payload as Record<string, any>;
  const ret = Number(p?.base_resp?.ret ?? 0);
  if (ret) throw new Error(`album ret ${ret}`);
  const resp = p?.getalbum_resp ?? {};
  const name = clip(resp.base_info?.nickname ?? "", 60);
  const list: Array<Record<string, any>> = Array.isArray(resp.article_list) ? resp.article_list : resp.article_list ? [resp.article_list] : [];
  return list
    .filter((a) => a.title && a.url)
    .map((a) => ({
      url: cleanMpUrl(String(a.url)),
      title: clip(a.title, 200),
      author: name,
      summary: "",
      image: String(a.cover_img_1_1 ?? ""),
      publishedAt: toIso(a.create_time),
      upstreamId: String(a.key ?? a.url),
    }));
}

/** 公众号 "books" on the 微信读书 shelf (shelf/sync): bookId MP_WXS_* or type 3. */
export function mpBooksFromShelf(shelf: unknown): Array<{ bookId: string; title: string; updateTime: number }> {
  assertWereadOk(shelf);
  const books = ((shelf as { books?: unknown[] }).books ?? []) as Array<Record<string, any>>;
  return books
    .filter((b) => String(b.bookId ?? "").startsWith("MP_WXS_") || Number(b.type ?? b.bookType) === 3)
    .map((b) => ({ bookId: String(b.bookId), title: clip(b.title, 60), updateTime: Number(b.updateTime ?? 0) }));
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unent = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (w, c: string) =>
    c[0] === "#" ? String.fromCodePoint(c[1].toLowerCase() === "x" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10)) : ENT[c.toLowerCase()] ?? w
  );
const text = (s: string) => unent(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
function tag(block: string, name: string): string {
  return block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";
}

/**
 * Feed served by a self-hosted bridge (wewe-rss: /feeds/all.(atom|rss|json); we-mp-rss: /feed/*.rss).
 * In the workbench this would reuse parseFeed() from paseo-plugin/server/input/feeds.ts;
 * JSON Feed is handled here because parseFeed does not read it.
 */
export function parseBridgeFeed(body: string): InboxItem[] {
  const trimmed = body.trim();
  if (trimmed.startsWith("{")) {
    const feed = JSON.parse(trimmed) as { items?: Array<Record<string, any>> };
    return (feed.items ?? [])
      .filter((i) => i.url && i.title)
      .map((i) => ({
        url: cleanMpUrl(String(i.url)),
        title: clip(i.title, 200),
        author: clip(i.authors?.[0]?.name ?? i.author?.name ?? "", 60),
        summary: clip(i.summary ?? text(String(i.content_html ?? "")), 400),
        image: String(i.image ?? ""),
        // wewe-rss emits JSON Feed 1.0 with date_modified only.
        publishedAt: i.date_published || i.date_modified ? new Date(i.date_published ?? i.date_modified).toISOString() : "",
        upstreamId: String(i.id ?? i.url),
      }));
  }
  const atom = /<feed\b/i.test(trimmed) && !/<item\b/i.test(trimmed);
  const blocks = trimmed.match(atom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi) ?? [];
  return blocks
    .map((b) => {
      const link = atom ? b.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1] ?? "" : text(tag(b, "link"));
      const when = text(tag(b, atom ? "updated" : "pubDate")) || text(tag(b, "published"));
      const author = atom ? text(tag(tag(b, "author"), "name")) : text(tag(b, "author")) || text(tag(b, "dc:creator"));
      const img = b.match(/<(?:media:content|enclosure)\b[^>]*url=["']([^"']+)["']/i)?.[1] ?? "";
      return {
        url: cleanMpUrl(unent(link)),
        title: clip(text(tag(b, "title")), 200),
        author: clip(author, 60),
        summary: clip(text(tag(b, atom ? "summary" : "description")), 400),
        image: unent(img),
        publishedAt: when && Number.isFinite(Date.parse(when)) ? new Date(when).toISOString() : "",
        upstreamId: text(tag(b, atom ? "id" : "guid")) || link,
      };
    })
    .filter((i) => i.url && i.title);
}

/* ---------- mapping and merge ---------- */

export function toReadingEntry(item: InboxItem, now: Date = new Date()): ReadingEntry {
  const key = mpKey(item.url) || item.url;
  return {
    // Stable id: pulling the same article again yields the same id.
    id: hashId("wechat", key),
    platform: "wechat",
    url: item.url,
    title: item.title,
    author: item.author,
    summary: item.summary,
    image: item.image,
    takeaway: "",
    status: "待读",
    tags: ["订阅"],
    date: cnDate(item.publishedAt ? new Date(item.publishedAt) : now),
    createdAt: now.toISOString(),
    source: "weread",
  };
}

export interface MergeState {
  /** Keys already offered once; deleting an inbox entry must not bring it back on the next pull. */
  seen: string[];
  /** Articles published before this ISO time are never added. Set on the first pull, then kept. */
  since?: string;
}

export interface MergeOptions {
  now?: Date;
  /** Overrides state.since. Without either, the first pull starts 3 days back (no flood of old posts). */
  notBefore?: Date;
  /** Upper bound of new entries per pull. */
  maxNew?: number;
}

/**
 * Adds new articles as 待读 without touching anything Hao already has (a link he pasted by
 * hand keeps its status, takeaway and tags). Returns the new list, what was added and the
 * updated seen set.
 */
export function mergeInbox(existing: ReadingEntry[], items: InboxItem[], state: MergeState, opts: MergeOptions = {}) {
  const now = opts.now ?? new Date();
  const since = opts.notBefore?.toISOString() ?? state.since ?? new Date(now.getTime() - 3 * 86_400_000).toISOString();
  const known = new Set<string>(state.seen);
  for (const e of existing) {
    const k = mpKey(e.url);
    if (k) known.add(k);
  }
  const fresh = items
    .filter((i) => !i.publishedAt || i.publishedAt >= since)
    .sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
  const added: ReadingEntry[] = [];
  const skipped: Array<{ title: string; why: string }> = [];
  for (const item of fresh) {
    const k = mpKey(item.url);
    if (!k) {
      skipped.push({ title: item.title, why: "不是公众号链接" });
      continue;
    }
    if (known.has(k)) {
      skipped.push({ title: item.title, why: "已有" });
      continue;
    }
    if (added.length >= (opts.maxNew ?? 30)) {
      skipped.push({ title: item.title, why: "本次上限" });
      continue;
    }
    known.add(k);
    added.push(toReadingEntry(item, now));
  }
  return {
    entries: [...added, ...existing].slice(0, 3000),
    added,
    skipped,
    state: { seen: [...known].slice(-5000), since },
  };
}

/* ---------- pulling the bookshelf's 公众号 (added for the plugin) ---------- */

const PULL_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0";

/**
 * Reads the 公众号 on Hao's 微信读书 shelf and their newest articles with the web cookie in `cookieFile`
 * (written once by the dedicated Edge window). Refreshed cookies are written back. Stops at the first
 * login or risk-control error so a bad cookie never turns into a burst of requests.
 */
export async function pullWeread(
  cookieFile: string,
  log: (m: string) => void,
  maxAccounts = 40,
  extra: Array<{ bookId: string; title: string }> = []
): Promise<{ items: InboxItem[]; accounts: number; latestOnly: boolean }> {
  const fs = await import("node:fs");
  const jar = new Map<string, string>();
  for (const part of fs.readFileSync(cookieFile, "utf-8").trim().replace(/^cookie:\s*/i, "").split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0) jar.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
  }
  if (!jar.get("wr_vid") || !jar.get("wr_skey")) throw new WereadError(-2010, "Cookie 不完整，请在微信读书窗口重新扫码登录");
  const original = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const absorb = (res: Response) => {
    for (const sc of res.headers.getSetCookie()) {
      const [pair] = sc.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (eq > 0 && jar.has(name) && value && value !== "deleted") jar.set(name, value);
    }
  };
  const headers = () => ({ Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), "User-Agent": PULL_UA, Referer: "https://weread.qq.com/" });
  // wr_skey lasts a few hours; the browser renews it by loading the site, which answers with a fresh
  // wr_skey as long as wr_rt (about a month) is valid. Done at most once per run, on -2012.
  let renewed = false;
  async function get(url: string): Promise<unknown> {
    const res = await fetch(url, { headers: { ...headers(), Accept: "application/json, text/plain, */*" }, signal: timeoutSignal(20_000) });
    absorb(res);
    if (res.status === 499) throw new WereadError(-2014, "HTTP 499（频率限制）");
    const text = await res.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new WereadError(-res.status, `HTTP ${res.status}，不是 JSON`);
    }
    const code = Number((body as Record<string, unknown>)?.errCode ?? (body as Record<string, unknown>)?.errcode ?? 0);
    if (code === -2012 && !renewed) {
      renewed = true;
      absorb(await fetch("https://weread.qq.com/", { method: "HEAD", headers: headers(), signal: timeoutSignal(20_000) }));
      await sleep(1500);
      return get(url);
    }
    return body;
  }
  const items: InboxItem[] = [];
  let accounts = 0;
  let latestOnly = false;
  try {
    // The web cookie works with the web shelf endpoint; i.weread.qq.com (the App API) rejects it with -2012.
    const shelf = await get("https://weread.qq.com/web/shelf/sync?synckey=0&lectureSynckey=0");
    assertWereadOk(shelf);
    const mps = [...mpBooksFromShelf(shelf)];
    for (const e of extra) if (!mps.some((m) => m.bookId === e.bookId)) mps.push({ bookId: e.bookId, title: e.title, updateTime: 0 });
    accounts = mps.length;
    // Some accounts get -2041 on the article list while /api/mp/cover (latest article) still works;
    // after the first -2041 the run asks only for covers.
    let listBlocked = false;
    for (const mp of mps.slice(0, maxAccounts)) {
      await sleep(5000 + Math.random() * 4000);
      let got: InboxItem[] = [];
      if (!listBlocked) {
        try {
          got = parseWereadArticles(await get(`https://weread.qq.com/web/mp/articles?bookId=${encodeURIComponent(mp.bookId)}&offset=0`), mp.title);
        } catch (e) {
          if (e instanceof WereadError && e.code === -2041) {
            listBlocked = true;
            latestOnly = true;
            log("文章列表受限，只取每个号的最新一篇");
          } else if (e instanceof WereadError && e.fatal) throw e;
        }
      }
      if (!got.length) {
        if (!listBlocked) await sleep(3000);
        got = parseWereadCover(await get(`https://weread.qq.com/api/mp/cover?bookId=${encodeURIComponent(mp.bookId)}`), mp.bookId);
      }
      items.push(...got);
    }
  } finally {
    const now = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    if (now !== original) {
      fs.writeFileSync(cookieFile, `${now}\n`, "utf-8");
      log("微信读书 Cookie 已续期");
    }
  }
  return { items, accounts, latestOnly };
}

/* ---------- resolving followed 公众号 by name with the official agent API ---------- */

/**
 * Looks a 公众号 up by name through the official 微信读书 agent API (/store/search, scope 2) and
 * returns its MP_WXS_ book id. Throws WereadError for login (-2013 / 401) and risk control
 * (-2041 / HTTP 499) so the caller can stop for the day.
 */
export async function searchMpBook(apiKey: string, name: string): Promise<{ bookId: string; title: string } | null> {
  const res = await fetch("https://i.weread.qq.com/api/agent/gateway", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ api_name: "/store/search", keyword: name, scope: 2, context: "工作台每日输入：按名称查找用户关注的公众号", skill_version: "1.0.6" }),
    signal: timeoutSignal(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as { errcode?: number; errmsg?: string; results?: unknown };
  if (res.status === 499 || body.errcode === -2041) throw new WereadError(-2041, "微信读书限制了公众号搜索");
  if (res.status === 401 || body.errcode === -2013) throw new WereadError(-2010, "微信读书 API Key 无效");
  if (body.errcode) throw new WereadError(body.errcode, body.errmsg || "微信读书搜索出错");
  // The spec only names "results"; walk it for any object carrying an MP_WXS_ bookId and a title.
  const hits: Array<{ bookId?: string; title?: string }> = [];
  const walk = (v: unknown, depth: number): void => {
    if (!v || typeof v !== "object" || depth > 6) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    const o = v as Record<string, unknown>;
    if (typeof o.bookId === "string" && o.bookId.startsWith("MP_WXS_")) hits.push({ bookId: o.bookId, title: String(o.title ?? o.name ?? "") });
    for (const x of Object.values(o)) walk(x, depth + 1);
  };
  walk(body.results, 0);
  const exact = hits.find((b) => (b.title ?? "").trim() === name.trim()) ?? hits.find((b) => (b.title ?? "").includes(name.trim()));
  return exact?.bookId ? { bookId: exact.bookId, title: exact.title ?? name } : null;
}

/** bookId of a 公众号 from its __biz: base64 of the decimal account id → MP_WXS_<id>. */
export function mpBookIdFromBiz(biz: string): string {
  const raw = Buffer.from(decodeURIComponent(biz), "base64").toString("latin1");
  return /^\d{6,12}$/.test(raw) ? `MP_WXS_${raw}` : "";
}
