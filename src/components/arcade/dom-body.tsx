"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { DomState } from "@/features/arcade/classics";

/** Pip positions on a 3x3 half (col, row). */
const PIPS: Record<number, [number, number][]> = {
  0: [],
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

/** A pixel domino. Horizontal is 2 halves side by side, vertical stacks them. */
export function Domino({ a, b, vertical = false, className, tone = "ivory" }: { a: number; b: number; vertical?: boolean; className?: string; tone?: "ivory" | "back" }) {
  const w = vertical ? 22 : 42;
  const h = vertical ? 42 : 22;
  const half = (v: number, ox: number, oy: number) =>
    PIPS[v].map(([c, r], i) => <rect key={`${ox}-${oy}-${i}`} x={ox + 4 + c * 5} y={oy + 4 + r * 5} width="3" height="3" fill="#2a2230" />);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" className={className} aria-hidden="true">
      <rect x="1" y="0" width={w - 2} height={h} fill="#241b36" />
      <rect x="0" y="1" width={w} height={h - 2} fill="#241b36" />
      <rect x="1" y="1" width={w - 2} height={h - 2} fill={tone === "back" ? "#4a3a66" : "#f6ecd8"} />
      {tone === "back" ? null : vertical ? <rect x="3" y={h / 2 - 1} width={w - 6} height="2" fill="#c9b99a" /> : <rect x={w / 2 - 1} y="3" width="2" height={h - 6} fill="#c9b99a" />}
      {tone === "back" ? null : vertical ? [half(a, 1, 1), half(b, 1, 21)] : [half(a, 1, 1), half(b, 21, 1)]}
      {tone === "back" ? <rect x={vertical ? 8 : 18} y={vertical ? 18 : 8} width="6" height="6" fill="#6d5a96" /> : null}
    </svg>
  );
}

