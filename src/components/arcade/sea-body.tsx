"use client";

import { motion } from "framer-motion";
import { Dices, RotateCw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ClassicMatchRow, SbState } from "@/features/arcade/classics";
import type { Person } from "@/features/room/types";
import type { createClient } from "@/lib/supabase/client";

export interface BodyProps<S> {
  match: ClassicMatchRow<S>;
  me: Person;
  partner: Person;
  busy: boolean;
  act(fn: string, args: Record<string, unknown>): Promise<void>;
  /** Pull the newest match state right now. */
  refresh?: () => Promise<void>;
  supabase: ReturnType<typeof createClient>;
  reduceMotion: boolean;
}

const LENGTHS = [5, 4, 3, 3, 2];
const SHIP_NAMES = ["Carrier", "Battleship", "Cruiser", "Submarine", "Patrol boat"];

const cellsFor = (start: number, len: number, horizontal: boolean): number[] | null => {
  const r = Math.floor(start / 10);
  const c = start % 10;
  if (horizontal ? c + len > 10 : r + len > 10) return null;
  return Array.from({ length: len }, (_, i) => (horizontal ? start + i : start + i * 10));
};

function randomFleet(): number[][] {
  for (;;) {
    const used = new Set<number>();
    const ships: number[][] = [];
    let ok = true;
    for (const len of LENGTHS) {
      let placed: number[] | null = null;
      for (let tries = 0; tries < 200 && !placed; tries++) {
        const cells = cellsFor(Math.floor(Math.random() * 100), len, Math.random() < 0.5);
        if (cells && cells.every((x) => !used.has(x))) placed = cells;
      }
      if (!placed) {
        ok = false;
        break;
      }
      placed.forEach((x) => used.add(x));
      ships.push(placed);
    }
    if (ok) return ships;
  }
}

const WATER = "#1f3d5c";
const ShipPixel = ({ sunk }: { sunk?: boolean }) => <span className={`absolute inset-[8%] rounded-[3px] ${sunk ? "bg-[#7a2e3a]" : "bg-[#9aa7b8]"}`} />;

function Grid({ label, children, size = "w-[min(100%,24rem)]" }: { label: string; children: React.ReactNode; size?: string }) {
  return (
    <div className={`grid aspect-square ${size} shrink-0 grid-cols-10 gap-[2px] rounded-xl bg-[#14283d] p-1.5 ring-1 ring-white/10`} role="grid" aria-label={label}>
      {children}
    </div>
  );
}

