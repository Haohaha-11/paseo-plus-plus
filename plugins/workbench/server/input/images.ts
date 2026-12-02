import type { Brief } from "../../shared/input";
import { readBriefs } from "./ai";
import type { Store } from "./store";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

/** Site logos and hotlink-protected hosts (WeChat shows a "not allowed" picture elsewhere). */
const SKIP = /arxiv-logo|favicon|\/logo[^/]*\.(png|svg|jpe?g)|default[-_]?(og|share)|placeholder|mmbiz\.qpic\.cn|\.svg(\?|$)/i;

function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

/** arXiv abstract pages only carry the arXiv logo; the HTML version has the paper's own figures. */
async function arxivFigure(url: string, timeoutMs: number): Promise<string> {
  const id = url.match(/arxiv\.org\/(?:abs|pdf|html)\/([0-9]{4}\.[0-9]{4,5}(?:v\d+)?)/i)?.[1];
  if (!id) return "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://arxiv.org/html/${id}`, { headers: { "User-Agent": UA }, redirect: "follow", signal: controller.signal });
    if (!res.ok) return "";
    const html = (await res.text()).slice(0, 1_500_000);
    const src = html.match(/<figure[^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["']/i)?.[1];
    if (!src) return "";
    // Newer pages write "<id>/fig.png" (relative to /html/); older ones write "x1.png" (relative to the paper's folder).
    const page = res.url || `https://arxiv.org/html/${id}`;
    const base = src.includes("/") ? page : page.replace(/\/?$/, "/");
    return new URL(decode(src), base).toString();
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

/** The page's share picture (og:image / twitter:image), or "" when it has none worth showing. */
export async function pageImage(url: string, timeoutMs = 9000): Promise<string> {
  if (/arxiv\.org\//i.test(url)) return arxivFigure(url, timeoutMs + 6000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok || !/html/i.test(res.headers.get("content-type") ?? "")) return "";
    const html = (await res.text()).slice(0, 500_000);
    const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
    for (const wanted of ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]) {
      for (const tag of metas) {
        const key = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
        if (key !== wanted) continue;
        const content = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
        if (!content) continue;
        const abs = new URL(decode(content.trim()), res.url || url).toString();
        if (!/^https?:/i.test(abs) || SKIP.test(abs)) continue;
        return abs;
      }
    }
    return "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

/** Looks up a picture for each brief item (its first link) and the must-read; returns how many were found. */
export async function enrichBriefImages(store: Store, date: string): Promise<number> {
  const brief = readBriefs(store).find((b) => b.date === date);
  if (!brief) return 0;
  const urls = new Set<string>();
  if (brief.mustRead?.url) urls.add(brief.mustRead.url);
  for (const section of brief.sections) for (const it of section.items) if (it.links?.[0]?.url) urls.add(it.links[0].url);

  const found = new Map<string, string>();
  const queue = [...urls];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        const img = await pageImage(url);
        if (img) found.set(url, img);
      }
    })
  );

  // The same picture on several different articles is a site's default share image, not news.
  const uses = new Map<string, number>();
  for (const img of found.values()) uses.set(img, (uses.get(img) ?? 0) + 1);
  for (const [url, img] of found) if ((uses.get(img) ?? 0) > 1) found.delete(url);

  // Re-read so an edit made while we were fetching is not lost.
  const briefs = readBriefs(store);
  const current = briefs.find((b) => b.date === date);
  if (!current) return 0;
  const next: Brief = {
    ...current,
    imagesAt: new Date().toISOString(),
    mustRead: current.mustRead ? { ...current.mustRead, image: found.get(current.mustRead.url) ?? current.mustRead.image ?? "" } : null,
    sections: current.sections.map((s) => ({
      ...s,
      items: s.items.map((it) => ({ ...it, image: found.get(it.links?.[0]?.url ?? "") ?? it.image ?? "" })),
    })),
  };
  store.write("ai-briefs", briefs.map((b) => (b.date === date ? next : b)));
  return found.size;
}

const cache = new Map<string, string>();
let cachedBytes = 0;
const CACHE_LIMIT = 60 * 1024 * 1024;
const MAX_IMAGE = 4 * 1024 * 1024;

/** The picture as a data: URI, fetched here because some sites block browser clients. */
export async function imageDataUri(url: string): Promise<string> {
  const hit = cache.get(url);
  if (hit) return hit;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/*" }, redirect: "follow", signal: controller.signal });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return "";
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE) return "";
    const uri = `data:${type.split(";")[0]};base64,${buf.toString("base64")}`;
    cache.set(url, uri);
    cachedBytes += uri.length;
    for (const [k, v] of cache) {
      if (cachedBytes <= CACHE_LIMIT) break;
      cache.delete(k);
      cachedBytes -= v.length;
    }
    return uri;
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
