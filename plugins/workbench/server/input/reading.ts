import { cnDate, hashId, Store } from "./store";

export type ReadingPlatform = "wechat" | "xhs" | "zhihu" | "other";
export type ReadingStatus = "待读" | "已读" | "已整理";

export interface ReadingEntry {
  id: string;
  platform: ReadingPlatform;
  url: string;
  title: string;
  author: string;
  summary: string;
  image: string;
  /** What Hao took away from it, in his own words. */
  takeaway: string;
  status: ReadingStatus;
  tags: string[];
  date: string;
  createdAt: string;
  /** manual = pasted; zhihu / browser / weread / xhs-fav = brought in by a source sync or import. */
  source: "manual" | "feishu" | "zhihu" | "browser" | "weread" | "xhs-fav";
}

const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

export function detectPlatform(url: string): ReadingPlatform {
  if (/mp\.weixin\.qq\.com/i.test(url)) return "wechat";
  if (/xiaohongshu\.com|xhslink\.com/i.test(url)) return "xhs";
  if (/zhihu\.com/i.test(url)) return "zhihu";
  return "other";
}

/** Pulls the first http(s) link out of pasted share text ("…复制本条信息，打开小红书… https://xhslink.com/…"). */
export function extractUrl(text: string): string {
  return text.match(/https?:\/\/[^\s，。、"'<>）)]+/)?.[0] ?? "";
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\\x26/g, "&")
    .trim();
}

function meta(html: string, ...keys: string[]) {
  for (const key of keys) {
    const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i"))?.[0];
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    if (content) return decode(content);
  }
  return "";
}

/** Title, author, summary and picture from the page when the site lets us read it (公众号 does; 知乎 and 小红书 mostly need a login). */
export async function fetchMeta(url: string): Promise<{ title: string; author: string; summary: string; image: string; url: string; mpBiz?: string }> {
  const empty = { title: "", author: "", summary: "", image: "", url };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA_DESKTOP, Accept: "text/html" }, redirect: "follow", signal: controller.signal });
    if (!res.ok) return empty;
    const html = (await res.text()).slice(0, 800_000);
    const finalUrl = res.url || url;
    if (/\/404|login|sec_/i.test(new URL(finalUrl).pathname)) return { ...empty, url: finalUrl };
    const title =
      meta(html, "og:title", "twitter:title") ||
      decode(html.match(/var\s+msg_title\s*=\s*['"]([^'"]+)['"]/)?.[1] ?? "") ||
      decode(html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? "");
    const author = meta(html, "og:article:author", "author") || decode(html.match(/var\s+nickname\s*=\s*htmlDecode\(["']([^"']+)["']\)/)?.[1] ?? "") || decode(html.match(/id="js_name"[^>]*>\s*([^<]+)/)?.[1] ?? "");
    const summary = meta(html, "og:description", "description", "twitter:description");
    const image = meta(html, "og:image", "twitter:image");
    // 公众号 pages carry the account id (__biz) in the URL or as `var biz = "..."`.
    const mpBiz = /mp\.weixin\.qq\.com/.test(finalUrl)
      ? decodeURIComponent(finalUrl.match(/__biz=([A-Za-z0-9%=]+)/)?.[1] ?? html.match(/var\s+biz\s*=\s*["']([A-Za-z0-9=]+)["']/)?.[1] ?? html.match(/__biz=([A-Za-z0-9%=]+)/)?.[1] ?? "")
      : "";
    return { title: title.slice(0, 200), author: author.slice(0, 60), summary: summary.slice(0, 400), image, url: finalUrl, ...(mpBiz ? { mpBiz } : {}) };
  } catch {
    return empty;
  } finally {
    clearTimeout(timer);
  }
}

const NAME = "reading";

export function readReading(store: Store): ReadingEntry[] {
  // Entries saved before status/tags existed.
  return store.read<ReadingEntry[]>(NAME, () => []).map((e) => ({ ...e, status: e.status ?? (e.takeaway ? "已整理" : "已读"), tags: e.tags ?? [] }));
}

export async function addReading(
  store: Store,
  input: { text: string; platform?: ReadingPlatform; takeaway?: string; title?: string; status?: ReadingStatus; tags?: string[]; source?: "manual" | "feishu" }
) {
  const url = extractUrl(input.text);
  if (!url && !input.title?.trim()) throw new Error("贴一个链接，或者至少写个标题");
  const fetched = url ? await fetchMeta(url) : { title: "", author: "", summary: "", image: "", url: "" };
  const entry: ReadingEntry = {
    id: hashId(url || input.title || "", String(Date.now())),
    // The link decides when it can (a 知乎 link pasted on the 公众号 tab is still 知乎).
    platform: url && detectPlatform(url) !== "other" ? detectPlatform(url) : input.platform ?? "other",
    url: fetched.url || url,
    title: input.title?.trim() || fetched.title || (url ? "" : ""),
    author: fetched.author,
    summary: fetched.summary,
    image: fetched.image,
    takeaway: (input.takeaway ?? "").trim().slice(0, 2000),
    status: input.status ?? (input.takeaway?.trim() ? "已整理" : "已读"),
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 8),
    date: cnDate(),
    createdAt: new Date().toISOString(),
    source: input.source ?? "manual",
  };
  store.update<ReadingEntry[]>(NAME, () => [], (prev) => [entry, ...prev].slice(0, 3000));
  return { ...entry, mpBiz: fetched.mpBiz ?? "" };
}

export function updateReading(store: Store, id: string, patch: Partial<Pick<ReadingEntry, "title" | "takeaway" | "platform" | "status" | "tags">>) {
  let found = false;
  store.update<ReadingEntry[]>(NAME, () => [], (prev) =>
    prev.map((e) => {
      if (e.id !== id) return e;
      found = true;
      const next = { ...e, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as ReadingEntry;
      // Writing a takeaway is what makes something 已整理, unless a status was chosen explicitly.
      if (patch.takeaway?.trim() && !patch.status && next.status !== "已整理") next.status = "已整理";
      if (patch.tags) next.tags = patch.tags.map((t) => t.trim()).filter(Boolean).slice(0, 8);
      return next;
    })
  );
  if (!found) throw new Error("找不到这条记录");
}

export function removeReading(store: Store, id: string) {
  store.update<ReadingEntry[]>(NAME, () => [], (prev) => prev.filter((e) => e.id !== id));
}
