import { NextResponse } from "next/server";
import { larkJson } from "@/lib/larkCli";
import { readCollection } from "@/lib/store";
import type { FeishuDiaryStore, SocialStore } from "@/lib/types";

export const dynamic = "force-dynamic";

/** The user lives on Beijing time; the Mac's own zone may differ. */
const TZ = "Asia/Shanghai";

interface FeishuTime {
  datetime?: string;
  date?: string;
  timestamp?: string;
}

interface FeishuEvent {
  event_id?: string;
  summary?: string;
  description?: string;
  start_time?: FeishuTime;
  end_time?: FeishuTime;
  location?: { name?: string };
  vchat?: { meeting_url?: string };
  app_link?: string;
  event_organizer?: { display_name?: string };
  self_rsvp_status?: string;
  status?: string;
}

export interface CalendarEvent {
  id: string;
  date: string;
  start: string;
  end: string;
  allDay: boolean;
  title: string;
  location: string;
  meetingUrl: string;
  appLink: string;
  organizer: string;
  declined: boolean;
}

const fmtDate = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtTime = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function toInstant(t?: FeishuTime): Date | null {
  if (!t) return null;
  if (t.datetime) return new Date(t.datetime);
  if (t.timestamp) return new Date(Number(t.timestamp) * 1000);
  return null;
}

function normalize(e: FeishuEvent): CalendarEvent | null {
  const allDay = Boolean(e.start_time?.date && !e.start_time?.datetime);
  const start = toInstant(e.start_time);
  const end = toInstant(e.end_time);
  if (!allDay && !start) return null;
  return {
    id: e.event_id ?? `${e.summary}-${e.start_time?.datetime ?? e.start_time?.date}`,
    date: allDay ? e.start_time!.date! : fmtDate.format(start!),
    start: allDay ? "" : fmtTime.format(start!),
    end: allDay || !end ? "" : fmtTime.format(end),
    allDay,
    title: e.summary?.trim() || "（无标题日程）",
    location: e.location?.name ?? "",
    meetingUrl: e.vchat?.meeting_url ?? "",
    appLink: e.app_link ?? "",
    organizer: e.event_organizer?.display_name ?? "",
    declined: e.self_rsvp_status === "decline" || e.status === "cancelled",
  };
}

const cache = new Map<string, { at: number; events: CalendarEvent[] }>();

async function feishuEvents(from: string, to: string): Promise<CalendarEvent[]> {
  const key = `${from}/${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.events;
  const res = await larkJson<{ ok?: boolean; data?: FeishuEvent[]; error?: { message?: string } }>(
    ["calendar", "+agenda", "--as", "user", "--start", `${from}T00:00:00+08:00`, "--end", `${to}T23:59:59+08:00`],
    45_000
  );
  if (!res.ok) throw new Error(res.error?.message || "飞书日历返回失败");
  const events = (res.data ?? [])
    .map(normalize)
    .filter((e): e is CalendarEvent => Boolean(e))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.allDay ? -1 : 0) - (b.allDay ? -1 : 0) || a.start.localeCompare(b.start));
  cache.set(key, { at: Date.now(), events });
  return events;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD — Feishu events plus the diary's to-dos per day. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const today = fmtDate.format(new Date());
  const from = YMD.test(params.get("from") ?? "") ? params.get("from")! : `${today.slice(0, 7)}-01`;
  const to = YMD.test(params.get("to") ?? "") ? params.get("to")! : `${today.slice(0, 7)}-31`;
  if (params.get("refresh")) cache.clear();

  const diary = await readCollection<FeishuDiaryStore>("feishuDiary");
  const days = diary.days
    .filter((d) => d.date >= from && d.date <= to)
    .map((d) => ({ date: d.date, tasks: d.tasks, notes: d.notes.filter((n) => n.trim() && !/^▸/.test(n.trim())).slice(0, 6) }));

  let events: CalendarEvent[] = [];
  let eventsError = "";
  try {
    events = await feishuEvents(from, to);
  } catch (err) {
    eventsError = err instanceof Error ? err.message : String(err);
  }
  // 发布计划: works scheduled in this range.
  const social = await readCollection<SocialStore>("social");
  const works = social.posts
    .filter((w) => w.scheduledDate >= from && w.scheduledDate <= to)
    .map((w) => ({ id: w.id, date: w.scheduledDate, title: w.title, stage: w.stage, platforms: w.platforms?.length ? w.platforms : w.platformId ? [w.platformId] : [] }));
  return NextResponse.json({ from, to, today, days, events, eventsError, diaryUrl: diary.docUrl, works });
}
