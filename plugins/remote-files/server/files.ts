import { execFile } from "node:child_process";
import { promises as fs, type Dirent, type Stats } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Entry, ReadResult } from "../shared/contracts";
import { runHelper } from "./ssh";

const execFileAsync = promisify(execFile);

/** Text larger than this is cut; the viewer says so. */
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
/** Images up to this size are sent inline as a data URI. */
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
/** Preview downscaling for faster viewing over SSH / relay links. */
const PREVIEW_MAX_DIM = 1600;
const REMOTE_PREVIEW_MIN_BYTES = 200 * 1024;
const LOCAL_PREVIEW_MIN_BYTES = 600 * 1024;
const PREVIEWABLE_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "bmp"]);
/** A folder listing stops after this many entries (folders first, by name). */
const MAX_ENTRIES = 3000;

const IMAGE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  ico: "image/x-icon",
  svg: "image/svg+xml",
  avif: "image/avif",
};

const message = (err: unknown) => {
  if (err && typeof err === "object" && "code" in err) {
    const code = String((err as { code: unknown }).code);
    if (code === "ENOENT") return "路径不存在";
    if (code === "EACCES" || code === "EPERM") return "没有权限读取";
    if (code === "ENOTDIR") return "不是文件夹";
  }
  return err instanceof Error ? err.message : String(err);
};

