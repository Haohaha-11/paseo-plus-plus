import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** lark-cli lives in a user-local Node prefix, which a background server may not have on PATH. */
export function larkCliBin(): string {
  const candidates = [
    process.env.LARK_CLI_BIN,
    path.join(os.homedir(), ".local/node/bin/lark-cli"),
    "/opt/homebrew/bin/lark-cli",
    "/usr/local/bin/lark-cli",
  ].filter(Boolean) as string[];
  return candidates.find((p) => fs.existsSync(p)) ?? "lark-cli";
}

/** Runs lark-cli and parses its JSON reply; throws with Feishu's own message when it fails. */
export async function larkJson<T>(args: string[], timeoutMs = 60_000): Promise<T> {
  const bin = larkCliBin();
  try {
    const { stdout } = await execFileAsync(bin, args, {
      timeout: timeoutMs,
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, PATH: `${path.dirname(bin)}:${process.env.PATH ?? ""}` },
    });
    return JSON.parse(stdout) as T;
  } catch (err) {
    const raw = err as { stdout?: string; message?: string };
    let message = raw.message ?? String(err);
    try {
      const body = JSON.parse(raw.stdout ?? "") as { error?: { message?: string } };
      if (body.error?.message) message = body.error.message;
    } catch {
      /* stdout was not JSON */
    }
    if (/scope|auth|token|login/i.test(message)) {
      message = `飞书授权失效或缺权限，需要在 Mac 上重新运行 lark-cli auth login（${message.slice(0, 120)}）`;
    }
    throw new Error(message.slice(0, 300));
  }
}
