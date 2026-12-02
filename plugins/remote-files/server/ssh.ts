import { spawn, type ChildProcess } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Files on SSH hosts, read with the daemon user's own `ssh` and a small read-only python helper
 * sent over stdin. Hosts come from an ssh_config file (default ~/.ssh/config), Includes followed.
 */

export interface SshHost {
  alias: string;
  detail: string;
}

const WINDOWS = process.platform === "win32";

function expandHome(p: string): string {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) return path.join(os.homedir(), p.slice(2));
  return p;
}

export function defaultConfigPath(): string {
  return path.join(os.homedir(), ".ssh", "config");
}

async function globFiles(pattern: string, baseDir: string): Promise<string[]> {
  let p = expandHome(pattern);
  if (!path.isAbsolute(p)) p = path.join(baseDir, p);
  if (!/[*?]/.test(path.basename(p))) return [p];
  const dir = path.dirname(p);
  const re = new RegExp(`^${path.basename(p).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`);
  try {
    return (await fs.readdir(dir)).filter((n) => re.test(n)).sort().map((n) => path.join(dir, n));
  } catch {
    return [];
  }
}

/** Every concrete `Host` alias in the config and the files it includes, in file order. */
export async function listSshHosts(configFile: string): Promise<{ hosts: SshHost[]; error: string }> {
  const hosts = new Map<string, { alias: string; hostname: string; user: string }>();
  const seen = new Set<string>();
  const sshDir = path.join(os.homedir(), ".ssh");
  let error = "";

  async function walk(file: string, depth: number) {
    if (depth > 8 || seen.has(file)) return;
    seen.add(file);
    let text: string;
    try {
      text = await fs.readFile(file, "utf8");
    } catch (err) {
      if (depth === 0) error = `读不到 SSH 配置 ${file}：${(err as Error).message}`;
      return;
    }
    let current: { alias: string; hostname: string; user: string }[] = [];
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.replace(/#.*$/, "").trim();
      const m = /^(\S+?)(?:\s*=\s*|\s+)(.*)$/.exec(line);
      if (!m) continue;
      const key = m[1]!.toLowerCase();
      const value = m[2]!.trim();
      if (key === "include") {
        for (const pattern of value.split(/\s+/)) {
          for (const f of await globFiles(pattern, sshDir)) await walk(f, depth + 1);
        }
      } else if (key === "host") {
        current = [];
        for (const alias of value.split(/\s+/)) {
          if (!alias || /[*?!]/.test(alias)) continue;
          if (!hosts.has(alias)) hosts.set(alias, { alias, hostname: "", user: "" });
          current.push(hosts.get(alias)!);
        }
      } else if (key === "match") {
        current = [];
      } else if (key === "hostname") {
        for (const h of current) h.hostname ||= value;
      } else if (key === "user") {
        for (const h of current) h.user ||= value;
      }
    }
  }

  await walk(expandHome(configFile || defaultConfigPath()), 0);
  return {
    hosts: [...hosts.values()].map((h) => ({
      alias: h.alias,
      detail: h.hostname ? `${h.user ? `${h.user}@` : ""}${h.hostname}` : "",
    })),
    error,
  };
}

function explainSshError(stderr: string, code: number | null): string {
  const lines = stderr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\*\*|post-quantum|store now, decrypt later|openssh\.com\/pq/i.test(l));
  const text = lines.join(" ").slice(0, 400);
  if (/Permission denied|keyboard-interactive|password/i.test(text)) {
    return `SSH 免密登录失败（${text}）。需要密码的主机请先在终端里登录一次，让主连接保持着。`;
  }
  if (/python3?: (command )?not found|No such file/i.test(text)) return `远端没有 python3：${text}`;
  if (/timed out|Connection refused|Could not resolve|No route to host|Network is unreachable|Connection closed/i.test(text)) {
    return `连不上这台主机（${text}）`;
  }
  return text || `ssh 退出了（退出码 ${code}）`;
}

/**
 * Read-only helper running on the SSH host: one JSON request per stdin line, one JSON reply per
 * stdout line. Requests: {id, op: "list"|"read", path, cwd?, hidden?, max?, limit?}.
 */
