/**
 * Proof-of-concept follower fetchers for platforms that src/lib/socialSync.ts does not cover yet.
 *
 * Self-contained on purpose (no project imports) so it can be run directly with
 * `node --experimental-strip-types research/followers/run.mjs` and later copied into socialSync.ts.
 * Only anonymous routes live here. Routes that need Hao's login are sketched in login-sketches.ts.
 *
 * Tested 2026-11-30 (see REPORT.md):
 *  - X: x.com logged-out profile HTML works from the Mac (US) and from Windows via the proxy.
 *       api.fxtwitter.com works but answers a spurious 404 on a large share of requests, so it is only a fallback.
 *  - 知乎: profile page and /api/v4/members need login, but the public 想法 (pin) endpoints on api.zhihu.com carry
 *       author.follower_count anonymously, from both the Mac and Windows.
 *  - 小红书: a profile URL carrying the owner's share token (xsec_token) opens without login, but only from an
 *       overseas IP (it lands on rednote.com) and the counts are bucketed for guests ("10+", "1千+", "1万+").
 *       The parser below is still useful for a logged-in page, where counts are exact below 10,000.
 */

export interface PlatformLike {
  id: string;
  handle: string;
  profileUrl: string;
}

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getText(url: string, accept = "text/html,application/xhtml+xml"): Promise<{ status: number; url: string; text: string }> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  return { status: res.status, url: res.url, text: await res.text() };
}

/* ---------------------------------------------------------------- X / Twitter */

const X_RESERVED = new Set(["home", "i", "intent", "share", "search", "explore", "settings", "messages", "notifications"]);

/** "@NASA", "NASA", "https://x.com/NASA", "https://twitter.com/NASA/" → "NASA". */
export function xHandle(p: PlatformLike): string | null {
  const fromUrl = p.profileUrl.match(/(?:^|\/\/)(?:www\.|mobile\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})(?:[/?#]|$)/i)?.[1];
  const fromHandle = p.handle.trim().match(/^@?([A-Za-z0-9_]{1,15})$/)?.[1];
  const h = fromUrl ?? fromHandle;
  return h && !X_RESERVED.has(h.toLowerCase()) ? h : null;
}

/**
 * The logged-out x.com profile page is server-rendered and embeds the profile as a JS object literal:
 *   ...description:"…",followers:92039722,following:115,…,screenName:"NASA",…
 * Keys are emitted in alphabetical order, so the first screenName after a followers key belongs to the same object.
 * A JSON-shaped fallback (followers_count / screen_name) is kept in case X changes the serializer.
 */
export function parseXProfileHtml(html: string, handle: string): number | null {
  const want = handle.toLowerCase();
  for (const m of html.matchAll(/followers:(\d+),following:\d+[\s\S]{0,4000}?screenName:"([^"]+)"/g)) {
    if (m[2].toLowerCase() === want) return Number(m[1]);
  }
  for (const m of html.matchAll(/\\?"followers_count\\?":(\d+)[\s\S]{0,4000}?\\?"screen_name\\?":\\?"([^"\\]+)/g)) {
    if (m[2].toLowerCase() === want) return Number(m[1]);
  }
  return null;
}

/** Route A (primary): GET https://x.com/<handle> without cookies. 404 means the account does not exist. */
export async function xFromProfilePage(handle: string): Promise<number | null> {
  const { status, text } = await getText(`https://x.com/${encodeURIComponent(handle)}`);
  if (status === 404) return null;
  if (status !== 200) throw new Error(`x.com HTTP ${status}`);
  const n = parseXProfileHtml(text, handle);
  if (n === null) throw new Error("x.com page has no follower count (layout changed or account protected/suspended)");
  return n;
}

/**
 * Route B (fallback): GET https://api.fxtwitter.com/2/profile/<handle> → { code: 200, user: { followers } }.
 * The service often answers { code: 404, "User not found" } for accounts that do exist, so retry a few times.
 */
export async function xFromFxTwitter(handle: string, tries = 3): Promise<number | null> {
  for (let i = 0; i < tries; i += 1) {
    if (i) await sleep(3000 * i);
    try {
      const { text } = await getText(`https://api.fxtwitter.com/2/profile/${encodeURIComponent(handle)}`, "application/json");
      const body = JSON.parse(text) as { code?: number; user?: { followers?: number } };
      if (body.code === 200 && typeof body.user?.followers === "number") return body.user.followers;
    } catch {
      // Cloudflare page or network error: try again.
    }
  }
  return null;
}

export async function fetchXFollowers(p: PlatformLike): Promise<number | null> {
  const handle = xHandle(p);
  if (!handle) return null;
  try {
    return await xFromProfilePage(handle);
  } catch {
    return await xFromFxTwitter(handle);
  }
}

/* ---------------------------------------------------------------- 小红书 */

export interface XhsFans {
  /** As shown on the page: "37", "1.2万", or a guest bucket like "10+", "1千+", "1万+". */
  raw: string;
  /** Exact count when the page shows one; null for guest buckets. "1.2万" is rounded and flagged as approximate. */
  count: number | null;
  approximate: boolean;
}

