"use client";

import { motion } from "framer-motion";
import { Hammer } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { IbState } from "@/features/arcade/classics";
import { sfx } from "@/features/arcade/sfx";

/** Ice Break. A penguin on a little ice platform; hammer one block each turn; make it fall and you lose.
 *  The rules run on the server. Everything that moves here (hammer, shards, falling blocks, the splash) is just for show. */

const BW = 22; // block width
const BH = 14; // block height
const X0 = 18; // left edge of the platform
const SEA = 84; // y of the bottom of row 0
const COLS = 6;
const ROWS = 3;

const PENGUIN = [
  "...kkkk...",
  "..kkkkkk..",
  "..kwwwwk..",
  "..wewwew..",
  "..wcoocw..",
  ".kkwwwwkk.",
  ".kkwwwwkk.",
  "kkkwwwwkkk",
  ".kkwwwwkk.",
  "..kwwwwk..",
  "...kkkk...",
  "..oo..oo..",
];
const PCOL: Record<string, string> = { k: "#1d2433", w: "#fff7ea", e: "#1d2433", c: "#f4a6b4", o: "#f2a03a" };
const PS = 2; // pixel size of the penguin

function Penguin({ worried }: { worried: boolean }) {
  const rects: React.ReactNode[] = [];
  PENGUIN.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === ".") { x++; continue; }
      let n = 1;
      while (x + n < row.length && row[x + n] === ch) n++;
      rects.push(<rect key={`${x}-${y}`} x={x * PS} y={y * PS} width={n * PS} height={PS} fill={PCOL[ch]} />);
      x += n;
    }
  });
  return (
    <g>
      {rects}
      {worried ? <rect x={2 * PS} y={2 * PS} width={PS} height={PS} fill="#fff7ea" /> : null}
    </g>
  );
}

/** A tiny seeded random, so the shards look different each time without randomness during render. */
const rng = (seed: number) => {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 1) >>> 0;
    return (s % 10000) / 10000;
  };
};

interface Fx {
  id: number;
  last: IbState["last"];
}

const cellX = (c: number) => X0 + c * BW;
const cellY = (r: number) => SEA - (r + 1) * BH;

