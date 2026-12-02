/** Talks to the Haoceanlab web app with its passcode session; the passcode never leaves the daemon. */
export interface Connection {
  baseUrl: string;
  passcode: string;
}

let session: { key: string; cookie: string } | null = null;

function timeoutSignal(ms: number): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  (timer as { unref?: () => void }).unref?.();
  return controller.signal;
}

function normalize(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, "");
}

function explain(err: unknown, baseUrl: string): string {
  const text = String((err as { cause?: unknown })?.cause ?? err);
  if (/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|fetch failed|abort/i.test(text)) {
    return `连不上 ${baseUrl}：Mac 可能睡眠了、Tailscale 没连上，或工作台服务没在跑`;
  }
  return text.slice(0, 200);
}

async function login(conn: Connection): Promise<string> {
  const base = normalize(conn.baseUrl);
  const res = await fetch(`${base}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: conn.passcode }),
    signal: timeoutSignal(10_000),
  });
  if (res.status === 401) throw new Error("口令不对，去 设置 › Plugins › Haoceanlab 改一下");
  if (!res.ok) throw new Error(`登录失败（HTTP ${res.status}）`);
  const raw =
    (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ??
    [res.headers.get("set-cookie") ?? ""];
  const cookie = raw.map((c) => c.split(";")[0]).filter((c) => c.startsWith("haoceanlab_session=")).join("; ");
  return cookie; // empty when the server has no passcode configured
}

/** Calls the web app; logs in on first use and once more if the session expired. */
export async function call<T>(
  conn: Connection,
  path: string,
  init: { method?: "GET" | "POST" | "PATCH"; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  const base = normalize(conn.baseUrl);
  if (!base) throw new Error("还没填工作台地址，去 设置 › Plugins › Haoceanlab");
  const key = `${base}\n${conn.passcode}`;
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!session || session.key !== key) session = { key, cookie: await login(conn) };
      const res = await fetch(`${base}${path}`, {
        method: init.method ?? "GET",
        headers: {
          ...(session.cookie ? { Cookie: session.cookie } : {}),
          ...(init.body ? { "Content-Type": "application/json" } : {}),
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: timeoutSignal(init.timeoutMs ?? 15_000),
      });
      if (res.status === 401 && attempt === 0) {
        session = null;
        continue;
      }
      const data = (await res.json().catch(() => null)) as T | null;
      if (data === null) throw new Error(`工作台返回了无法解析的内容（HTTP ${res.status}）`);
      return data;
    }
    throw new Error("登录后仍被拒绝，检查口令");
  } catch (err) {
    throw new Error(explain(err, base));
  }
}