const HELPER = String.raw`
import base64, errno, io, json, os, re, shutil, stat, subprocess, sys, tempfile
def resolve(a):
    p = os.path.expanduser(a.get("path") or "~")
    if not os.path.isabs(p):
        p = os.path.join(os.path.expanduser(a.get("cwd") or "~"), p)
    p = os.path.normpath(p)
    if not os.path.exists(p):
        m = re.match(r"^(.*?)(?::\d+){1,2}$", p)
        if m and os.path.exists(m.group(1)):
            p = m.group(1)
    return p
def looks_binary(buf):
    n = min(len(buf), 8000)
    if not n:
        return False
    if b"\x00" in buf[:n]:
        return True
    odd = sum(1 for c in buf[:n] if c < 7 or (13 < c < 32 and c != 27))
    return odd / n > 0.1
def make_preview(p, max_dim):
    if shutil.which("sips"):
        fd, tmp = tempfile.mkstemp(suffix=".jpg")
        os.close(fd)
        try:
            cmd = ["sips"]
            info = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", p], capture_output=True, text=True, timeout=5)
            dims = [int(x) for x in re.findall(r":\s*(\d+)", info.stdout)]
            if dims and max(dims) > max_dim:
                cmd += ["-Z", str(max_dim)]
            cmd += ["-s", "format", "jpeg", "-s", "formatOptions", "78", p, "--out", tmp]
            r = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15)
            if r.returncode == 0 and os.path.exists(tmp):
                with open(tmp, "rb") as fh:
                    return fh.read(), "image/jpeg"
        except Exception:
            pass
        finally:
            try:
                os.unlink(tmp)
            except OSError:
                pass
    try:
        from PIL import Image
        with Image.open(p) as im:
            im.thumbnail((max_dim, max_dim))
            if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                rgba = im.convert("RGBA")
                bg = Image.new("RGB", rgba.size, (255, 255, 255))
                bg.paste(rgba, mask=rgba.split()[-1])
                out_im = bg
            else:
                out_im = im.convert("RGB")
            buf = io.BytesIO()
            out_im.save(buf, format="JPEG", quality=78, optimize=True)
            return buf.getvalue(), "image/jpeg"
    except Exception:
        return None, None
def do_list(a, p):
    try:
        it = list(os.scandir(p))
    except OSError as e:
        return {"ok": False, "path": p, "message": e.strerror or str(e)}
    rows = []
    for d in it:
        if not a.get("hidden") and d.name.startswith("."):
            continue
        try:
            link, isdir, isfile = d.is_symlink(), d.is_dir(), d.is_file()
        except OSError:
            link, isdir, isfile = False, False, False
        rows.append((d, "dir" if isdir else ("file" if isfile else "other"), link))
    rows.sort(key=lambda r: (r[1] != "dir", r[0].name.lower()))
    items = []
    for d, kind, link in rows[: a.get("limit", 3000)]:
        try:
            st = d.stat()
            size, mtime = st.st_size, st.st_mtime * 1000
        except OSError:
            size, mtime = 0, 0
        items.append([d.name, kind, link, size, mtime])
    return {"ok": True, "path": p, "items": items, "total": len(rows)}
def do_read(a, p):
    try:
        st = os.stat(p)
    except OSError as e:
        return {"kind": "missing" if e.errno == errno.ENOENT else "error", "path": p, "message": e.strerror or str(e)}
    meta = {"path": p, "size": st.st_size, "mtime": st.st_mtime * 1000}
    if stat.S_ISDIR(st.st_mode):
        meta["kind"] = "dir"
        return meta
    if not stat.S_ISREG(st.st_mode):
        meta["kind"] = "special"
        return meta
    is_img = bool(a.get("image"))
    max_bytes = a.get("max", 2097152)
    pdim = a.get("preview_max_dim") or 0
    pmin = a.get("preview_min_bytes") or 0
    if is_img and pdim and st.st_size > pmin:
        pdata, pmime = make_preview(p, int(pdim))
        if pdata and len(pdata) <= max_bytes and (st.st_size > max_bytes or len(pdata) < st.st_size * 0.85):
            meta.update({
                "kind": "file",
                "data": base64.b64encode(pdata).decode("ascii"),
                "mime": pmime,
                "preview": True,
                "preview_size": len(pdata),
            })
            return meta
    if is_img and st.st_size > max_bytes:
        meta["kind"] = "oversize"
        return meta
    try:
        with open(p, "rb") as fh:
            if not is_img:
                head = fh.read(min(st.st_size, 8192))
                if looks_binary(head):
                    meta["kind"] = "binary"
                    return meta
                want = min(st.st_size, max_bytes)
                data = head + fh.read(want - len(head)) if want > len(head) else head
            else:
                data = fh.read(min(st.st_size, max_bytes))
    except OSError as e:
        meta.update({"kind": "error", "message": e.strerror or str(e)})
        return meta
    meta.update({"kind": "file", "data": base64.b64encode(data).decode("ascii")})
    return meta
sys.stdout.write(json.dumps({"id": 0, "ready": True}) + "\n")
sys.stdout.flush()
for line in sys.stdin:
    rid = None
    try:
        a = json.loads(line)
        rid = a.get("id")
        p = resolve(a)
        res = do_list(a, p) if a.get("op") == "list" else do_read(a, p)
    except Exception as e:
        res = {"ok": False, "kind": "error", "message": str(e)}
    res["id"] = rid
    sys.stdout.write(json.dumps(res) + "\n")
    sys.stdout.flush()
`;

