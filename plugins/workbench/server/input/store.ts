import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Everything is dated in Beijing time, whatever the machine's clock says. */
const TZ = "Asia/Shanghai";

export function cnDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Minutes since Beijing midnight. */
export function cnMinutes(d: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

export function cnWeekday(d: Date = new Date()): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 86_400_000);
}

export function parseHm(hm: string, fallback: number): number {
  const m = hm.match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
}

export function resolveFolder(folder: string): string {
  const raw = folder.trim() || path.join(os.homedir(), "haoceanlab-input");
  return raw.startsWith("~") ? path.join(os.homedir(), raw.slice(1)) : raw;
}

export function hashId(...parts: string[]): string {
  return crypto.createHash("sha1").update(parts.join("\n")).digest("hex").slice(0, 16);
}

/** JSON files under <folder>/data, written atomically so a crash never leaves half a file. */
export class Store {
  readonly dataDir: string;

  constructor(readonly folder: string) {
    this.dataDir = path.join(folder, "data");
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  read<T>(name: string, fallback: () => T): T {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.dataDir, `${name}.json`), "utf-8")) as T;
    } catch {
      return fallback();
    }
  }

  write<T>(name: string, data: T): void {
    const file = path.join(this.dataDir, `${name}.json`);
    const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
    fs.renameSync(tmp, file);
  }

  update<T>(name: string, fallback: () => T, recipe: (prev: T) => T): T {
    const next = recipe(this.read(name, fallback));
    this.write(name, next);
    return next;
  }
}