/** Accepts absolute, `~`, `file://` and workspace-relative paths, and Windows forms on Windows. */
export function resolveInputPath(raw: string, cwd?: string): string {
  let p = raw.trim().replace(/^["'`]+|["'`]+$/g, "");
  if (/^file:\/\//i.test(p)) {
    try {
      p = fileURLToPath(p);
    } catch {
      p = decodeURIComponent(p.replace(/^file:\/\//i, ""));
    }
  }
  const home = os.homedir();
  if (p === "~") p = home;
  else if (p.startsWith("~/") || p.startsWith("~\\")) p = path.join(home, p.slice(2));
  if (!path.isAbsolute(p)) {
    const base = cwd && path.isAbsolute(cwd) ? cwd : home;
    p = path.resolve(base, p || ".");
  }
  return path.normalize(p);
}

function parentOf(p: string): string | null {
  const parent = path.dirname(p);
  return parent === p ? null : parent;
}

async function statOrNull(p: string): Promise<Stats | null> {
  try {
    return await fs.stat(p);
  } catch {
    return null;
  }
}

/**
 * `foo.ts:12` where `foo.ts` exists: the caller meant a line. Checked first, because on NTFS
 * `foo.ts:12` also names an alternate data stream and would "exist".
 */
async function existingPath(p: string): Promise<string> {
  const m = /^(.*?[^:\\/])((?::\d+){1,2})$/.exec(p);
  if (m?.[1] && !/^[A-Za-z]$/.test(m[1]) && (await statOrNull(m[1]))?.isFile()) return m[1];
  return p;
}

export async function listDirectory(input: { path: string; cwd?: string; hidden?: boolean }) {
  const dir = await existingPath(resolveInputPath(input.path, input.cwd));
  const base = { path: dir, parent: parentOf(dir), entries: [] as Entry[], total: 0, truncated: false };
  let dirents: Dirent[];
  try {
    dirents = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    return { ...base, ok: false, message: message(err) };
  }
  const visible = input.hidden ? dirents : dirents.filter((d) => !d.name.startsWith("."));
  // Symlinks sort by what they point to, so a linked folder sits with the folders.
  const kinds = await Promise.all(
    visible.map(async (d): Promise<{ d: Dirent; kind: Entry["kind"] }> => {
      if (d.isDirectory()) return { d, kind: "dir" };
      if (d.isFile()) return { d, kind: "file" };
      if (d.isSymbolicLink()) {
        const target = await statOrNull(path.join(dir, d.name));
        return { d, kind: target?.isDirectory() ? "dir" : target?.isFile() ? "file" : "other" };
      }
      return { d, kind: "other" };
    }),
  );
  kinds.sort((a, b) => {
    if ((a.kind === "dir") !== (b.kind === "dir")) return a.kind === "dir" ? -1 : 1;
    return a.d.name.localeCompare(b.d.name, undefined, { numeric: true, sensitivity: "base" });
  });
  const shown = kinds.slice(0, MAX_ENTRIES);
  const entries = await Promise.all(
    shown.map(async ({ d, kind }): Promise<Entry> => {
      const full = path.join(dir, d.name);
      const st = await statOrNull(full);
      return {
        name: d.name,
        path: full,
        kind,
        link: d.isSymbolicLink(),
        size: st?.size ?? 0,
        mtimeMs: st?.mtimeMs ?? 0,
      };
    }),
  );
  return {
    ...base,
    ok: true,
    entries,
    total: kinds.length,
    truncated: kinds.length > shown.length,
    message: "",
  };
}

function looksBinary(buf: Buffer): boolean {
  const n = Math.min(buf.length, 8000);
  let odd = 0;
  for (let i = 0; i < n; i++) {
    const c = buf[i]!;
    if (c === 0) return true;
    if (c < 7 || (c > 13 && c < 32 && c !== 27)) odd++;
  }
  return n > 0 && odd / n > 0.1;
}

function imageMime(p: string): string | undefined {
  return IMAGE_TYPES[path.extname(p).slice(1).toLowerCase()];
}

function isPreviewableImage(p: string): boolean {
  return PREVIEWABLE_IMAGE_EXTS.has(path.extname(p).slice(1).toLowerCase());
}

/** Fast macOS image downscaling via built-in `sips` (also avoids shipping multi-MB PNGs over relay). */
async function localDarwinPreview(p: string, maxDim: number): Promise<Buffer | null> {
  if (process.platform !== "darwin") return null;
  const tmp = path.join(os.tmpdir(), `rf-prev-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
  try {
    const args: string[] = [];
    try {
      const { stdout } = await execFileAsync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", p], { timeout: 5_000 });
      const dims = [...stdout.matchAll(/:\s*(\d+)/g)].map((m) => Number(m[1]));
      if (dims.length && Math.max(...dims) > maxDim) args.push("-Z", String(maxDim));
    } catch {
      args.push("-Z", String(maxDim));
    }
    args.push("-s", "format", "jpeg", "-s", "formatOptions", "78", p, "--out", tmp);
    await execFileAsync("sips", args, { timeout: 15_000 });
    return await fs.readFile(tmp);
  } catch {
    return null;
  } finally {
    await fs.unlink(tmp).catch(() => {});
  }
}

/** Text, image or binary, from the first bytes of a file. */
function classify(meta: ReadResult, bytes: Buffer, mime: string | undefined): ReadResult {
  if (mime) return { ...meta, kind: "image", dataUri: `data:${mime};base64,${bytes.toString("base64")}` };
  if (looksBinary(bytes)) return { ...meta, kind: "binary", message: "二进制文件" };
  let text = bytes.toString("utf8");
  const truncated = meta.size > bytes.length;
  // A cut in the middle of a multi-byte character leaves a replacement mark at the end.
  if (truncated) text = text.replace(/\uFFFD+$/, "");
  return { ...meta, kind: "text", text, truncated };
}

function emptyResult(p: string, parent: string | null): ReadResult {
  return { path: p, parent, kind: "error", size: 0, mtimeMs: 0, text: "", dataUri: "", truncated: false, message: "" };
}

export async function readPath(input: { path: string; cwd?: string; full?: boolean }): Promise<ReadResult> {
  const p = await existingPath(resolveInputPath(input.path, input.cwd));
  const empty = emptyResult(p, parentOf(p));
  let st: Stats;
  try {
    st = await fs.stat(p);
  } catch (err) {
    const missing = (err as { code?: string }).code === "ENOENT";
    return { ...empty, kind: missing ? "missing" : "error", message: message(err) };
  }
  const meta = { ...empty, size: st.size, mtimeMs: st.mtimeMs };
  if (st.isDirectory()) return { ...meta, kind: "dir" };
  if (!st.isFile()) return { ...meta, kind: "binary", message: "不是普通文件" };

  const mime = imageMime(p);
  if (mime && !input.full && isPreviewableImage(p) && st.size > LOCAL_PREVIEW_MIN_BYTES) {
    const pbuf = await localDarwinPreview(p, PREVIEW_MAX_DIM);
    if (pbuf && pbuf.length <= MAX_IMAGE_BYTES && (st.size > MAX_IMAGE_BYTES || pbuf.length < st.size * 0.85)) {
      return {
        ...meta,
        kind: "image",
        dataUri: `data:image/jpeg;base64,${pbuf.toString("base64")}`,
        preview: true,
        previewSize: pbuf.length,
      };
    }
  }
  if (mime && st.size > MAX_IMAGE_BYTES) {
    return { ...meta, kind: "binary", message: `图片 ${Math.round(st.size / 1048576)} MB，超过 12 MB 不预览` };
  }
  try {
    const handle = await fs.open(p, "r");
    try {
      const want = Math.min(st.size, mime ? MAX_IMAGE_BYTES : MAX_TEXT_BYTES);
      const buf = Buffer.alloc(want);
      const { bytesRead } = await handle.read(buf, 0, want, 0);
      return classify(meta, buf.subarray(0, bytesRead), mime);
    } finally {
      await handle.close();
    }
  } catch (err) {
    return { ...meta, kind: "error", message: message(err) };
  }
}

/** Parent of a POSIX path on an SSH host. */
function remoteParent(p: string): string | null {
  if (!p || p === "/") return null;
  const i = p.replace(/\/+$/, "").lastIndexOf("/");
  return i <= 0 ? "/" : p.slice(0, i);
}

export async function remoteList(input: { configFile: string; host: string; path: string; cwd?: string; hidden?: boolean }) {
  const base = { path: input.path, parent: null as string | null, entries: [] as Entry[], total: 0, truncated: false };
  try {
    const r = await runHelper({ configFile: input.configFile, alias: input.host, op: "list", path: input.path, cwd: input.cwd, hidden: input.hidden, limit: MAX_ENTRIES });
    const dir = typeof r.path === "string" ? r.path : input.path;
    if (!r.ok) return { ...base, path: dir, parent: remoteParent(dir), ok: false, message: String(r.message ?? "列目录失败") };
    const items = (r.items as [string, Entry["kind"], boolean, number, number][]) ?? [];
    const entries = items.map(([name, kind, link, size, mtimeMs]) => ({
      name,
      path: dir === "/" ? `/${name}` : `${dir}/${name}`,
      kind,
      link,
      size,
      mtimeMs,
    }));
    const total = Number(r.total ?? entries.length);
    return { ...base, ok: true, path: dir, parent: remoteParent(dir), entries, total, truncated: total > entries.length, message: "" };
  } catch (err) {
    return { ...base, ok: false, message: message(err) };
  }
}

export async function remoteRead(input: { configFile: string; host: string; path: string; cwd?: string; full?: boolean }): Promise<ReadResult> {
  const cleanPath = input.path.replace(/(?::\d+){1,2}$/, "");
  const mime = imageMime(cleanPath);
  const wantPreview = Boolean(mime && !input.full && isPreviewableImage(cleanPath));
  let r: Record<string, unknown>;
  try {
    r = await runHelper({
      configFile: input.configFile,
      alias: input.host,
      op: "read",
      path: input.path,
      cwd: input.cwd,
      max: mime ? MAX_IMAGE_BYTES : MAX_TEXT_BYTES,
      image: Boolean(mime),
      ...(wantPreview ? { preview_max_dim: PREVIEW_MAX_DIM, preview_min_bytes: REMOTE_PREVIEW_MIN_BYTES } : {}),
    });
  } catch (err) {
    return { ...emptyResult(input.path, null), kind: "error", message: message(err) };
  }
  const p = typeof r.path === "string" ? r.path : input.path;
  const meta: ReadResult = { ...emptyResult(p, remoteParent(p)), size: Number(r.size ?? 0), mtimeMs: Number(r.mtime ?? 0) };
  switch (r.kind) {
    case "dir":
      return { ...meta, kind: "dir" };
    case "missing":
      return { ...meta, kind: "missing", message: String(r.message ?? "路径不存在") };
    case "special":
      return { ...meta, kind: "binary", message: "不是普通文件" };
    case "binary":
      return { ...meta, kind: "binary", message: "二进制文件" };
    case "oversize":
      return { ...meta, kind: "binary", message: `图片 ${Math.round(meta.size / 1048576)} MB，超过 12 MB 不预览` };
    case "file": {
      const resolvedMime = imageMime(p);
      if (resolvedMime) {
        if (!r.preview && meta.size > MAX_IMAGE_BYTES) {
          return { ...meta, kind: "binary", message: `图片 ${Math.round(meta.size / 1048576)} MB，超过 12 MB 不预览` };
        }
        const outMime = typeof r.mime === "string" && r.mime ? r.mime : resolvedMime;
        return {
          ...meta,
          kind: "image",
          dataUri: `data:${outMime};base64,${String(r.data ?? "")}`,
          preview: Boolean(r.preview),
          previewSize: typeof r.preview_size === "number" ? r.preview_size : undefined,
        };
      }
      return classify(meta, Buffer.from(String(r.data ?? ""), "base64"), undefined);
    }
    default:
      return { ...meta, kind: "error", message: String(r.message ?? "读取失败") };
  }
}

/** The daemon's own server ID, so a client can tell which host a chat belongs to. */
export async function readServerId(): Promise<string> {
  const home = process.env.PASEO_HOME?.trim() || path.join(os.homedir(), ".paseo");
  try {
    return (await fs.readFile(path.join(home, "server-id"), "utf8")).trim();
  } catch {
    return "";
  }
}
