/**
 * Hao lives on Beijing time, but the Mac this server runs on may be set to another zone, so
 * "today" is computed in HAOCEANLAB_TZ (default Asia/Shanghai) rather than the machine's zone.
 */
const TZ = process.env.HAOCEANLAB_TZ || "Asia/Shanghai";
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Calendar date as YYYY-MM-DD in Hao's time zone (toISOString would give the UTC day). */
export function localYmd(date: Date = new Date()): string {
  return fmt.format(date);
}
