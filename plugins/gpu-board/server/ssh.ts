import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface SshRunOptions {
  target: string;
  port?: number;
  identityFile?: string;
  knownHostsFile?: string;
  strictHostKeyChecking?: "yes" | "accept-new" | "no";
  connectTimeoutSec?: number;
  timeoutMs?: number;
  remoteCommand: string;
  stdin?: string;
}

export interface SshRunResult {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  elapsedMs: number;
  error: string;
}

export function resolveHomePath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed) return "";
  if (trimmed === "~") return os.homedir();
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

export function defaultIdentityFile(): string {
  const candidate = path.join(os.homedir(), ".ssh", "id_ed25519");
  return fs.existsSync(candidate) ? candidate : "";
}

/** Strip common token/password flags from process command previews before showing in UI. */
export function sanitizeCommandPreview(raw: string): string {
  return raw
    .replace(/(--?[A-Za-z0-9_.-]*(?:token|password|passwd|secret|key)\s*[= ]\s*)([^\s'"]+)/gi, "$1***")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

export function runSsh(opts: SshRunOptions): Promise<SshRunResult> {
  const started = Date.now();
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const connectTimeoutSec = opts.connectTimeoutSec ?? 8;

  const args: string[] = [
    "-o",
    "BatchMode=yes",
    "-o",
    `ConnectTimeout=${connectTimeoutSec}`,
    "-o",
    "ClearAllForwardings=yes",
    "-o",
    "NumberOfPasswordPrompts=0",
  ];

  if (opts.port && opts.port > 0) {
    args.push("-p", String(opts.port));
  }

  const identity = resolveHomePath(opts.identityFile ?? "");
  if (identity) {
    args.push("-i", identity, "-o", "IdentitiesOnly=yes");
  }

  const knownHosts = resolveHomePath(opts.knownHostsFile ?? "");
  if (knownHosts) {
    args.push("-o", `UserKnownHostsFile=${knownHosts}`);
  }

  if (opts.strictHostKeyChecking) {
    args.push("-o", `StrictHostKeyChecking=${opts.strictHostKeyChecking}`);
  }

  args.push(opts.target, opts.remoteCommand);

  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const child = spawn("ssh", args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    const finish = (exitCode: number | null, errMsg?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const elapsedMs = Date.now() - started;
      const ok = !timedOut && !errMsg && exitCode === 0;
      const cleanErr =
        errMsg ||
        (timedOut
          ? `SSH 超时（>${Math.round(timeoutMs / 1000)}s）`
          : exitCode !== 0
            ? stderr.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(" | ") || `SSH 退出码 ${exitCode}`
            : "");
      resolve({
        ok,
        exitCode,
        stdout,
        stderr,
        timedOut,
        elapsedMs,
        error: cleanErr,
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {
        // ignore kill race
      }
      finish(null);
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      finish(null, `无法启动 ssh：${err.message}`);
    });
    child.on("close", (code) => {
      finish(code);
    });

    if (opts.stdin !== undefined) {
      // Force LF so Linux bash/python never chokes on Windows CRLF.
      child.stdin.write(opts.stdin.replace(/\r\n/g, "\n"), "utf8");
    }
    child.stdin.end();
  });
}