/** Turns a 小红书 count label into a number. Guest buckets ("10+", "1千+", "1万+", "1K+") give null. */
export function xhsCountLabel(raw: string): { count: number | null; approximate: boolean } {
  const s = raw.trim();
  if (/^\d+$/.test(s)) return { count: Number(s), approximate: false };
  if (s.endsWith("+")) return { count: null, approximate: true };
  const wan = s.match(/^(\d+(?:\.\d+)?)\s*[万wW]$/);
  if (wan) return { count: Math.round(Number(wan[1]) * 10_000), approximate: true };
  const yi = s.match(/^(\d+(?:\.\d+)?)\s*亿$/);
  if (yi) return { count: Math.round(Number(yi[1]) * 1e8), approximate: true };
  return { count: null, approximate: true };
}

/**
 * The profile page carries window.__INITIAL_STATE__ with
 *   user.userPageData.interactions = [{type:"follows",count}, {type:"fans",count}, {type:"interaction",count}]
 * Key order inside each item varies, so the array is cut out and parsed as JSON.
 */
export function parseXhsProfileHtml(html: string): XhsFans | null {
  const arr = html.match(/"interactions":(\[[^\]]*\])/)?.[1];
  if (!arr) return null;
  let items: Array<{ type?: string; count?: string }>;
  try {
    items = JSON.parse(arr) as Array<{ type?: string; count?: string }>;
  } catch {
    return null;
  }
  const fans = items.find((x) => x.type === "fans");
  if (!fans || typeof fans.count !== "string") return null;
  return { raw: fans.count, ...xhsCountLabel(fans.count) };
}

/**
 * Anonymous route: needs profileUrl to be Hao's own share link, i.e. one that carries xsec_token
 * (…/user/profile/<24 hex>?xsec_token=…&xsec_source=app_share, or an xhslink.com short link that redirects there).
 * Works only from an overseas IP (xiaohongshu.com 302 → rednote.com); from mainland China it redirects to login.
 * Guests see bucketed counts, so this returns a number only while the account has fewer than 10 followers.
 */
export async function fetchXhsFansAnonymous(p: PlatformLike): Promise<XhsFans | null> {
  const url = p.profileUrl.trim();
  if (!/xsec_token=|xhslink\.com\//.test(url)) return null;
  const { status, url: finalUrl, text } = await getText(url);
  if (status !== 200 || /\/login|captcha|website-login/.test(finalUrl)) throw new Error(`小红书 needs login (${status} ${finalUrl.slice(0, 80)})`);
  return parseXhsProfileHtml(text);
}

export async function fetchXhsFollowers(p: PlatformLike): Promise<number | null> {
  const fans = await fetchXhsFansAnonymous(p);
  return fans && !fans.approximate ? fans.count : null;
}

/* ---------------------------------------------------------------- 知乎 */

/** "excited-vczh", "https://www.zhihu.com/people/excited-vczh/answers" → "excited-vczh". */
export function zhihuUrlToken(p: PlatformLike): string | null {
  const fromUrl = p.profileUrl.match(/zhihu\.com\/(?:people|org)\/([A-Za-z0-9_.-]+)/)?.[1];
  const fromHandle = p.handle.trim().match(/^@?([A-Za-z0-9_.-]{2,64})$/)?.[1];
  return fromUrl ?? fromHandle ?? null;
}

async function zhihuJson<T>(url: string): Promise<T> {
  const { status, text } = await getText(url, "application/json");
  const body = JSON.parse(text) as T & { error?: { code?: number; message?: string } };
  if (status !== 200 || body.error) throw new Error(`zhihu ${status} ${body.error?.code ?? ""} ${body.error?.message ?? ""}`.trim());
  return body;
}

/**
 * The profile page and /api/v4/members need login, but 想法 (pins) are still public:
 *   1. GET api.zhihu.com/pins/<url_token>/moments?limit=1 → data[0].target.id   (latest pin of that user)
 *   2. GET api.zhihu.com/pins/<pin id>                    → author.follower_count
 * Needs only the url_token, but the account must have posted at least one 想法.
 * A pin id can also be pinned in profileUrl (…/pin/<id>) to skip step 1.
 */
export async function fetchZhihuFollowers(p: PlatformLike): Promise<number | null> {
  const token = zhihuUrlToken(p);
  let pinId = p.profileUrl.match(/zhihu\.com\/pin\/(\d+)/)?.[1] ?? null;
  if (!pinId) {
    if (!token) return null;
    const moments = await zhihuJson<{ data?: Array<{ target?: { id?: string | number } }> }>(
      `https://api.zhihu.com/pins/${encodeURIComponent(token)}/moments?limit=1`
    );
    const id = moments.data?.[0]?.target?.id;
    if (id === undefined) return null; // no public 想法 yet
    pinId = String(id);
    await sleep(1000);
  }
  const pin = await zhihuJson<{ author?: { url_token?: string; follower_count?: number } }>(`https://api.zhihu.com/pins/${pinId}`);
  if (token && pin.author?.url_token && pin.author.url_token !== token) throw new Error(`pin ${pinId} belongs to ${pin.author.url_token}`);
  return typeof pin.author?.follower_count === "number" ? pin.author.follower_count : null;
}

/* ---------------------------------------------------------------- dispatcher */

/** Same contract as fetchFollowers in src/lib/socialSync.ts: a number, or null when this platform is not automatic. */
export async function fetchFollowersPoC(p: PlatformLike): Promise<number | null> {
  if (p.id === "x") return fetchXFollowers(p);
  if (p.id === "zhihu") return fetchZhihuFollowers(p);
  if (p.id === "xiaohongshu") return fetchXhsFollowers(p);
  // 微信公众号 has no anonymous route; see login-sketches.ts and REPORT.md.
  return null;
}
