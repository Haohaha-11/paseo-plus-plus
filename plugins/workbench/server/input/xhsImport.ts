/**
 * 小红书 favourites → reading log. The read-only userscript (research/input-xhs/xhs-fav-capture.user.js)
 * exports haoceanlab-xhs-favs-*.json into Downloads; this merges such a file. Ported from
 * research/input-xhs/to-reading.mjs.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ReadingEntry } from "./reading";

const MAX_TAGS = 8;
const FAV_TAG = "收藏";
const hashId = (...parts: string[]) => crypto.createHash("sha1").update(parts.join("\n")).digest("hex").slice(0, 16);

interface FavNote {
  noteId: string;
  xsecToken?: string;
  title?: string;
  type?: string;
  author?: string;
  cover?: string;
  boards?: string[];
  url: string;
}
interface FavExport {
  kind: string;
  version: number;
  boards?: Array<{ id: string; name: string }>;
  notes: FavNote[];
}

/** Note id from any 小红书 link we may have stored. */
export function noteIdFromUrl(url: string): string {
  if (!url) return "";
  let s = url;
  for (let i = 0; i < 3; i += 1) {
    try {
      const d = decodeURIComponent(s);
      if (d === s) break;
      s = d;
    } catch {
      break;
    }
  }
  const m = s.match(/\/(?:explore|discovery\/item|user\/profile\/[0-9a-z]+)\/([0-9a-f]{24})(?=[/?#&]|$)/i);
  return m ? m[1].toLowerCase() : "";
}

/** 专辑 names become tags; the tag box splits on commas, spaces and '#', so those are removed. */
function boardTag(name: string) {
  return String(name || "").replace(/[,，\s#]+/g, "").slice(0, 20);
}

function tagsFor(note: FavNote, boards: Map<string, { name: string }>) {
  const names = (note.boards ?? []).map((id) => boardTag(boards.get(id)?.name ?? "")).filter(Boolean);
  return [...new Set([FAV_TAG, ...names])].slice(0, MAX_TAGS);
}

export function mergeFavs(entries: ReadingEntry[], payload: FavExport, now: string, today: string) {
  if (!payload || payload.kind !== "haoceanlab.xhs-favs" || payload.version !== 1 || !Array.isArray(payload.notes)) {
    throw new Error("不是小红书收藏导出文件");
  }
  const boards = new Map((payload.boards ?? []).map((b) => [b.id, b]));
  const byNote = new Map<string, number>();
  entries.forEach((e, i) => {
    if (e.platform !== "xhs") return;
    const id = noteIdFromUrl(e.url);
    if (id && !byNote.has(id)) byNote.set(id, i);
  });
  const next = [...entries];
  const fresh: ReadingEntry[] = [];
  let updated = 0;
  for (const note of payload.notes) {
    if (!/^[0-9a-f]{24}$/i.test(note.noteId || "")) continue;
    const key = note.noteId.toLowerCase();
    const at = byNote.get(key);
    if (at === undefined) {
      fresh.push({
        id: hashId("xhs-fav", key),
        platform: "xhs",
        url: note.url,
        title: (note.title || "").slice(0, 200) || `（无标题）${note.author ? ` · ${note.author}` : ""}`,
        author: (note.author || "").slice(0, 60),
        summary: note.type === "video" ? "视频笔记" : "",
        image: note.cover || "",
        takeaway: "",
        status: "待读",
        tags: tagsFor(note, boards),
        date: today,
        createdAt: now,
        source: "xhs-fav",
      });
      byNote.set(key, -1);
      continue;
    }
    if (at < 0) continue;
    const prev = next[at];
    const merged: ReadingEntry = {
      ...prev,
      url: noteIdFromUrl(prev.url) && /xsec_token=/.test(prev.url) ? prev.url : note.url,
      title: prev.title || note.title || "",
      author: prev.author || note.author || "",
      image: prev.image || note.cover || "",
      tags: [...new Set([...(prev.tags ?? []), ...tagsFor(note, boards)])].slice(0, MAX_TAGS),
    };
    if (JSON.stringify(merged) !== JSON.stringify(prev)) {
      next[at] = merged;
      updated += 1;
    }
  }
  return { entries: [...fresh, ...next], added: fresh.length, updated };
}

/** Newest haoceanlab-xhs-favs-*.json in the user's Downloads folder, or null. */
export function latestFavExport(): { file: string; payload: FavExport } | null {
  const dir = path.join(os.homedir(), "Downloads");
  let files: string[] = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /^haoceanlab-xhs-favs-.*\.json$/i.test(f));
  } catch {
    return null;
  }
  if (!files.length) return null;
  const newest = files.map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t)[0].f;
  const file = path.join(dir, newest);
  return { file, payload: JSON.parse(fs.readFileSync(file, "utf-8")) as FavExport };
}
