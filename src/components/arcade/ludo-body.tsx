"use client";

import { Dice5 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Die } from "@/components/arcade/dice";
import { STEP_MS, useWalker, type WalkPt } from "@/components/arcade/walker";
import type { BodyProps } from "@/components/arcade/sea-body";
import { LUDO_HOME, LUDO_SAFE, LUDO_TRACK, ludoLegal, ludoPoint, ludoSteps } from "@/features/arcade/boards";
import type { LdState } from "@/features/arcade/classics";
import { sfx } from "@/features/arcade/sfx";

const COLORS = [
  { main: "#e0524d", light: "#f6b4b0", dark: "#8f2c2a", name: "red" },
  { main: "#4f8fe0", light: "#b3d1f6", dark: "#2a5190", name: "blue" },
];

function Token({ rest, path, moveKey, reduce, color, legal, label, onPick }: { rest: { x: number; y: number }; path: WalkPt[] | null; moveKey: string; reduce: boolean; color: (typeof COLORS)[number]; legal: boolean; label: string; onPick?: () => void }) {
  const { pt, walking, steps } = useWalker(rest, path, moveKey, reduce, 0);
  const hop = walking && steps % 2 === 1 ? -0.22 : 0;
  return (
    <g
      role={legal ? "button" : undefined}
      aria-label={label}
      tabIndex={legal ? 0 : undefined}
      onClick={legal ? onPick : undefined}
      onKeyDown={legal ? (e) => (e.key === "Enter" || e.key === " ") && onPick?.() : undefined}
      style={{ cursor: legal ? "pointer" : "default", transform: `translate(${pt.x}px, ${pt.y + hop}px)`, transition: reduce ? undefined : `transform ${walking ? STEP_MS.step : 300}ms ${walking ? "linear" : "ease"}` }}
    >
      {legal ? <circle cx="0" cy="0" r="0.62" fill="none" stroke="#fff3dc" strokeWidth="0.1" strokeDasharray="0.25 0.2"><animate attributeName="r" values="0.55;0.68;0.55" dur="1s" repeatCount="indefinite" /></circle> : null}
      {walking ? <ellipse cx="0" cy="0.5" rx="0.36" ry="0.1" fill="rgba(0,0,0,0.3)" /> : null}
      <circle cx="0" cy="0.08" r="0.42" fill={color.dark} />
      <circle cx="0" cy="0" r="0.42" fill={color.main} stroke="#2b2233" strokeWidth="0.07" />
      <circle cx="-0.13" cy="-0.13" r="0.12" fill={color.light} />
    </g>
  );
}

