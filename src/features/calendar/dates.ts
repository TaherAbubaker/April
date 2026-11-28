/** Calendar maths on plain "YYYY-MM-DD" strings, so nothing depends on time zones. */

export const EVENT_KINDS = ["birthday", "anniversary", "date", "event", "reminder"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export interface CalendarEvent {
  id: string;
  title: string;
  kind: EventKind;
  /** The first (or only) day, "YYYY-MM-DD". */
  date: string;
  /** "HH:MM" or null. */
  time: string | null;
  yearly: boolean;
  note: string | null;
  remindDays: number;
  createdBy: string | null;
}

export interface EventRow {
  id: string;
  title: string;
  kind: string;
  on_date: string;
  at_time: string | null;
  yearly: boolean;
  note: string | null;
  remind_days: number;
  created_by: string | null;
}

export function fromRow(r: EventRow): CalendarEvent {
  return {
    id: r.id,
    title: r.title,
    kind: (EVENT_KINDS as readonly string[]).includes(r.kind) ? (r.kind as EventKind) : "event",
    date: r.on_date.slice(0, 10),
    time: r.at_time ? r.at_time.slice(0, 5) : null,
    yearly: r.yearly,
    note: r.note,
    remindDays: r.remind_days,
    createdBy: r.created_by,
  };
}

export interface Ymd {
  y: number;
  m: number;
  d: number;
}

export function parseYmd(s: string): Ymd {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return { y, m, d };
}

export function toYmd({ y, m, d }: Ymd): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function todayYmd(now: Date = new Date()): string {
  return toYmd({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
}

const dayNumber = ({ y, m, d }: Ymd) => Math.round(Date.UTC(y, m - 1, d) / 86_400_000);

export function daysBetween(from: string, to: string): number {
  return dayNumber(parseYmd(to)) - dayNumber(parseYmd(from));
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Where a yearly event falls in `year` (Feb 29 moves to Feb 28 in non-leap years). */
function inYear(ev: Ymd, year: number): Ymd {
  return { y: year, m: ev.m, d: Math.min(ev.d, daysInMonth(year, ev.m)) };
}

/** The next day (today included) this event happens, or null when it is over. */
export function nextOccurrence(ev: Pick<CalendarEvent, "date" | "yearly">, today: string): string | null {
  if (!ev.yearly) return ev.date >= today ? ev.date : null;
  if (ev.date >= today) return ev.date;
  const base = parseYmd(ev.date);
  const t = parseYmd(today);
  const thisYear = toYmd(inYear(base, t.y));
  if (thisYear >= today) return thisYear;
  return toYmd(inYear(base, t.y + 1));
}

export function occursOn(ev: Pick<CalendarEvent, "date" | "yearly">, day: string): boolean {
  if (!ev.yearly) return ev.date === day;
  if (day < ev.date) return false;
  const base = parseYmd(ev.date);
  const t = parseYmd(day);
  return toYmd(inYear(base, t.y)) === day;
}

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th"}`;
}

/** Years since the first date, for the occurrence on `day` (0 for the first day itself). */
export function yearsAt(ev: Pick<CalendarEvent, "date">, day: string): number {
  return parseYmd(day).y - parseYmd(ev.date).y;
}

export interface Upcoming {
  event: CalendarEvent;
  date: string;
  days: number;
  years: number;
}

export function upcoming(events: CalendarEvent[], today: string, limit = 50): Upcoming[] {
  const out: Upcoming[] = [];
  for (const event of events) {
    const date = nextOccurrence(event, today);
    if (!date) continue;
    out.push({ event, date, days: daysBetween(today, date), years: yearsAt(event, date) });
  }
  out.sort((a, b) => a.days - b.days || (a.event.time ?? "").localeCompare(b.event.time ?? "") || a.event.title.localeCompare(b.event.title));
  return out.slice(0, limit);
}

/** Events that should nudge us now: today, or within their own reminder window. */
export function reminders(events: CalendarEvent[], today: string): Upcoming[] {
  return upcoming(events, today).filter((u) => u.days <= Math.max(u.event.remindDays, 0) || u.days === 0);
}

export function countdownText(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

/** Day N of us, counted from the earliest anniversary on the calendar (null when there is none yet or it is in the future). */
export function daysTogether(events: CalendarEvent[], today: string): number | null {
  const firsts = events.filter((e) => e.kind === "anniversary").map((e) => e.date).sort();
  if (!firsts.length || firsts[0] > today) return null;
  return daysBetween(firsts[0], today) + 1;
}

export interface GridDay extends Ymd {
  key: string;
  inMonth: boolean;
}

/** Six rows of seven days for a month, Sunday first. */
export function monthGrid(year: number, month: number): GridDay[] {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const start = dayNumber({ y: year, m: month, d: 1 }) - first;
  const out: GridDay[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date((start + i) * 86_400_000);
    const day = { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
    out.push({ ...day, key: toYmd(day), inMonth: day.m === month && day.y === year });
  }
  return out;
}

export function monthTitle(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
}

export function prettyDate(ymd: string): string {
  const { y, m, d } = parseYmd(ymd);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