export function IceBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<IbState>) {
  const over = match.status !== "active";
  const myTurn = match.status === "active" && match.turn === me.id;
  const [view, setView] = useState<IbState>(match.state);
  const [fx, setFx] = useState<Fx | null>(null);
  const [sel, setSel] = useState<{ c: number; r: number } | null>(null);
  const [showEnd, setShowEnd] = useState(false);
  const seen = useRef(match.seq);
  const latest = useRef(match.state);
  const alive = useRef(true);

  useEffect(() => {
    latest.current = match.state;
  });
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // A new move arrives: play the hammer first, then show the new ice.
  useEffect(() => {
    if (match.seq === seen.current) return;
    seen.current = match.seq;
    const next = latest.current;
    const id = match.seq;
    const later = (ms: number, fn: () => void) => window.setTimeout(() => { if (alive.current) fn(); }, ms);
    later(0, () => {
      setSel(null);
      if (next.last.kind !== "start") setFx({ id, last: next.last });
      const k = next.last.kind;
      if (k === "start") return;
      sfx.iceTap();
      later(220, () => {
        if (k === "crack") sfx.iceCrack();
        if (k === "break") sfx.iceCrunch();
        if (k === "chain") { sfx.iceCrunch(); later(120, () => sfx.iceRumble()); }
        if (k === "fall") { sfx.iceCrunch(); later(150, () => sfx.iceRumble()); later(750, () => sfx.squeak()); later(1150, () => sfx.splash()); }
      });
    });
    later(reduceMotion ? 0 : 300, () => setView(next));
  }, [match.seq, reduceMotion]);

  useEffect(() => {
    if (!view.fallen) return;
    const t = window.setTimeout(() => setShowEnd(true), reduceMotion ? 300 : 1900);
    return () => window.clearTimeout(t);
  }, [view.fallen, reduceMotion]);

  const heights = useMemo(
    () => Array.from({ length: COLS }, (_, c) => Array.from({ length: ROWS }, (_, r) => (view.grid[r]?.[c] ?? ".") !== ".").filter(Boolean).length),
    [view.grid],
  );
  const h2 = heights[2];
  const h3 = heights[3];
  const feet = SEA - Math.max(h2, h3) * BH;
  const tilt = Math.max(-14, Math.min(14, (h2 - h3) * 7));
  const dropAt = useMemo(() => {
    const m = new Map<string, number>();
    for (const [c, from, to] of view.last.drops ?? []) m.set(`${c}-${to}`, from - to);
    return m;
  }, [view.last.drops]);

  const fell = view.fallen;
  const shiver = view.shiver;
  const loose = view.loose;

  const hit = () => {
    if (!sel || !myTurn || busy) return;
    void act("ib_hit", { p_col: sel.c, p_row: sel.r });
  };
  const pick = (c: number, r: number) => {
    if (!myTurn || busy || over) return;
    sfx.tick();
    setSel({ c, r });
  };
  const onKey = (e: KeyboardEvent, c: number, r: number) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(c, r); }
  };

  const loser = fell ? view.last.by : undefined;
  const iLost = loser === me.id;
  const looseLeft = loose ? loose.join("").split("L").length - 1 : 0;

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-3 pb-4">
      <motion.div
        className="w-full overflow-hidden rounded-3xl ring-1 ring-white/15"
        animate={!reduceMotion && fx && fx.last.kind !== "crack" ? { x: [0, -3, 3, -2, 1, 0] } : { x: 0 }}
        transition={{ duration: 0.35 }}
        key={fx ? `s${fx.id}` : "s0"}
      >
        <svg viewBox="0 0 168 112" className="block w-full" shapeRendering="crispEdges" role="img" aria-label="A penguin on a platform of ice blocks">
          <rect width="168" height="112" fill="#16314d" />
          <rect y="0" width="168" height="44" fill="#1a3b5c" />
          {[[14, 8], [40, 20], [70, 6], [102, 16], [128, 5], [152, 22], [28, 32]].map(([x, y], i) => (
            <rect key={i} x={x} y={y} width="1.5" height="1.5" fill="#fff7ea" opacity="0.7" />
          ))}
          <circle cx="146" cy="16" r="7" fill="#fff3cf" opacity="0.9" />
          <circle cx="143" cy="14" r="6" fill="#16314d" opacity="0.0" />
          <polygon points="0,84 22,66 36,76 52,60 70,84" fill="#2b5d86" opacity="0.5" />
          <polygon points="110,84 128,64 142,74 168,58 168,84" fill="#2b5d86" opacity="0.5" />

          {/* the platform */}
          {Array.from({ length: ROWS }, (_, r) =>
            Array.from({ length: COLS }, (_, c) => {
              const ch = view.grid[r]?.[c] ?? ".";
              if (ch === ".") return null;
              const x = cellX(c);
              const y = cellY(r);
              const drop = dropAt.get(`${c}-${r}`);
              const isSel = sel?.c === c && sel?.r === r;
              const wasLoose = loose?.[r]?.[c] === "L";
              return (
                <motion.g
                  key={`${c}-${r}${drop ? `-d${view.hits}` : ""}`}
                  initial={drop && !reduceMotion ? { y: -drop * BH } : false}
                  animate={{ y: 0 }}
                  transition={{ type: "spring", stiffness: 220, damping: 12, mass: 0.7, delay: 0.05 }}
                  role={myTurn && !over ? "button" : undefined}
                  tabIndex={myTurn && !over ? 0 : -1}
                  aria-label={`Block, row ${r + 1}, column ${c + 1}${ch === "1" ? ", cracked" : ""}`}
                  onClick={() => pick(c, r)}
                  onKeyDown={(e) => onKey(e, c, r)}
                  style={{ cursor: myTurn && !over ? "pointer" : "default", outline: "none" }}
                >
                  <rect x={x} y={y} width={BW} height={BH} fill="#9fd3ea" />
                  <rect x={x} y={y} width={BW} height="2" fill="#effbff" />
                  <rect x={x} y={y + 2} width="2" height={BH - 2} fill="#c9ecf8" />
                  <rect x={x + BW - 2} y={y + 2} width="2" height={BH - 2} fill="#6fb0cf" />
                  <rect x={x + 2} y={y + BH - 3} width={BW - 4} height="3" fill="#7fbad6" />
                  <rect x={x + 5} y={y + 5} width="4" height="2" fill="#effbff" opacity="0.6" />
                  {ch === "1" ? (
                    <g stroke="#3f7596" strokeWidth="1" fill="none">
                      <polyline points={`${x + 10},${y} ${x + 8},${y + 5} ${x + 12},${y + 8} ${x + 9},${y + BH}`} />
                      <polyline points={`${x + 12},${y + 8} ${x + 17},${y + 6} ${x + BW},${y + 9}`} />
                    </g>
                  ) : null}
                  {wasLoose ? <rect x={x + 1} y={y + 1} width={BW - 2} height={BH - 2} fill="none" stroke="#ffb347" strokeWidth="1" strokeDasharray="2 2" /> : null}
                  {isSel ? <rect x={x + 0.5} y={y + 0.5} width={BW - 1} height={BH - 1} fill="#ffd36a" fillOpacity="0.25" stroke="#ffd36a" strokeWidth="1.5" /> : null}
                </motion.g>
              );
            }),
          )}

          {/* the penguin */}
          <motion.g
            initial={false}
            animate={
              fell
                ? reduceMotion ? { opacity: 0 } : { x: [0, 6, 14], y: [0, -10, 70], rotate: [0, 60, 200], opacity: [1, 1, 0.9] }
                : { x: 0, y: 0, rotate: 0, opacity: 1 }
            }
            transition={fell ? { duration: reduceMotion ? 0.2 : 1.1, delay: reduceMotion ? 0 : 0.1, ease: "easeIn" } : { duration: 0 }}
            style={{ transformOrigin: "84px 80px" }}
          >
            <motion.g
              animate={{ y: feet - 24 + 1, rotate: tilt }}
              transition={{ type: "spring", stiffness: 140, damping: 11 }}
              style={{ transformOrigin: "84px 80px" }}
            >
              <motion.g
                animate={!reduceMotion && shiver > 0 && !fell ? { x: [0, -0.4 * shiver, 0.4 * shiver, 0] } : { x: 0 }}
                transition={shiver > 0 ? { duration: Math.max(0.12, 0.34 - shiver * 0.07), repeat: Infinity } : { duration: 0 }}
              >
                <g transform={`translate(${84 - 10} 0)`}>
                  <Penguin worried={shiver >= 2} />
                  {shiver >= 2 && !fell ? <rect x="21" y="6" width="2" height="3" fill="#6fd0ff" /> : null}
                  {shiver >= 3 && !fell ? (
                    <g>
                      <rect x="-5" y="-4" width="2" height="6" fill="#ffd36a" />
                      <rect x="-5" y="4" width="2" height="2" fill="#ffd36a" />
                    </g>
                  ) : null}
                </g>
              </motion.g>
            </motion.g>
          </motion.g>

          {/* shards */}
          {fx && !reduceMotion && (fx.last.kind === "break" || fx.last.kind === "chain" || fx.last.kind === "fall")
            ? (fx.last.broke ?? []).flatMap(([c, r], bi) => {
                const rand = rng(fx.id * 31 + bi * 7 + c);
                return Array.from({ length: 7 }, (_, i) => {
                  const dx = (rand() - 0.5) * 34;
                  const up = 8 + rand() * 18;
                  return (
                    <motion.rect
                      key={`${fx.id}-${bi}-${i}`}
                      x={cellX(c) + BW / 2 - 1.5}
                      y={cellY(r) + BH / 2 - 1.5}
                      width={2 + Math.floor(rand() * 3)}
                      height={2 + Math.floor(rand() * 2)}
                      fill={i % 3 === 0 ? "#effbff" : "#9fd3ea"}
                      initial={{ x: 0, y: 0, opacity: 1 }}
                      animate={{ x: dx, y: [0, -up, 46], opacity: [1, 1, 0] }}
                      transition={{ duration: 0.9, delay: 0.28, ease: "easeOut" }}
                    />
                  );
                });
              })
            : null}

          {/* the hammer */}
          {fx && fx.last.col !== undefined && fx.last.row !== undefined && !reduceMotion && fx.last.kind !== "start" ? (
            <motion.g
              key={`h${fx.id}`}
              initial={{ x: cellX(fx.last.col) + BW / 2 + 9, y: cellY(fx.last.row) + 16, rotate: 55, opacity: 1 }}
              animate={{ rotate: [55, 55, -25, -25], opacity: [1, 1, 1, 0] }}
              transition={{ duration: 0.65, times: [0, 0.1, 0.42, 1] }}
              style={{ transformOrigin: "0px 0px" }}
            >
              <rect x="-1.5" y="-20" width="3" height="20" fill="#a46a3a" />
              <rect x="-6" y="-25" width="12" height="7" fill="#8d97a8" />
              <rect x="-6" y="-25" width="12" height="2" fill="#cdd5e2" />
            </motion.g>
          ) : null}

          {/* the sea, and the splash */}
          <rect x="0" y="80" width="168" height="32" fill="#1f5f8f" opacity="0.62" />
          <rect x="0" y="80" width="168" height="2" fill="#cfeefa" opacity="0.5" />
          <rect x="0" y="100" width="168" height="12" fill="#143f63" opacity="0.7" />
          {fell && !reduceMotion
            ? [0, 1, 2, 3].map((i) => (
                <motion.rect
                  key={`b${i}`}
                  x={74 + i * 7}
                  y={90}
                  width="3"
                  height="3"
                  fill="#cfeefa"
                  initial={{ opacity: 0, y: 0 }}
                  animate={{ opacity: [0, 1, 0], y: -26 - i * 4 }}
                  transition={{ duration: 1.1, delay: 1.15 + i * 0.08 }}
                />
              ))
            : null}
          {fell && !reduceMotion ? (
            <motion.ellipse
              cx="86"
              cy="82"
              rx="4"
              ry="1.5"
              fill="none"
              stroke="#effbff"
              strokeWidth="1"
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: [0, 1, 0], scale: [0.4, 3, 5] }}
              transition={{ duration: 1.2, delay: 1.1 }}
              style={{ transformOrigin: "86px 82px" }}
            />
          ) : null}
        </svg>
      </motion.div>

      {over ? null : (
        <div className="flex w-full flex-col items-center gap-2" data-noshot>
          <button
            type="button"
            disabled={!myTurn || !sel || busy}
            onClick={hit}
            className="inline-flex items-center gap-2 rounded-full bg-rose px-6 py-3 text-base font-bold text-white shadow-lg hover:bg-rose-deep disabled:opacity-50"
          >
            <Hammer className="size-5" aria-hidden />
            {!myTurn ? `${partner.displayName}'s turn` : sel ? (view.grid[sel.r]?.[sel.c] === "1" || view.warm ? "Hammer it. It will break!" : "Hammer it") : "Pick a block"}
          </button>
          <p className="text-center text-xs text-cream/70">
            {view.warm ? "The ice is warming up. Every block breaks in one hit now." : "A cracked block breaks on the next hit. Watch out: a few blocks are secretly loose."}
          </p>
        </div>
      )}

      {over && showEnd ? (
        <motion.div
          data-noshot
          initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full rounded-2xl bg-white/10 p-4 text-center ring-1 ring-white/15"
        >
          {match.status === "abandoned" ? null : (
            <>
              <p className="font-display text-xl font-bold">{iLost ? "Oh no! Splash!" : `${partner.displayName}'s hit did it. Splash!`}</p>
              <p className="mt-1 text-sm text-cream/85">
                {iLost
                  ? "That hit sent the penguin for a swim. It forgives you. Probably."
                  : "The penguin is fine, just wet and a little dramatic. You win!"}
              </p>
              {looseLeft > 0 ? <p className="mt-1 text-xs text-cream/65">The blocks with a dashed gold edge were loose all along.</p> : null}
            </>
          )}
        </motion.div>
      ) : null}
    </div>
  );
}