export function SeaBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<SbState>) {
  const s = match.state;
  const iAmReady = Boolean(s.ready?.[me.id]);
  const [mine, setMine] = useState<number[][] | null>(null);
  const [draft, setDraft] = useState<(number[] | null)[]>([null, null, null, null, null]);
  const [horizontal, setHorizontal] = useState(true);
  const [note, setNote] = useState<string | null>(null);

  // Your own fleet is private on the server; fetch it once you are ready (or after a reload).
  useEffect(() => {
    if (!iAmReady && match.status === "active") return;
    let live = true;
    void supabase.rpc("sb_mine", { p_match: match.id }).then(({ data }) => live && data && setMine(data as number[][]));
    return () => {
      live = false;
    };
  }, [supabase, match.id, iAmReady, match.status]);

  const nextShip = draft.findIndex((d) => d === null);
  const occupied = useMemo(() => new Set(draft.flatMap((d) => d ?? [])), [draft]);

  const place = (cell: number) => {
    const at = draft.findIndex((d) => d?.includes(cell));
    if (at >= 0) {
      setDraft((d) => d.map((x, i) => (i === at ? null : x)));
      setNote(null);
      return;
    }
    if (nextShip < 0) return;
    const cells = cellsFor(cell, LENGTHS[nextShip], horizontal);
    if (!cells || cells.some((x) => occupied.has(x))) {
      setNote("That doesn't fit there.");
      return;
    }
    setNote(null);
    setDraft((d) => d.map((x, i) => (i === nextShip ? cells : x)));
  };

  /* ---------- placing the fleet ---------- */
  if (match.status === "active" && s.phase === "place") {
    if (iAmReady) {
      const fleet = new Set((mine ?? []).flat());
      return (
        <div className="flex w-full flex-col items-center gap-3">
          <p className="text-sm text-cream/75">Your fleet is ready. Waiting for {partner.displayName}…</p>
          <Grid label="Your fleet">
            {Array.from({ length: 100 }, (_, i) => (
              <span key={i} className="relative" style={{ background: WATER }}>
                {fleet.has(i) ? <ShipPixel /> : null}
              </span>
            ))}
          </Grid>
        </div>
      );
    }
    const done = nextShip < 0;
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <p className="text-sm text-cream/75">{done ? "All five ships are placed. Tap a ship to move it." : `Place your ${SHIP_NAMES[nextShip]} (${LENGTHS[nextShip]} squares). Tap a square to put it down.`}</p>
        {note ? <p className="text-sm font-bold text-sun">{note}</p> : null}
        <Grid label="Place your fleet" size="w-[min(100%,26rem)] sm:w-[min(26rem,56vh)]">
          {Array.from({ length: 100 }, (_, i) => {
            const idx = draft.findIndex((d) => d?.includes(i));
            return (
              <button key={i} type="button" role="gridcell" aria-label={`Square ${i + 1}${idx >= 0 ? `, ${SHIP_NAMES[idx]}` : ""}`} onClick={() => place(i)} className="relative aspect-square hover:brightness-125" style={{ background: WATER }}>
                {idx >= 0 ? <ShipPixel /> : null}
              </button>
            );
          })}
        </Grid>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => setHorizontal((h) => !h)} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
            <RotateCw className="size-4" aria-hidden="true" /> {horizontal ? "Across" : "Down"}
          </button>
          <button type="button" onClick={() => { setDraft(randomFleet()); setNote(null); }} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
            <Dices className="size-4" aria-hidden="true" /> Random
          </button>
          <button type="button" onClick={() => { setDraft([null, null, null, null, null]); setNote(null); }} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
            <Trash2 className="size-4" aria-hidden="true" /> Clear
          </button>
          <button type="button" disabled={!done || busy} onClick={() => void act("sb_ready", { p_ships: draft })} className="rounded-full bg-rose px-5 py-2 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-50">
            Ready
          </button>
        </div>
      </div>
    );
  }

  /* ---------- the battle ---------- */
  const over = match.status !== "active";
  const myTurn = match.status === "active" && match.turn === me.id;
  const myShots = s.shots[me.id] ?? ".".repeat(100);
  const theirShots = s.shots[partner.id] ?? ".".repeat(100);
  const ownFleet = new Set((mine ?? s.fleets?.[me.id] ?? []).flat());
  const enemyReveal = new Set((s.fleets?.[partner.id] ?? []).flat());
  const sunkCells = new Set((s.sunk[me.id] ?? []).flat());
  const mySunk = new Set((s.sunk[partner.id] ?? []).flat());
  const left = [...LENGTHS];
  for (const ship of s.sunk[me.id] ?? []) left.splice(left.indexOf(ship.length), 1);
  const last = s.last;
  const lastLine =
    last?.res && last.by
      ? `${last.by === me.id ? "You" : partner.displayName} ${last.res === "miss" ? "missed" : last.res === "hit" ? "hit a ship" : "sank a ship"}.`
      : null;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {lastLine ? <p className="text-sm font-bold text-sun" aria-live="polite">{lastLine}</p> : null}
      <div className="flex w-full flex-col items-center gap-4 sm:flex-row sm:items-start sm:justify-center">
        <div className="flex w-full flex-col items-center gap-1.5 sm:w-auto">
          <p className="text-sm font-bold text-cream/80">{partner.displayName}&apos;s waters · {left.length} ships left ({left.join(" ")})</p>
          <Grid label={`${partner.displayName}'s waters`} size="w-[min(100%,24rem)] sm:w-[min(30rem,62vh)]">
            {Array.from({ length: 100 }, (_, i) => {
              const sh = myShots[i];
              const open = myTurn && sh === "." && !busy;
              return (
                <button key={i} type="button" role="gridcell" disabled={!open} aria-label={`Fire at square ${i + 1}${sh === "h" ? ", hit" : sh === "m" ? ", miss" : ""}`} onClick={() => void act("sb_fire", { p_cell: i })} className={`relative aspect-square ${open ? "cursor-crosshair hover:brightness-150" : "cursor-default"}`} style={{ background: WATER }}>
                  {over && enemyReveal.has(i) && sh !== "h" ? <ShipPixel /> : null}
                  {sh === "h" ? <ShipPixel sunk={sunkCells.has(i)} /> : null}
                  {sh === "m" ? <span className="absolute inset-[38%] rounded-full bg-white/70" /> : null}
                  {sh === "h" ? (
                    <motion.span initial={reduceMotion ? false : { scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-[30%] rounded-full bg-[#ff8a5c] shadow-[0_0_6px_#ff8a5c]" />
                  ) : null}
                </button>
              );
            })}
          </Grid>
        </div>
        <div className="flex w-full flex-col items-center gap-1.5 sm:w-auto">
          <p className="text-sm font-bold text-cream/80">Your fleet</p>
          <Grid label="Your fleet" size="w-[min(60%,14rem)] sm:w-[min(16rem,34vh)]">
            {Array.from({ length: 100 }, (_, i) => {
              const sh = theirShots[i];
              return (
                <span key={i} className="relative" style={{ background: WATER }}>
                  {ownFleet.has(i) ? <ShipPixel sunk={mySunk.has(i)} /> : null}
                  {sh === "h" ? <span className="absolute inset-[25%] rounded-full bg-[#ff8a5c]" /> : null}
                  {sh === "m" ? <span className="absolute inset-[38%] rounded-full bg-white/60" /> : null}
                </span>
              );
            })}
          </Grid>
        </div>
      </div>
    </div>
  );
}