export function LudoBody({ match, me, partner, act, reduceMotion }: BodyProps<LdState>) {
  const s = match.state;
  const over = match.status !== "active";
  const myTurn = match.turn === me.id && !over;
  const mySide = s.sides[me.id] ?? 0;
  const theirSide = s.sides[partner.id] ?? 1;
  const mine = s.tokens[me.id] ?? [-1, -1, -1, -1];
  const theirs = s.tokens[partner.id] ?? [-1, -1, -1, -1];
  const legal = myTurn && s.phase === "move" && s.roll ? ludoLegal(mine, s.roll) : [];
  const last = s.last;
  const who = (id?: string) => (id === me.id ? "You" : partner.displayName);
  const note =
    last.kind === "nomove" ? `${who(last.by)} rolled a ${last.roll}. No move.` :
    last.kind === "rolled" ? `${who(last.by)} rolled a ${last.roll}.${last.by === me.id ? " Pick a token." : ""}` :
    last.kind === "moved" ? `${who(last.by)} moved ${last.roll}${last.captured ? ` and sent ${last.captured > 1 ? "tokens" : "a token"} home!` : last.to === LUDO_HOME ? " and got a token home!" : "."}${last.roll === 6 && !over ? " A six: roll again." : ""}` :
    "Roll a one or a six to bring a token out.";

  // Sounds for the happy and sad moments (the steps themselves are made by the walking tokens).
  const seenSeq = useRef(match.seq);
  useEffect(() => {
    if (seenSeq.current === match.seq) return;
    seenSeq.current = match.seq;
    const l = match.state.last;
    if (l.kind !== "moved") return;
    const steps = ludoSteps(l.from ?? 0, l.to ?? 0).length;
    const t = setTimeout(() => {
      if (l.captured) sfx.pop();
      else if (l.to === LUDO_HOME) sfx.cheer();
    }, steps * STEP_MS.step + 100);
    return () => clearTimeout(t);
  }, [match.seq, match.state.last]);

  const tokens = [
    ...mine.map((p, i) => ({ owner: "me" as const, side: mySide, p, i })),
    ...theirs.map((p, i) => ({ owner: "them" as const, side: theirSide, p, i })),
  ];
  // Tokens sharing a square are nudged apart.
  const keyOf = (t: { side: number; p: number; i: number }) => {
    const pt = ludoPoint(t.side, t.p, t.i);
    return `${pt.x},${pt.y}`;
  };
  const seen: Record<string, number> = {};

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <svg viewBox="-0.2 -0.2 15.4 15.4" className="w-full max-w-[min(94vw,60vh)] rounded-xl shadow-lg ring-2 ring-white/20" role="img" aria-label="Ludo board" shapeRendering="geometricPrecision">
        <rect x="-0.2" y="-0.2" width="15.4" height="15.4" fill="#fff3dc" />
        {/* yards */}
        <rect x="0" y="9" width="6" height="6" fill={COLORS[0].light} stroke={COLORS[0].main} strokeWidth="0.12" />
        <rect x="9" y="0" width="6" height="6" fill={COLORS[1].light} stroke={COLORS[1].main} strokeWidth="0.12" />
        <rect x="0" y="0" width="6" height="6" fill="#efe3cc" />
        <rect x="9" y="9" width="6" height="6" fill="#efe3cc" />
        {[[1, 10], [3, 10], [1, 12], [3, 12]].map(([x, y], i) => <circle key={`ya${i}`} cx={x + 1} cy={y + 1} r="0.6" fill={COLORS[0].main} opacity="0.35" />)}
        {[[10, 1], [12, 1], [10, 3], [12, 3]].map(([x, y], i) => <circle key={`yb${i}`} cx={x + 1} cy={y + 1} r="0.6" fill={COLORS[1].main} opacity="0.35" />)}
        {/* the track */}
        {LUDO_TRACK.map((c, i) => (
          <g key={i}>
            <rect x={c.x} y={c.y} width="1" height="1" fill={i === 0 ? COLORS[0].light : i === 26 ? COLORS[1].light : "#fffaf0"} stroke="#cdbb97" strokeWidth="0.06" />
            {LUDO_SAFE.includes(i) ? <text x={c.x + 0.5} y={c.y + 0.74} fontSize="0.7" textAnchor="middle" fill={i % 26 === 0 ? (i === 0 ? COLORS[0].main : COLORS[1].main) : "#c9a64a"}>★</text> : null}
          </g>
        ))}
        {/* home columns */}
        {Array.from({ length: 5 }, (_, k) => <rect key={`ha${k}`} x="7" y={13 - k} width="1" height="1" fill={COLORS[0].light} stroke={COLORS[0].main} strokeWidth="0.06" />)}
        {Array.from({ length: 5 }, (_, k) => <rect key={`hb${k}`} x="7" y={1 + k} width="1" height="1" fill={COLORS[1].light} stroke={COLORS[1].main} strokeWidth="0.06" />)}
        {/* the middle */}
        <polygon points="6,6 9,6 7.5,7.5" fill={COLORS[1].main} />
        <polygon points="6,9 9,9 7.5,7.5" fill={COLORS[0].main} />
        <polygon points="6,6 6,9 7.5,7.5" fill="#f2c94c" />
        <polygon points="9,6 9,9 7.5,7.5" fill="#6fcf97" />
        {tokens.map((t) => {
          const pt = ludoPoint(t.side, t.p, t.i);
          const k = keyOf(t);
          const n = (seen[k] = (seen[k] ?? 0) + 1) - 1;
          const off = t.p === -1 ? 0 : n * 0.14;
          const isLegal = t.owner === "me" && legal.includes(t.i);
          const ownerId = t.owner === "me" ? me.id : partner.id;
          const moved = last.kind === "moved" && last.by === ownerId && last.token === t.i && last.from !== undefined && last.to !== undefined;
          const path: WalkPt[] | null = moved ? ludoSteps(last.from as number, last.to as number).map((p) => {
            const q = ludoPoint(t.side, p, t.i);
            return { x: q.x + 0.5, y: q.y + 0.5, t: "step" as const };
          }) : null;
          return (
            <Token
              key={`${t.owner}${t.i}`}
              rest={{ x: pt.x + 0.5 + off, y: pt.y + 0.5 - off }}
              path={path}
              moveKey={moved ? `m${match.seq}` : "idle"}
              reduce={reduceMotion}
              color={COLORS[t.side] ?? COLORS[0]}
              legal={isLegal}
              label={`${t.owner === "me" ? "Your" : `${partner.displayName}'s`} token ${t.i + 1}${isLegal ? ", tap to move" : ""}`}
              onPick={() => void act("ld_move", { p_token: t.i })}
            />
          );
        })}
      </svg>
      <div className="flex items-center gap-4">
        <Die value={s.roll ?? last.roll ?? null} rollKey={last.kind === "moved" ? `r${match.seq - 1}` : `r${match.seq}`} reduce={reduceMotion} size={60} />
        <div className="flex flex-col gap-2">
          <p className="max-w-[16rem] text-sm text-cream/85" aria-live="polite">{note}</p>
          {myTurn && s.phase === "roll" ? (
            <button type="button" onClick={() => void act("ld_roll", {})} className="flex items-center justify-center gap-2 rounded-full bg-rose-deep px-6 py-2.5 font-bold text-white">
              <Dice5 className="size-5" /> Roll
            </button>
          ) : null}
          {myTurn && s.phase === "move" ? <p className="text-sm font-bold text-sun">Tap a glowing token.</p> : null}
        </div>
      </div>
      <p className="text-xs text-cream/70">
        You are {COLORS[mySide].name} · home: {mine.filter((p) => p === LUDO_HOME).length}/4 · {partner.displayName}: {theirs.filter((p) => p === LUDO_HOME).length}/4
      </p>
    </div>
  );
}
