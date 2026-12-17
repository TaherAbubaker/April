"use client";

import { CalendarHeart, Gamepad2, Heart, PawPrint, Sparkles, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { chapters, describe, niceDay, tidy, todayInApril, type TimelineEvent, type TimelineKind } from "@/features/memories/timeline";
import type { Memory } from "@/features/memories/types";
import { LuckyNap } from "./lucky-nap";

const ICONS: Record<TimelineKind, LucideIcon> = { room: Sparkles, first_game: Gamepad2, night: Gamepad2, trophy: Trophy, memory: Heart, event: CalendarHeart };
const TINTS: Record<TimelineKind, string> = {
  room: "bg-sun/40 text-ink",
  first_game: "bg-sky/50 text-ink",
  night: "bg-sky/30 text-ink-soft",
  trophy: "bg-sun/50 text-ink",
  memory: "bg-petal text-rose",
  event: "bg-leaf/40 text-ink",
};
const SEASON_ICON: Record<string, string> = { Winter: "❄", Spring: "✿", Summer: "☀", Autumn: "❦" };

/** Your story as a thread of paw prints, one chapter per season. */
export function TimelineView({ events, nowIso, memories, names }: { events: TimelineEvent[]; nowIso: string; memories: Memory[]; names: Record<string, string> }) {
  const today = todayInApril(events, nowIso, names);
  const byId = new Map(memories.map((m) => [m.id, m]));
  const list = chapters(tidy(events));

  return (
    <div className="space-y-6">
      {today ? (
        <Card className="border-rose/30 bg-petal/60">
          <p className="flex items-center gap-2 font-pixel text-sm uppercase tracking-widest text-rose"><Sparkles size={15} aria-hidden="true" /> {today.title}</p>
          <ul className="mt-2 space-y-1">
            {today.lines.map((l) => <li key={l} className="font-display text-lg text-ink">{l}</li>)}
          </ul>
        </Card>
      ) : null}

      {list.map((c) => (
        <section key={c.key} aria-label={c.label}>
          <h2 className="mb-3 flex items-center gap-2 font-pixel text-base text-ink">
            <span aria-hidden="true">{SEASON_ICON[c.season]}</span> {c.label}
          </h2>
          <ol className="relative ml-4 space-y-4 border-l-2 border-dashed border-linen pl-6">
            {c.events.map((e, i) => {
              const Icon = ICONS[e.kind];
              const line = describe(e, names);
              const mem = e.kind === "memory" && e.ref ? byId.get(e.ref) : undefined;
              const thumb = mem?.photos[0]?.thumbUrl ?? null;
              const body = (
                <div className="flex items-start gap-3">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed Storage link
                    <img src={thumb} alt="" className="size-14 shrink-0 rounded-md border-2 border-white object-cover shadow-sm" loading="lazy" />
                  ) : null}
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{line.title}</p>
                    {line.detail ? <p className="text-sm text-ink-soft">{line.detail}</p> : null}
                    <p className="text-xs text-ink-faint">{niceDay(e.at)}</p>
                  </div>
                </div>
              );
              return (
                <li key={`${e.kind}-${e.at}-${i}`} className="relative">
                  <span aria-hidden="true" className={cn("absolute -left-[2.35rem] top-0 grid size-7 place-items-center rounded-full ring-4 ring-cream", TINTS[e.kind])}>
                    <Icon size={14} />
                  </span>
                  <PawPrint size={11} aria-hidden="true" className="absolute -left-[1.45rem] -top-3 rotate-12 text-linen" />
                  {mem ? <Link href={`/memories/${mem.id}`} className="block rounded-md hover:bg-linen/40">{body}</Link> : body}
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      <div className="flex items-end gap-3 text-sm text-ink-faint">
        <LuckyNap size={4} /> <span>Lucky is curled up right where it all began.</span>
      </div>
    </div>
  );
}