// Kept under Paseo's 30 s plugin RPC timeout so timeouts return a clean structured error.
const REQUEST_TIMEOUT_MS = 25_000;
const IDLE_MS = 10 * 60_000;

interface Pending {
  resolve(value: Record<string, unknown>): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

/** One long-lived `ssh -C host python3` per host: ~5 s to connect once, then well under a second. */
class Session {
  private child: ChildProcess;
  private chunks: string[] = [];
  private stderr = "";
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private idle: ReturnType<typeof setTimeout> | null = null;
  closed = false;

  constructor(
    private readonly key: string,
    configArgs: string[],
    alias: string,
  ) {
    const code = Buffer.from(HELPER, "utf8").toString("base64");
    const py = (bin: string) => `${bin} -u -c "import base64;exec(base64.b64decode('${code}'))"`;
    const remote = `command -v python3 >/dev/null 2>&1 && exec ${py("python3")} || exec ${py("python")}`;
    const args = [...configArgs, "-C", "-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "ServerAliveInterval=20", "-o", "LogLevel=ERROR", alias, remote];
    // Win32-OpenSSH does its stdio with overlapped I/O; plain pipes stall it.
    const pipe = WINDOWS ? "overlapped" : "pipe";
    this.child = spawn("ssh", args, { stdio: [pipe, pipe, pipe], windowsHide: true });
    this.child.stdout!.setEncoding("utf8");
    this.child.stdout!.on("data", (chunk: string) => this.onData(chunk));
    this.child.stderr!.on("data", (b: Buffer) => {
      this.stderr = (this.stderr + b.toString("utf8")).slice(-4000);
    });
    this.child.stdin!.on("error", () => {});
    this.child.on("error", (err) => this.close(err.message));
    this.child.on("close", (exit) => this.close(explainSshError(this.stderr, exit)));
    this.touch();
    console.log(`[remote-files] ssh session open: ${alias}`);
  }

  private handleLine(line: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return; // login banners and the like
    }
    const id = typeof msg.id === "number" ? msg.id : -1;
    const waiter = this.pending.get(id);
    if (!waiter) return;
    this.pending.delete(id);
    clearTimeout(waiter.timer);
    waiter.resolve(msg);
  }

  private onData(chunk: string) {
    let start = 0;
    let nl: number;
    while ((nl = chunk.indexOf("\n", start)) >= 0) {
      const part = chunk.slice(start, nl);
      const line = this.chunks.length ? (this.chunks.push(part), this.chunks.join("")) : part;
      this.chunks.length = 0;
      start = nl + 1;
      this.handleLine(line);
    }
    if (start < chunk.length) this.chunks.push(start === 0 ? chunk : chunk.slice(start));
  }

  private touch() {
    if (this.idle) clearTimeout(this.idle);
    this.idle = setTimeout(() => this.close("idle"), IDLE_MS);
  }

  request(body: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (this.closed) return Promise.reject(new Error("ssh 会话已关闭"));
    this.touch();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`ssh 超过 ${REQUEST_TIMEOUT_MS / 1000} 秒没有返回${this.stderr ? `：${explainSshError(this.stderr, null)}` : ""}`));
        this.close("timeout");
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      this.child.stdin!.write(`${JSON.stringify({ ...body, id })}\n`);
    });
  }

  close(reason: string) {
    if (this.closed) return;
    this.closed = true;
    console.log(`[remote-files] ssh session closed: ${this.key.split("\n")[1]} (${reason.slice(0, 200)})`);
    if (this.idle) clearTimeout(this.idle);
    sessions.delete(this.key);
    for (const [, waiter] of this.pending) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error(reason));
    }
    this.pending.clear();
    try {
      this.child.kill();
    } catch {
      // already gone
    }
  }
}

const sessions = new Map<string, Session>();

export function closeAllSessions() {
  for (const session of [...sessions.values()]) session.close("plugin stopped");
}

export async function runHelper(input: {
  configFile: string;
  alias: string;
  op: "list" | "read";
  path: string;
  cwd?: string;
  hidden?: boolean;
  max?: number;
  limit?: number;
  image?: boolean;
  preview_max_dim?: number;
  preview_min_bytes?: number;
}): Promise<Record<string, unknown>> {
  if (!/^[A-Za-z0-9][A-Za-z0-9._@-]*$/.test(input.alias)) throw new Error(`不认识的主机名：${input.alias}`);
  const configFile = input.configFile.trim() ? expandHome(input.configFile.trim()) : "";
  const key = `${configFile}\n${input.alias}`;
  let session = sessions.get(key);
  if (!session || session.closed) {
    session = new Session(key, configFile ? ["-F", configFile] : [], input.alias);
    sessions.set(key, session);
  }
  const { configFile: _c, alias: _a, ...body } = input;
  return session.request(body);
}
