import type { Tier } from "../../shared/input";

export interface Source {
  id: string;
  name: string;
  tier: Tier;
  kind: "rss" | "hf-daily" | "arxiv";
  url: string;
  /** Run the AI-relevance prefilter (for sources that also publish non-AI news). */
  prefilter?: boolean;
  /** Raised selection threshold, e.g. vendor engineering blogs. */
  minScore?: number;
  browserUa?: boolean;
  enabled?: boolean;
}

/**
 * The 18 public demo sources from KKKKhazix/AIHOT (MIT), plus AIHOT's own public "selected"
 * feed, research feeds for Hao's field, and Chinese AI media. TechCrunch blocks plain clients.
 */
export const DEFAULT_SOURCES: Source[] = [
  { id: "aihot-selected", name: "AIHOT 精选", tier: "T1_5", kind: "rss", url: "https://aihot.news/feed.xml" },
  { id: "openai", name: "OpenAI News", tier: "T1", kind: "rss", url: "https://openai.com/news/rss.xml" },
  { id: "deepmind", name: "Google DeepMind", tier: "T1", kind: "rss", url: "https://deepmind.google/blog/rss.xml" },
  { id: "google-research", name: "Google Research", tier: "T1", kind: "rss", url: "https://research.google/blog/rss/" },
  { id: "hf-blog", name: "Hugging Face Blog", tier: "T1", kind: "rss", url: "https://huggingface.co/blog/feed.xml" },
  { id: "msr", name: "Microsoft Research", tier: "T1", kind: "rss", url: "https://www.microsoft.com/en-us/research/feed/", browserUa: true },
  { id: "nvidia", name: "NVIDIA Blog", tier: "T1", kind: "rss", url: "https://blogs.nvidia.com/feed/", prefilter: true, minScore: 70 },
  { id: "aws-ml", name: "AWS Machine Learning Blog", tier: "T1", kind: "rss", url: "https://aws.amazon.com/blogs/machine-learning/feed/", minScore: 70 },
  { id: "github-ai", name: "GitHub Blog · AI & ML", tier: "T1", kind: "rss", url: "https://github.blog/ai-and-ml/feed/", minScore: 70 },
  { id: "mistral", name: "Mistral AI", tier: "T1", kind: "rss", url: "https://mistral.ai/news/rss" },
  { id: "bair", name: "Berkeley AI Research", tier: "T1", kind: "rss", url: "https://bair.berkeley.edu/blog/feed.xml" },
  { id: "verge-ai", name: "The Verge · AI", tier: "T2", kind: "rss", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
  { id: "techcrunch-ai", name: "TechCrunch · AI", tier: "T2", kind: "rss", url: "https://techcrunch.com/category/artificial-intelligence/feed/", enabled: false },
  { id: "ars-ai", name: "Ars Technica · AI", tier: "T2", kind: "rss", url: "https://arstechnica.com/ai/feed/" },
  { id: "mit-tr-ai", name: "MIT Technology Review · AI", tier: "T2", kind: "rss", url: "https://www.technologyreview.com/topic/artificial-intelligence/feed" },
  { id: "decoder", name: "The Decoder", tier: "T2", kind: "rss", url: "https://the-decoder.com/feed/" },
  { id: "simonw", name: "Simon Willison", tier: "T2", kind: "rss", url: "https://simonwillison.net/atom/everything/", prefilter: true },
  { id: "import-ai", name: "Import AI", tier: "T2", kind: "rss", url: "https://importai.substack.com/feed" },
  { id: "latent-space", name: "Latent Space", tier: "T2", kind: "rss", url: "https://www.latent.space/feed" },
  { id: "qbitai", name: "量子位", tier: "T2", kind: "rss", url: "https://www.qbitai.com/feed", prefilter: true },
  { id: "hn-ai", name: "Hacker News · AI", tier: "T2", kind: "rss", url: "https://hnrss.org/frontpage?q=AI+OR+LLM+OR+GPT+OR+Claude&points=100", prefilter: true },
  { id: "hf-papers", name: "HF Daily Papers", tier: "R", kind: "hf-daily", url: "https://huggingface.co/api/daily_papers" },
  {
    id: "arxiv-hao",
    name: "arXiv · 世界模型与记忆",
    tier: "R",
    kind: "arxiv",
    url:
      "https://export.arxiv.org/api/query?search_query=" +
      encodeURIComponent(
        '(abs:"world model" OR abs:"spatial memory" OR abs:"visual memory" OR abs:"latent memory" OR abs:"long video generation" OR abs:"memory-augmented") AND (cat:cs.CV OR cat:cs.LG OR cat:cs.CL OR cat:cs.AI)'
      ) +
      "&sortBy=submittedDate&sortOrder=descending&max_results=40",
  },
];

export interface FeedEntry {
  title: string;
  url: string;
  publishedAt: string;
  excerpt: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .trim();
}

function tagText(block: string, names: string[]): string {
  for (const name of names) {
    const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i");
    const m = block.match(re);
    if (m) {
      const inner = m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
      if (inner.trim()) return inner.trim();
    }
  }
  return "";
}

function atomLink(block: string): string {
  const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map((m) => m[1]);
  const pick = links.find((a) => /rel=["']alternate["']/i.test(a)) ?? links.find((a) => !/rel=/i.test(a)) ?? links[0];
  return pick?.match(/href=["']([^"']+)["']/i)?.[1] ?? "";
}

function toIso(raw: string): string {
  const t = Date.parse(raw.trim());
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
}

/** RSS 2.0 and Atom, without a dependency. */
export function parseFeed(xml: string): FeedEntry[] {
  const isAtom = /<feed\b[^>]*xmlns=["']http:\/\/www\.w3\.org\/2005\/Atom/i.test(xml) && !/<item\b/i.test(xml);
  const blocks = isAtom ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [] : xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const out: FeedEntry[] = [];
  for (const block of blocks) {
    const title = stripHtml(tagText(block, ["title"]));
    let url = isAtom ? atomLink(block) : decodeEntities(stripHtml(tagText(block, ["link"])));
    if (!url) url = atomLink(block) || stripHtml(tagText(block, ["guid", "id"]));
    const published = toIso(tagText(block, ["pubDate", "published", "updated", "dc:date"]));
    const body = tagText(block, ["content:encoded", "description", "summary", "content"]);
    if (!title || !/^https?:\/\//.test(url)) continue;
    out.push({ title, url: url.trim(), publishedAt: published, excerpt: stripHtml(body).slice(0, 1500) });
  }
  return out;
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

export async function fetchText(url: string, opts: { browserUa?: boolean; timeoutMs?: number } = {}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 25_000);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": opts.browserUa ? BROWSER_UA : "Haoceanlab-Input/1.0 (+personal reader)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, */*",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSource(source: Source): Promise<FeedEntry[]> {
  const text = await fetchText(source.url, { browserUa: source.browserUa });
  if (source.kind === "hf-daily") {
    const rows = JSON.parse(text) as Array<{
      paper?: { id?: string; title?: string; summary?: string; publishedAt?: string; upvotes?: number };
      publishedAt?: string;
      title?: string;
    }>;
    return rows
      .filter((r) => r.paper?.id && r.paper.title)
      .map((r) => ({
        title: r.paper!.title!.replace(/\s+/g, " ").trim(),
        url: `https://huggingface.co/papers/${r.paper!.id}`,
        publishedAt: toIso(r.publishedAt ?? r.paper!.publishedAt ?? ""),
        excerpt: `${r.paper!.upvotes ? `HF 点赞 ${r.paper!.upvotes}。` : ""}${(r.paper!.summary ?? "").replace(/\s+/g, " ").slice(0, 1400)}`,
      }));
  }
  return parseFeed(text);
}
