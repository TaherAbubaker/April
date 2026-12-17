import { achievements, EMPTY_OVERVIEW, gameName } from "../progression/overview.ts";

export type TimelineKind = "room" | "first_game" | "night" | "trophy" | "memory" | "event";

export interface TimelineEvent {
  kind: TimelineKind;
  at: string;
  data: Record<string, unknown>;
  ref: string | null;
}

/** A lone game on the day of its own "first time" would be said twice; keep just the first-time line. */
export function tidy(events: TimelineEvent[]): TimelineEvent[] {
  const day = (iso: string) => iso.slice(0, 10);
  const firstDays = new Set(events.filter((e) => e.kind === "first_game").map((e) => day(e.at)));
  return events.filter((e) => !(e.kind === "night" && Number(e.data.count) === 1 && firstDays.has(day(e.at))));
}

export type Season = "Winter" | "Spring" | "Summer" | "Autumn";

/** Northern-hemisphere seasons. December counts toward the winter that ends the next year. */
export function seasonOf(iso: string): { key: string; label: string; season: Season } {
  const d = new Date(iso);
  const m = d.getUTCMonth(); // 0 = Jan
  const y = d.getUTCFullYear();
  if (m === 11) return { key: `${y}-w`, label: `Winter ${y}–${String(y + 1).slice(2)}`, season: "Winter" };
  if (m <= 1) return { key: `${y - 1}-w`, label: `Winter ${y - 1}–${String(y).slice(2)}`, season: "Winter" };
  if (m <= 4) return { key: `${y}-sp`, label: `Spring ${y}`, season: "Spring" };
  if (m <= 7) return { key: `${y}-su`, label: `Summer ${y}`, season: "Summer" };
  return { key: `${y}-a`, label: `Autumn ${y}`, season: "Autumn" };
}

export interface Chapter {
  key: string;
  label: string;
  season: Season;
  events: TimelineEvent[];
}

/** Events must already be newest first. Chapters come out newest first too. */
export function chapters(events: TimelineEvent[]): Chapter[] {
  const out: Chapter[] = [];
  for (const e of events) {
    const s = seasonOf(e.at);
    const last = out.at(-1);
    if (last && last.key === s.key) last.events.push(e);
    else out.push({ key: s.key, label: s.label, season: s.season, events: [e] });
  }
  return out;
}

const ACH_TITLES: Record<string, string> = Object.fromEntries(achievements(EMPTY_OVERVIEW).map((a) => [a.key, a.title]));

export interface Line { title: string; detail: string | null }

/** The words for one timeline entry. `names` maps player ids to first names. */
export function describe(e: TimelineEvent, names: Record<string, string>): Line {
  const d = e.data;
  switch (e.kind) {
    case "room":
      return { title: "April began", detail: "Your little world opened its door." };
    case "first_game":
      return { title: `First time playing ${gameName(String(d.game ?? ""))}`, detail: null };
    case "night": {
      const count = Number(d.count ?? 0);
      const games = ((d.games as string[] | undefined) ?? []).map(gameName);
      const wins = Object.entries((d.wins as Record<string, number> | undefined) ?? {}).map(([id, n]) => `${names[id] ?? "Someone"} ${n}`);
      const parts = [games.length ? games.slice(0, 3).join(", ") + (games.length > 3 ? " and more" : "") : null, wins.length ? `Wins: ${wins.join(", ")}` : null];
      return { title: count === 1 ? "A game together" : `Game night, ${count} games`, detail: parts.filter(Boolean).join(" · ") || null };
    }
    case "trophy":
      return { title: `Trophy: ${ACH_TITLES[String(d.key)] ?? "something special"}`, detail: null };
    case "memory": {
      const title = d.kind === "note" ? String(d.title ?? "A note") : gameName(String(d.game ?? ""));
      return { title: `Kept: ${title}`, detail: null };
    }
    case "event":
      return { title: String(d.title ?? "A day to remember"), detail: null };
  }
}

export interface TodayCard { title: string; lines: string[] }

/** "Today in April": a monthly anniversary of the day April began, and what happened on this day in earlier years. */
export function todayInApril(events: TimelineEvent[], nowIso: string, names: Record<string, string>): TodayCard | null {
  const now = new Date(nowIso);
  const lines: string[] = [];
  const began = events.find((e) => e.kind === "room");
  if (began) {
    const b = new Date(began.at);
    const months = (now.getUTCFullYear() - b.getUTCFullYear()) * 12 + now.getUTCMonth() - b.getUTCMonth();
    const lastDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const dueDay = Math.min(b.getUTCDate(), lastDay);
    if (months >= 1 && now.getUTCDate() === dueDay) {
      lines.push(months % 12 === 0 ? `${months / 12} ${months === 12 ? "year" : "years"} since April began` : `${months} ${months === 1 ? "month" : "months"} since April began`);
    }
  }
  for (const e of events) {
    if (e.kind === "room" || e.kind === "night") continue;
    const d = new Date(e.at);
    if (d.getUTCMonth() !== now.getUTCMonth() || d.getUTCDate() !== now.getUTCDate() || d.getUTCFullYear() >= now.getUTCFullYear()) continue;
    const years = now.getUTCFullYear() - d.getUTCFullYear();
    lines.push(`${years === 1 ? "A year ago" : `${years} years ago`}: ${describe(e, names).title}`);
  }
  return lines.length ? { title: "Today in April", lines } : null;
}

export function niceDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
