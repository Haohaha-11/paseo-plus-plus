import type { FeishuDiaryDay, FeishuDiaryStore } from "./types";

/** Matches day headings: "### 11.28", "## 11.20 ", "## 2026-02-07 · 雁过留痕". */
const DAY_HEADING =
  /^#{2,3}\s+(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\.(\d{1,2}))(?:\s*[·•|-]\s*(.+?))?\s*$/;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** "11.28" carries no year: take the most recent such date on or before `today`. */
function inferYear(month: number, day: number, today: Date): number {
  const y = today.getFullYear();
  const candidate = new Date(y, month - 1, day);
  return candidate.getTime() > today.getTime() + 36 * 3600 * 1000 ? y - 1 : y;
}

/** Turns Feishu markdown leftovers into readable plain text. */
function cleanLine(line: string): string {
  return line
    .replace(/<cite[^>]*title="([^"]*)"[^>]*>\s*<\/cite>/g, "《$1》")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/<\/?(?:callout|span|div|p|br)[^>]*>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\s+$/g, "");
}

/**
 * Splits the diary document into days. Each day keeps its checkbox tasks and the
 * remaining lines as notes; repeated headings for one date are merged.
 */
export function parseFeishuDiary(markdown: string, today = new Date()): FeishuDiaryDay[] {
  const days = new Map<string, FeishuDiaryDay>();
  let current: FeishuDiaryDay | null = null;
  let inFence = false;

  for (const rawLine of markdown.split(/\r?\n/)) {
    if (/^\s*```/.test(rawLine)) {
      inFence = !inFence;
      if (current) current.notes.push(rawLine.trim());
      continue;
    }
    const heading = inFence ? null : rawLine.match(DAY_HEADING);
    if (heading) {
      let year: number;
      let month: number;
      let day: number;
      if (heading[1]) {
        year = Number(heading[1]);
        month = Number(heading[2]);
        day = Number(heading[3]);
      } else {
        month = Number(heading[4]);
        day = Number(heading[5]);
        year = inferYear(month, day, today);
      }
      if (month < 1 || month > 12 || day < 1 || day > 31) {
        current = null;
        continue;
      }
      const date = `${year}-${pad(month)}-${pad(day)}`;
      current = days.get(date) ?? { date, title: heading[6]?.trim() ?? "", tasks: [], notes: [] };
      if (!current.title && heading[6]) current.title = heading[6].trim();
      days.set(date, current);
      continue;
    }
    if (!current) continue;
    if (!inFence && /^#{1,2}\s/.test(rawLine)) {
      // A top-level heading that is not a date ends the diary section.
      current = null;
      continue;
    }

    const task = inFence ? null : rawLine.match(/^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/);
    if (task) {
      const text = cleanLine(task[2]).trim();
      if (text) current.tasks.push({ text, done: task[1].toLowerCase() === "x" });
      continue;
    }
    const line = inFence ? rawLine : cleanLine(rawLine);
    if (!inFence && (/^\s*-{3,}\s*$/.test(line) || !line.trim())) {
      // Collapse blank lines and horizontal rules into a single paragraph break.
      if (current.notes.length && current.notes.at(-1) !== "") current.notes.push("");
      continue;
    }
    current.notes.push(line.replace(/^#{3,6}\s+/, "▸ "));
  }

  return [...days.values()]
    .map((d) => {
      const notes = [...d.notes];
      while (notes.length && notes[0] === "") notes.shift();
      while (notes.length && notes.at(-1) === "") notes.pop();
      return { ...d, notes };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function emptyFeishuDiaryStore(): FeishuDiaryStore {
  return { docUrl: "", docTitle: "", syncedAt: "", error: "", days: [] };
}
