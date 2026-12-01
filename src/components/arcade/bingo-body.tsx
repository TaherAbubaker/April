"use client";

import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { useServerClock } from "@/components/arcade/use-server-clock";
import type { BgState } from "@/features/arcade/classics";
import { sfx } from "@/features/arcade/sfx";

const LETTERS = ["B", "I", "N", "G", "O"];
const letterOf = (n: number) => LETTERS[Math.min(4, Math.floor((n - 1) / 15))];
const LINES = [
  [0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12, 17, 22], [3, 8, 13, 18, 23], [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24], [4, 8, 12, 16, 20],
];

export function BingoBody({ match, me, partner, act, supabase, refresh, reduceMotion }: BodyProps<BgState>) {
  const s = match.state;
  const over = match.status !== "active";
  const now = useServerClock(supabase);
  const [card, setCard] = useState<number[] | null>(null);
  const [stamps, setStamps] = useState<number[]>([]);
  const [shake, setShake] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [tick, setTick] = useState(0);
  const called = new Set(s.called);

  useEffect(() => {
    let alive = true;
    void supabase.rpc("bg_view", { p_match: match.id }).then(({ data }) => {
      const v = data as { card?: number[]; marks?: number[] } | null;
      if (!alive || !v) return;
      if (Array.isArray(v.card)) setCard(v.card);
      if (Array.isArray(v.marks)) setStamps(v.marks);
    });
    return () => {
      alive = false;
    };
  }, [supabase, match.id]);

  // Whoever's screen notices the next ball is due asks for it; the server hands out one per timer.
  useEffect(() => {
    if (over) return;
    const id = setInterval(() => {
      setTick((t) => t + 1);
      if (now() / 1000 >= s.next_at) void supabase.rpc("bg_draw", { p_match: match.id }).then(() => refresh?.());
    }, 400);
    return () => clearInterval(id);
  }, [over, now, s.next_at, supabase, match.id, refresh]);

  const stamped = new Set(stamps);
  const ballSeen = useRef(s.called.length);
  useEffect(() => {
    if (s.called.length > ballSeen.current) sfx.reveal();
    ballSeen.current = s.called.length;
  }, [s.called.length]);
  const marked = (n: number) => n === 0 || stamped.has(n);
  const tap = (n: number) => {
    if (over || n <= 0 || stamped.has(n)) return;
    if (!called.has(n)) {
      setShake(n);
      setTimeout(() => setShake(null), 500);
      return;
    }
    sfx.pop();
    setStamps((m) => [...m, n]);
    void act("bg_mark", { p_n: n });
  };
  const lineCells = new Set<number>();
  if (card) for (const l of LINES) if (l.every((i) => marked(card[i]))) l.forEach((i) => lineCells.add(i));
  const hasLine = lineCells.size > 0;
  const lastBall = s.last.kind === "ball" || s.called.length ? s.called[s.called.length - 1] : null;
  const wait = Math.max(0, Math.ceil(s.next_at - now() / 1000));
  void tick;

  const claim = async () => {
    if (locked || over) return;
    if (!hasLine) {
      setLocked(true);
      setTimeout(() => setLocked(false), 2500);
    }
    await act("bg_claim", {});
  };

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <div className="flex items-center gap-4">
        <motion.div
          key={lastBall ?? "none"}
          initial={reduceMotion ? false : { y: -30, scale: 0.4, rotate: -90 }}
          animate={{ y: 0, scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 240, damping: 14 }}
          className="grid size-24 place-items-center rounded-full border-4 border-[#f2c94c] bg-[#fff7e8] text-[#2b2233] shadow-xl"
          role="img"
          aria-label={lastBall ? `Ball ${letterOf(lastBall)} ${lastBall}` : "No ball yet"}
        >
          {lastBall ? (
            <span className="text-center leading-none">
              <span className="block text-sm font-bold text-rose-deep">{letterOf(lastBall)}</span>
              <span className="text-4xl font-extrabold tabular-nums">{lastBall}</span>
            </span>
          ) : (
            <span className="text-3xl">🎱</span>
          )}
        </motion.div>
        <div className="text-sm text-cream/80">
          <p>{s.called.length} of 75 called</p>
          {!over ? <p className="text-cream/60">{wait > 0 ? `Next ball in ${wait}…` : "Calling…"}</p> : null}
          <p className="mt-1 flex flex-wrap gap-1">
            {s.called.slice(-6, -1).reverse().map((n) => (
              <span key={n} className="rounded-full bg-white/15 px-2 py-0.5 text-xs">{letterOf(n)}{n}</span>
            ))}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-[#fff7e8] p-2.5 shadow-xl" aria-label="Your bingo card">
        <div className="grid grid-cols-5 gap-1.5">
          {LETTERS.map((l) => (
            <div key={l} className="grid h-7 place-items-center rounded-md bg-rose-deep text-sm font-bold text-white">{l}</div>
          ))}
          {(card ?? Array.from({ length: 25 }, () => -1)).map((n, i) => {
            const on = n > -1 && marked(n);
            return (
              <button
                key={i}
                type="button"
                disabled={n < 1 || over}
                onClick={() => tap(n)}
                aria-label={n === 0 ? "Free square" : n > 0 ? `${letterOf(n)} ${n}${on ? ", marked" : ""}` : "…"}
                className={`relative grid size-14 place-items-center rounded-lg font-bold tabular-nums text-xl transition-transform active:scale-95 sm:size-16 ${on ? (lineCells.has(i) ? "bg-[#f2c94c] text-[#2b2233]" : "bg-[#f0a3b5] text-[#2b2233]") : "bg-white text-[#2b2233]"} ${shake === n && !reduceMotion ? "animate-[wiggle_0.3s_ease-in-out_2]" : ""}`}
              >
                {n === 0 ? "★" : n > 0 ? n : ""}
                {on && n > 0 ? <span className="pointer-events-none absolute inset-1 rounded-full border-4 border-[#c2415a]/70" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      </div>

      {!over ? (
        <button
          type="button"
          onClick={() => void claim()}
          disabled={locked}
          className={`rounded-full px-10 py-3 text-xl font-bold shadow-lg ${hasLine ? "animate-pulse bg-[#f2c94c] text-[#2b2233]" : "bg-white/15 text-cream"} disabled:opacity-50`}
        >
          {locked ? "Not yet…" : "BINGO!"}
        </button>
      ) : (
        <p className="text-sm text-cream/75">{match.winner === me.id ? "You shouted first!" : match.winner ? `${partner.displayName} shouted first.` : ""}</p>
      )}
      <p className="text-xs text-cream/60">Tap each number on your card when it is called. First to a full row, column or diagonal wins. Shout it before they do.</p>
    </div>
  );
}
