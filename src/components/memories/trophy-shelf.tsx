"use client";

import { Lock } from "lucide-react";
import { cn } from "@/lib/cn";
import { shelf, RARITY_LABEL, type CatalogRow, type EarnedRow, type Rarity } from "@/features/memories/trophies";
import { niceDate } from "@/features/memories/types";
import { LuckyNap } from "./lucky-nap";
import { TrophyArt } from "./trophy-art";

const RARITY_STYLE: Record<Rarity, { card: string; badge: string; icon: string }> = {
  common: { card: "border-linen", badge: "bg-linen text-ink-soft", icon: "bg-linen text-ink-soft" },
  uncommon: { card: "border-leaf/60", badge: "bg-leaf/30 text-ink", icon: "bg-leaf/40 text-ink" },
  rare: { card: "border-sky/70", badge: "bg-sky/40 text-ink", icon: "bg-sky/50 text-ink" },
  legendary: { card: "border-sun bg-sun/10", badge: "bg-sun/50 text-ink", icon: "bg-sun/60 text-ink" },
};

/** Every trophy, with the story of the ones you have and a hint for the ones you do not. */
export function TrophyShelf({ catalog, earned, names }: { catalog: CatalogRow[]; earned: EarnedRow[]; names: Record<string, string> }) {
  const items = shelf(catalog, earned, names);
  const got = items.filter((t) => t.earned).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-paper p-4 shadow-soft ring-1 ring-linen">
        <div>
          <p className="font-display text-xl font-semibold text-ink">{got} of {items.length} trophies</p>
          <p className="text-sm text-ink-soft">{got === items.length ? "The whole shelf is full!" : "Every trophy is earned by playing, never bought."}</p>
        </div>
        <div className="h-2.5 w-40 overflow-hidden rounded-full bg-linen" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={got} aria-label="Trophies earned">
          <div className="h-full rounded-full bg-rose" style={{ width: `${items.length ? (got / items.length) * 100 : 0}%` }} />
        </div>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {items.map((t) => {
          const s = RARITY_STYLE[t.rarity];
          return (
            <li key={t.key} className={cn("flex gap-3 rounded-lg border-2 bg-paper p-4 shadow-soft", s.card, !t.earned && "opacity-75")}>
              <span aria-hidden="true" className={cn("relative grid size-14 shrink-0 place-items-center rounded-lg", t.earned ? "bg-[#4a3b66]" : "bg-linen/70")}>
                <TrophyArt rarity={t.rarity} category={t.category} size={44} locked={!t.earned} />
                {!t.earned ? <Lock size={14} className="absolute bottom-1 right-1 text-ink-faint" /> : null}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-lg font-semibold leading-tight text-ink">{t.name}</p>
                  <span className={cn("rounded-full px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide", s.badge)}>{RARITY_LABEL[t.rarity]}</span>
                </div>
                <p className="text-sm text-ink-soft">{t.hint}</p>
                {t.earned ? (
                  <p className="mt-1.5 text-xs text-ink-faint">
                    {[t.who, t.story, t.unlockedAt ? niceDate(t.unlockedAt) : null].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex items-end gap-3 text-sm text-ink-faint">
        <LuckyNap size={4} /> <span>Lucky polishes the shelf when you are not looking.</span>
      </div>
    </div>
  );
}