export function DomBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<DomState>) {
  const s = match.state;
  const over = match.status !== "active";
  const [hand, setHand] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const myTurn = match.status === "active" && match.turn === me.id;

  // Your hand is private on the server: reload it whenever the game moves.
  useEffect(() => {
    let live = true;
    void supabase.rpc("dom_hand", { p_match: match.id }).then(({ data }) => live && Array.isArray(data) && setHand(data as string[]));
    return () => {
      live = false;
    };
  }, [supabase, match.id, match.seq]);

  const fits = (t: string, end: number | null) => end !== null && (Number(t[0]) === end || Number(t[1]) === end);
  const canLeft = (t: string) => s.left === null || fits(t, s.left);
  const canRight = (t: string) => s.right === null || fits(t, s.right);
  const playable = (t: string) => canLeft(t) || canRight(t);
  const anyPlayable = hand.some(playable);
  const theirHand = s.reveal?.[partner.id];
  const chainEmpty = s.chain.length === 0;

  const tap = (t: string) => {
    if (!myTurn || busy || over) return;
    if (!playable(t)) return;
    const l = canLeft(t);
    const r = canRight(t);
    if (chainEmpty || (l && !r)) void act("dom_play", { p_tile: t, p_side: "l" });
    else if (r && !l) void act("dom_play", { p_tile: t, p_side: "r" });
    else if (picked === t) setPicked(null);
    else setPicked(t);
  };
  const place = (side: "l" | "r") => {
    if (!picked) return;
    const t = picked;
    setPicked(null);
    void act("dom_play", { p_tile: t, p_side: side });
  };

  const sidePick = picked && myTurn;
  const lastTile = s.last?.kind === "play" ? s.last.tile : null;

  return (
    <div className="flex w-full max-w-3xl flex-col items-center gap-4">
      {/* their hand */}
      <div className="flex flex-col items-center gap-1.5">
        <p className="text-xs font-bold text-cream/70">
          {partner.displayName} · {s.counts[partner.id] ?? 0} tiles · yard {s.yard}
        </p>
        <div className="flex flex-wrap justify-center gap-1">
          {theirHand
            ? theirHand.map((t) => <Domino key={t} a={Number(t[0])} b={Number(t[1])} className="h-7 w-[3.4rem]" />)
            : Array.from({ length: s.counts[partner.id] ?? 0 }, (_, i) => <Domino key={i} a={0} b={0} tone="back" className="h-7 w-[3.4rem]" />)}
        </div>
      </div>

      {/* the chain */}
      <div className="flex min-h-[9rem] w-full flex-wrap content-center items-center justify-center gap-1 rounded-2xl bg-[#1b3a34] p-3 ring-1 ring-white/10" aria-label="Dominoes on the table">
        {sidePick && !chainEmpty && canLeft(picked) ? (
          <button type="button" onClick={() => place("l")} aria-label="Play on the left end" className="grid h-10 w-10 place-items-center rounded-full bg-sun text-sm font-bold text-[#241b36] hover:brightness-110">
            ◂ {s.left}
          </button>
        ) : null}
        {chainEmpty ? <p className="text-sm text-cream/60">{myTurn ? "You start. Play any tile." : `${partner.displayName} starts…`}</p> : null}
        {s.chain.map((t, i) => {
          const double = t[0] === t[1];
          return (
            <motion.span key={`${i}-${t}`} initial={reduceMotion ? false : { scale: 0.6, opacity: 0, y: -14 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 26 }} className={`inline-block ${lastTile === t ? "drop-shadow-[0_0_6px_rgba(242,195,107,0.8)]" : ""}`}>
              <Domino a={Number(t[0])} b={Number(t[1])} vertical={double} className={double ? "h-[3.4rem] w-7" : "h-7 w-[3.4rem]"} />
            </motion.span>
          );
        })}
        {sidePick && !chainEmpty && canRight(picked) ? (
          <button type="button" onClick={() => place("r")} aria-label="Play on the right end" className="grid h-10 w-10 place-items-center rounded-full bg-sun text-sm font-bold text-[#241b36] hover:brightness-110">
            {s.right} ▸
          </button>
        ) : null}
      </div>

      {/* what you can do */}
      <div className="min-h-10">
        {myTurn && !anyPlayable && s.yard > 0 ? (
          <button type="button" disabled={busy} onClick={() => void act("dom_draw", {})} className="rounded-full bg-rose px-6 py-2.5 text-sm font-bold text-white hover:bg-rose-deep">
            Nothing fits. Draw from the yard
          </button>
        ) : null}
        {myTurn && !anyPlayable && s.yard === 0 && hand.length > 0 ? (
          <button type="button" disabled={busy} onClick={() => void act("dom_pass", {})} className="rounded-full bg-white/15 px-6 py-2.5 text-sm font-bold hover:bg-white/25">
            Nothing fits. Pass
          </button>
        ) : null}
        {sidePick ? <p className="text-sm font-bold text-sun">Which end?</p> : null}
        {s.last?.kind === "draw" && !myTurn && !over ? <p className="text-sm text-cream/70">{partner.displayName} drew a tile.</p> : null}
        {s.last?.kind === "pass" && !over ? <p className="text-sm text-cream/70">{s.last.by === me.id ? "You" : partner.displayName} passed.</p> : null}
        {over && s.blocked ? <p className="text-sm text-cream/70">Nobody can move. Lightest hand wins.</p> : null}
      </div>

      {/* your hand */}
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Your tiles">
        {hand.map((t) => {
          const ok = myTurn && playable(t) && !over;
          return (
            <motion.button
              key={t}
              type="button"
              disabled={!ok || busy}
              onClick={() => tap(t)}
              aria-label={`Tile ${t[0]} and ${t[1]}`}
              aria-pressed={picked === t}
              layout={!reduceMotion}
              whileHover={ok && !reduceMotion ? { y: -6 } : undefined}
              whileTap={ok && !reduceMotion ? { scale: 0.94 } : undefined}
              animate={{ y: picked === t ? -12 : 0, opacity: !over && myTurn && !playable(t) ? 0.45 : 1 }}
              className={`rounded-md ${picked === t ? "drop-shadow-[0_0_8px_rgba(242,195,107,0.9)]" : ok ? "cursor-pointer drop-shadow-[0_0_5px_rgba(242,195,107,0.35)]" : "cursor-default"}`}
            >
              <Domino a={Number(t[0])} b={Number(t[1])} className="h-10 w-[4.8rem] sm:h-12 sm:w-[5.8rem]" />
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
