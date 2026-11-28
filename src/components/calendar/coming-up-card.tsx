"use client";

import Link from "next/link";
import { KindIcon } from "@/components/calendar/kind-icon";
import { useToday } from "@/components/calendar/use-today";
import { countdownText, daysTogether, upcoming, type CalendarEvent } from "@/features/calendar/dates";
import { KINDS } from "@/features/calendar/kinds";

/** A small look at the next few dates, for the Home sidebar. */
export function ComingUpCard({ events }: { events: CalendarEvent[] }) {
  const today = useToday();
  if (!today) return <div className="h-24 animate-pulse rounded-md bg-linen/60" aria-hidden="true" />;
  const next = upcoming(events, today, 3);
  const together = daysTogether(events, today);
  return (
    <div>
      {together ? <p className="mb-2 text-sm font-bold text-rose-deep">Day {together.toLocaleString()} of us</p> : null}
      {next.length ? (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {next.map((u) => (
            <li key={u.event.id + u.date}>
              <Link href="/calendar" className="flex items-center gap-3 rounded-md px-3 py-2 shadow-inset transition-colors hover:bg-petal" style={{ background: KINDS[u.event.kind].tint }}>
                <KindIcon kind={u.event.kind} size={24} />
                <span className="min-w-0 flex-1 truncate font-bold">{u.event.title}</span>
                <span className="shrink-0 text-xs font-bold text-rose-deep">{countdownText(u.days)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Link href="/calendar" className="block rounded-md bg-cream px-3.5 py-2.5 text-sm font-semibold text-ink-soft shadow-inset hover:bg-petal">
          Add a birthday or an anniversary
        </Link>
      )}
    </div>
  );
}
