"use client";

import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Heart, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles } from "@/components/arcade/game-feel";
import { blankEditor, editorFrom, EventEditor, type EditorValue } from "@/components/calendar/event-editor";
import { KindIcon } from "@/components/calendar/kind-icon";
import { useToday } from "@/components/calendar/use-today";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import {
  countdownText, daysTogether, fromRow, monthGrid, monthTitle, occursOn, ordinal, parseYmd, prettyDate, reminders, upcoming,
  type CalendarEvent, type EventRow, type Upcoming,
} from "@/features/calendar/dates";
import { KINDS } from "@/features/calendar/kinds";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const POLL_MS = 15_000;

function detail(u: Upcoming): string | null {
  if (u.event.kind === "birthday" && u.years > 0) return `Turns ${u.years}`;
  if (u.event.kind === "anniversary" && u.years > 0) return `${ordinal(u.years)} anniversary`;
  return null;
}

function timeText(t: string | null): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function errorText(message: string): string {
  if (message.includes("bad_title")) return "Give it a name first.";
  if (message.includes("bad_date")) return "That date doesn't look right.";
  if (message.includes("too_many")) return "The calendar is full. Remove an old date first.";
  if (message.includes("not_found")) return "That date was already removed.";
  return "Could not save. Try again.";
}

interface Props {
  roomId: string;
  initial: CalendarEvent[];
  partnerName: string | null;
  reduceMotion: boolean;
}

