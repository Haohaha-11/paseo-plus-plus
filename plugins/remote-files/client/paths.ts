/** A path the user or a chat link points at, with the line it names, if any. */
export interface PathTarget {
  path: string;
  line?: number;
  /** SSH alias from the Paseo host's ssh_config; missing means the Paseo host itself. */
  host?: string;
}

/** `gpu-node:/data/x` and `devbox:~/y`, scp style. A one-letter prefix is a Windows drive. */
const SSH_PREFIX = /^([A-Za-z0-9][A-Za-z0-9._@-]*[A-Za-z0-9._-]):(?=~|\/(?!\/))/;

export function formatTarget(t: PathTarget | null | undefined, withLine = true): string {
  if (!t) return "";
  const line = withLine && t.line ? `:${t.line}` : "";
  return `${t.host ? `${t.host}:` : ""}${t.path}${line}`;
}

const SCHEME = /^([a-z][a-z0-9+.-]*):/i;

/** Splits `src/a.ts:12:3`, `a.ts#L12`, `file:///x` and quoted forms into a path and a line. */
export function parsePathTarget(raw: string): PathTarget | null {
  let s = raw.trim().replace(/^["'`<(]+|["'`>),.;，。；]+$/g, "");
  if (!s) return null;
  const ssh = SSH_PREFIX.exec(s);
  if (ssh?.[1] && ssh[1].toLowerCase() !== "file") {
    const rest = parsePathTarget(s.slice(ssh[0].length));
    return rest ? { ...rest, host: ssh[1] } : null;
  }
  const scheme = SCHEME.exec(s)?.[1]?.toLowerCase();
  if (scheme && scheme.length > 1 && scheme !== "file") return null; // http:, vscode:, mailto: …
  let line: number | undefined;
  const hash = /#L(\d+)(?:-L?\d+)?$/.exec(s);
  if (hash) {
    line = Number(hash[1]);
    s = s.slice(0, hash.index);
  }
  const suffix = /:(\d+)(?::\d+)?(?:-\d+(?::\d+)?)?$/.exec(s);
  // Keep `C:` of a bare Windows drive; strip only a trailing line suffix.
  if (suffix && suffix.index > 1) {
    line = line ?? Number(suffix[1]);
    s = s.slice(0, suffix.index);
  }
  if (/^file:\/\//i.test(s)) {
    try {
      s = decodeURIComponent(s.replace(/^file:\/\/(localhost)?/i, ""));
    } catch {
      s = s.replace(/^file:\/\//i, "");
    }
    // file:///C:/x → C:/x
    if (/^\/[A-Za-z]:[\\/]/.test(s)) s = s.slice(1);
  }
  if (!s) return null;
  return line && line > 0 ? { path: s, line } : { path: s };
}

export function isAbsoluteLike(p: string): boolean {
  return p.startsWith("/") || p === "~" || p.startsWith("~/") || /^[A-Za-z]:[\\/]/.test(p) || p.startsWith("\\\\");
}

/** Whether a link target reads as a file system path rather than a word or a URL. */
export function looksLikePath(p: string): boolean {
  if (isAbsoluteLike(p)) return true;
  if (p.startsWith("./") || p.startsWith("../")) return true;
  return /[\\/]/.test(p) || /\.[A-Za-z0-9]{1,8}$/.test(p);
}

/** Whether `p` is `root` or lies under it, compared as plain strings. */
export function isInside(p: string, root: string): boolean {
  if (!root) return false;
  const norm = (s: string) => s.replace(/\\/g, "/").replace(/\/+$/, "");
  const a = norm(p);
  const b = norm(root);
  return a === b || a.startsWith(`${b}/`);
}

export function basename(p: string): string {
  const parts = p.replace(/[\\/]+$/, "").split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

export function formatTime(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const MARKDOWN = new Set(["md", "markdown", "mdx"]);
export function isMarkdown(p: string): boolean {
  const m = /\.([A-Za-z0-9]+)$/.exec(p);
  return !!m && MARKDOWN.has(m[1]!.toLowerCase());
}

/** `vscode://vscode-remote/ssh-remote+alias/abs/path:line` (Cursor uses its own scheme). */
export function remoteEditorUrl(input: {
  editor: "vscode" | "cursor";
  sshAlias: string;
  path: string;
  line?: number;
}): string {
  const scheme = input.editor === "cursor" ? "cursor" : "vscode";
  const forward = input.path.replace(/\\/g, "/");
  if (!input.sshAlias) {
    // Same computer: open the file directly.
    return `${scheme}://file/${encodeURI(forward.replace(/^\/+/, ""))}${input.line ? `:${input.line}` : ""}`;
  }
  const abs = forward.startsWith("/") ? forward : `/${forward}`;
  const encoded = abs
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  const line = input.line ? `:${input.line}` : "";
  return `${scheme}://vscode-remote/ssh-remote+${encodeURIComponent(input.sshAlias)}${encoded}${line}`;
}