export function CalendarView({ roomId, initial, partnerName, reduceMotion }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const today = useToday();
  const [events, setEvents] = useState<CalendarEvent[]>(initial);
  const [cursor, setCursor] = useState<{ y: number; m: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorValue | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const { data } = await supabase.from("calendar_events").select("*").eq("room_id", roomId).order("on_date");
    if (data) setEvents((data as EventRow[]).map(fromRow));
  }, [supabase, roomId]);

  useEffect(() => {
    const poll = setInterval(() => void refetch(), POLL_MS);
    const channel = supabase
      .channel(`calendar:${roomId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "calendar_events", filter: `room_id=eq.${roomId}` }, () => void refetch())
      .subscribe();
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, refetch]);

  const month = cursor ?? (today ? { y: parseYmd(today).y, m: parseYmd(today).m } : null);
  const day = selected ?? today;

  const ups = useMemo(() => (today ? upcoming(events, today) : []), [events, today]);
  const todayItems = ups.filter((u) => u.days === 0);
  const hero = todayItems[0] ?? ups[0] ?? null;
  const heroId = hero?.event.id;
  const soon = today ? reminders(events, today).filter((u) => u.days > 0 && u.event.id !== heroId) : [];
  const together = today ? daysTogether(events, today) : null;
  const grid = month ? monthGrid(month.y, month.m) : [];
  const byDay = new Map<string, CalendarEvent[]>();
  for (const g of grid) {
    const list = events.filter((e) => occursOn(e, g.key));
    if (list.length) byDay.set(g.key, list);
  }

  async function save(v: EditorValue) {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("calendar_save", {
      p_id: v.id,
      p_title: v.title,
      p_kind: v.kind,
      p_date: v.date,
      p_time: v.time || null,
      p_yearly: v.yearly,
      p_note: v.note || null,
      p_remind: v.remindDays,
    });
    setBusy(false);
    if (err) {
      setError(errorText(err.message));
      return;
    }
    setEditor(null);
    await refetch();
  }

  async function remove(id: string) {
    setBusy(true);
    const { error: err } = await supabase.rpc("calendar_delete", { p_id: id });
    setBusy(false);
    if (err && !err.message.includes("not_found")) {
      setError(errorText(err.message));
      return;
    }
    setEditor(null);
    await refetch();
  }

  const openNew = (date: string) => {
    setError(null);
    setEditor(blankEditor(date));
  };
  const openEdit = (e: CalendarEvent) => {
    setError(null);
    setEditor(editorFrom(e));
  };

  if (!today || !month) return <div className="h-96 animate-pulse rounded-xl bg-linen/60" aria-hidden="true" />;

  const celebrate = todayItems.some((u) => u.event.kind === "birthday" || u.event.kind === "anniversary");
  const selectedEvents = day ? events.filter((e) => occursOn(e, day)) : [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        {/* Hero */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl border border-linen-deep p-5 shadow-soft"
          style={{ background: hero ? `linear-gradient(135deg, ${KINDS[hero.event.kind].tint}, #fff7e8)` : "#fff7e8" }}
        >
          {celebrate && !reduceMotion ? <Sparkles count={24} /> : null}
          {hero ? (
            <div className="flex items-center gap-4">
              <div className="grid size-20 shrink-0 place-items-center rounded-2xl bg-paper/80 ring-1 ring-linen-deep">
                <KindIcon kind={hero.event.kind} size={52} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold uppercase tracking-wide text-ink-soft">{hero.days === 0 ? "Today" : "Next up"}</p>
                <h2 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{hero.event.title}</h2>
                <p className="mt-1 text-ink-soft">
                  {prettyDate(hero.date)}
                  {hero.event.time ? ` · ${timeText(hero.event.time)}` : ""}
                  {detail(hero) ? ` · ${detail(hero)}` : ""}
                </p>
                {todayItems.length > 1 ? <p className="mt-1 text-sm font-bold text-rose-deep">and {todayItems.length - 1} more today</p> : null}
              </div>
              <div className="shrink-0 text-center">
                {hero.days === 0 ? (
                  <p className="font-display text-3xl font-semibold text-rose-deep">Today!</p>
                ) : (
                  <>
                    <p className="font-display text-5xl font-semibold leading-none text-rose-deep">{hero.days}</p>
                    <p className="mt-1 text-sm font-bold text-ink-soft">{hero.days === 1 ? "day" : "days"}</p>
                  </>
                )}
              </div>
            </div>
          ) : (
            <p className="text-ink-soft">Nothing coming up yet. Add a birthday, an anniversary or a date you are looking forward to.</p>
          )}
          {together ? (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-paper/80 px-3 py-1.5 text-sm font-bold text-rose-deep ring-1 ring-linen-deep">
              <Heart size={14} aria-hidden="true" /> Day {together.toLocaleString()} of {partnerName ? `us (you & ${partnerName})` : "us"}
            </p>
          ) : null}
          {soon.length ? (
            <ul className="mt-4 grid gap-1.5" aria-label="Reminders">
              {soon.slice(0, 3).map((u) => (
                <li key={u.event.id} className="flex items-center gap-2 text-sm font-semibold text-ink-soft">
                  <span aria-hidden="true">🔔</span>
                  <span className="truncate">{u.event.title}</span>
                  <span className="ml-auto shrink-0 text-rose-deep">{countdownText(u.days)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </motion.section>

        {/* Month */}
        <section className="rounded-2xl border border-linen-deep bg-paper/80 p-3 shadow-soft sm:p-5" aria-label="Month">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="font-display text-xl font-semibold">{monthTitle(month.y, month.m)}</h2>
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" className="px-3 py-1.5 text-sm" onClick={() => { setCursor(null); setSelected(today); }}>Today</Button>
              <button type="button" aria-label="Previous month" className="rounded-full p-2 text-ink-soft hover:bg-linen/70" onClick={() => setCursor(month.m === 1 ? { y: month.y - 1, m: 12 } : { y: month.y, m: month.m - 1 })}>
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Next month" className="rounded-full p-2 text-ink-soft hover:bg-linen/70" onClick={() => setCursor(month.m === 12 ? { y: month.y + 1, m: 1 } : { y: month.y, m: month.m + 1 })}>
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase tracking-wide text-ink-faint">
            {WEEKDAYS.map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {grid.map((g) => {
              const list = byDay.get(g.key) ?? [];
              const isToday = g.key === today;
              const isSel = g.key === day;
              return (
                <button
                  key={g.key}
                  type="button"
                  aria-label={`${prettyDate(g.key)}${list.length ? `, ${list.map((e) => e.title).join(", ")}` : ""}`}
                  aria-pressed={isSel}
                  onClick={() => setSelected(g.key)}
                  onDoubleClick={() => openNew(g.key)}
                  className={`relative flex min-h-12 flex-col items-center gap-0.5 rounded-lg border-2 px-0.5 py-1 text-sm transition-colors sm:min-h-[4.5rem] ${g.inMonth ? "text-ink" : "text-ink-faint/60"} ${isSel ? "border-rose bg-petal" : isToday ? "border-blossom bg-cream" : "border-transparent hover:bg-linen/60"}`}
                >
                  <span className={`grid size-6 place-items-center rounded-full font-bold ${isToday ? "bg-rose text-white" : ""}`}>{g.d}</span>
                  <span className="hidden w-full flex-col gap-0.5 sm:flex">
                    {list.slice(0, 2).map((e) => (
                      <span key={e.id} className="truncate rounded px-1 text-left text-[0.65rem] font-bold leading-4" style={{ background: KINDS[e.kind].tint, color: "#4a2f3a" }}>{e.title}</span>
                    ))}
                    {list.length > 2 ? <span className="text-[0.65rem] font-bold text-ink-soft">+{list.length - 2}</span> : null}
                  </span>
                  <span className="flex gap-0.5 sm:hidden" aria-hidden="true">
                    {list.slice(0, 3).map((e) => <span key={e.id} className="size-1.5 rounded-full" style={{ background: KINDS[e.kind].dot }} />)}
                  </span>
                </button>
              );
            })}
          </div>

          {day ? (
            <div className="mt-4 rounded-xl bg-cream p-3 shadow-inset">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold">{prettyDate(day)}</p>
                <Button variant="soft" className="px-3 py-1.5 text-sm" onClick={() => openNew(day)}><Plus size={14} aria-hidden="true" /> Add here</Button>
              </div>
              {selectedEvents.length ? (
                <ul className="mt-2 grid gap-1.5">
                  {selectedEvents.map((e) => (
                    <li key={e.id}>
                      <button type="button" onClick={() => openEdit(e)} className="flex w-full items-center gap-3 rounded-lg bg-paper px-3 py-2 text-left hover:bg-petal">
                        <KindIcon kind={e.kind} size={24} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">{e.title}</span>
                          {e.note ? <span className="block truncate text-sm text-ink-soft">{e.note}</span> : null}
                        </span>
                        {e.time ? <span className="text-sm font-bold text-ink-soft">{timeText(e.time)}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-ink-soft">Nothing planned. Double-click a day to add something.</p>
              )}
            </div>
          ) : null}
        </section>
      </div>

      {/* Upcoming */}
      <aside className="min-w-0 space-y-5">
        <Button className="w-full" onClick={() => openNew(day ?? today)}>
          <Plus size={18} aria-hidden="true" /> Add a date
        </Button>
        <section className="rounded-2xl border border-linen-deep bg-paper/80 p-4 shadow-soft" aria-label="Coming up">
          <h2 className="font-display text-lg font-semibold">Coming up</h2>
          {ups.length ? (
            <ul className="mt-3 grid gap-2">
              {ups.slice(0, 8).map((u) => (
                <li key={u.event.id + u.date}>
                  <button type="button" onClick={() => openEdit(u.event)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left shadow-inset transition-colors hover:bg-petal" style={{ background: KINDS[u.event.kind].tint }}>
                    <KindIcon kind={u.event.kind} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{u.event.title}</span>
                      <span className="block truncate text-sm text-ink-soft">{prettyDate(u.date)}{detail(u) ? ` · ${detail(u)}` : ""}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-paper/80 px-2.5 py-1 text-xs font-bold text-rose-deep">{countdownText(u.days)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">Nothing yet. Start with a birthday or the day it all began.</p>
          )}
        </section>
      </aside>

      {editor ? (
        <EventEditor
          key={editor.id ?? "new"}
          initial={editor}
          busy={busy}
          error={error}
          onSave={(v) => void save(v)}
          onDelete={editor.id ? () => void remove(editor.id as string) : undefined}
          onClose={() => setEditor(null)}
        />
      ) : null}
    </div>
  );
}
