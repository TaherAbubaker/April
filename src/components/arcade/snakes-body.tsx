"use client";

import { Dice5 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Die } from "@/components/arcade/dice";
import type { BodyProps } from "@/components/arcade/sea-body";
import { STEP_MS, useMounted, useSprites, useWalker, type SpriteUrls, type WalkPt } from "@/components/arcade/walker";
import { slCell, slCentre, slMap, slSnake, slWalk } from "@/features/arcade/boards";
import type { SlState } from "@/features/arcade/classics";
import { sfx } from "@/features/arcade/sfx";
import type { AvatarConfig } from "@/features/room/types";

const C = 10; // a square is 10 units wide in the SVG
const W = 5.4; // sprite size on the board
const H = 8.5;

function Ladder({ from, to }: { from: number; to: number }) {
  const a = slCentre(from);
  const b = slCentre(to);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const nx = (-(b.y - a.y) / len) * 1.6;
  const ny = ((b.x - a.x) / len) * 1.6;
  const rungs = Math.max(2, Math.floor(len / 5));
  return (
    <g stroke="#8a5a34" strokeWidth="0.9" strokeLinecap="square">
      <line x1={a.x + nx} y1={a.y + ny} x2={b.x + nx} y2={b.y + ny} />
      <line x1={a.x - nx} y1={a.y - ny} x2={b.x - nx} y2={b.y - ny} />
      {Array.from({ length: rungs }, (_, i) => {
        const t = (i + 0.5) / rungs;
        const cx = a.x + (b.x - a.x) * t;
        const cy = a.y + (b.y - a.y) * t;
        return <line key={i} x1={cx + nx} y1={cy + ny} x2={cx - nx} y2={cy - ny} strokeWidth="0.7" />;
      })}
    </g>
  );
}

function Snake({ from, to }: { from: number; to: number }) {
  const { a, d } = slSnake(from, to);
  return (
    <g>
      <path d={d} fill="none" stroke="#2f7d4f" strokeWidth="2.4" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#6fcf97" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="1.6 1.6" />
      <rect x={a.x - 1.8} y={a.y - 1.8} width="3.6" height="3.6" fill="#2f7d4f" />
      <rect x={a.x - 1} y={a.y - 1} width="0.8" height="0.8" fill="#fff" />
      <rect x={a.x + 0.4} y={a.y - 1} width="0.8" height="0.8" fill="#fff" />
      <rect x={a.x - 0.4} y={a.y + 0.6} width="0.8" height="1.2" fill="#e0524d" />
    </g>
  );
}

/** One player's real pixel character, walking square by square. */
function Pawn({ sprites, rest, path, moveKey, reduce, offset, ring }: { sprites: SpriteUrls | null; rest: { x: number; y: number }; path: WalkPt[] | null; moveKey: string; reduce: boolean; offset: number; ring: string }) {
  const { pt, walking, phase, steps } = useWalker(rest, path, moveKey, reduce);
  const url = !sprites ? null : walking ? (steps % 2 ? sprites.walk0 : sprites.walk1) : sprites.idle;
  const x = pt.x + offset - W / 2;
  const y = pt.y + 3.6 - H;
  return (
    <g style={{ transform: `translate(${x}px, ${y}px)`, transition: reduce ? undefined : `transform ${walking ? (phase ? STEP_MS[phase] : 200) : 250}ms linear` }}>
      <ellipse cx={W / 2} cy={H - 0.2} rx={W * 0.42} ry="0.9" fill="rgba(0,0,0,0.28)" />
      <circle cx={W / 2} cy={H - 0.3} r={W * 0.55} fill="none" stroke={ring} strokeWidth="0.5" opacity="0.9" />
      {url ? <image href={url} width={W} height={H} style={{ imageRendering: "pixelated", transform: walking && phase === "step" ? "translateY(-0.9px)" : undefined, transition: "transform 100ms" }} /> : <circle cx={W / 2} cy={H / 2} r="2.4" fill={ring} />}
    </g>
  );
}

export function SnakesBody({ match, me, partner, act, reduceMotion }: BodyProps<SlState>) {
  const s = match.state;
  const over = match.status !== "active";
  const myTurn = match.turn === me.id && !over;
  const last = s.last;
  const map = slMap(s.map);
  const mounted = useMounted();
  const mySprites = useSprites(me.avatar as AvatarConfig);
  const theirSprites = useSprites(partner.avatar as AvatarConfig);
  const who = (id?: string) => (id === me.id ? "You" : partner.displayName);
  const note =
    last.kind === "move" || last.kind === "ladder" || last.kind === "snake" || last.kind === "bounce"
      ? `${who(last.by)} rolled a ${last.roll}${last.kind === "ladder" ? " and climbed a ladder!" : last.kind === "snake" ? " and slid down a snake!" : last.kind === "bounce" ? ". Too far, stay put." : "."}${last.roll === 6 && !over ? " A six: roll again!" : ""}`
      : "Roll to start";
  const rollKey = `${match.seq}-${last.by ?? ""}-${last.roll ?? 0}`;
  const myPos = s.pos[me.id] || 0;
  const theirPos = s.pos[partner.id] || 0;
  const rest = (pos: number) => slCentre(Math.max(1, pos));
  const same = myPos === theirPos && myPos > 0;

  // The mover's token walks the move that was just made; the other one stays put.
  const walk = (id: string): { path: WalkPt[] | null; key: string } => {
    if (last.by !== id || !last.roll || last.kind === "start") return { path: null, key: "idle" };
    return { path: slWalk(s.map, last.from ?? 0, last.roll, last.kind ?? "move"), key: `m${match.seq}` };
  };
  const mine = walk(me.id);
  const theirs = walk(partner.id);

  // A short sound for the end of a move: a fanfare for the finish.
  const finished = useRef(false);
  useEffect(() => {
    if (over && !finished.current) {
      finished.current = true;
      sfx.fanfare();
    }
  }, [over]);

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <p className="text-xs font-bold uppercase tracking-wide text-cream/60">{map.name} board</p>
      <svg viewBox="0 0 100 100" className="w-full max-w-[min(92vw,58vh)] rounded-lg shadow-lg ring-2 ring-white/20" role="img" aria-label={`Snakes and Ladders board, ${map.name}`} shapeRendering="geometricPrecision">
        {Array.from({ length: 100 }, (_, i) => {
          const sq = i + 1;
          const { x, y } = slCell(sq);
          const dark = (x + y) % 2 === 0;
          return (
            <g key={sq}>
              <rect x={x * C} y={y * C} width={C} height={C} fill={sq === 100 ? "#f2c94c" : dark ? "#f6e3c0" : "#fff3dc"} />
              <text x={x * C + 1} y={y * C + 3.4} fontSize="2.8" fill="#8a7a5c" fontFamily="monospace">{sq}</text>
            </g>
          );
        })}
        {Object.entries(map.ladders).map(([f, t]) => <Ladder key={`l${f}`} from={Number(f)} to={t} />)}
        {Object.entries(map.snakes).map(([f, t]) => <Snake key={`s${f}`} from={Number(f)} to={t} />)}
        {mounted ? (
          <>
            <Pawn sprites={theirSprites} rest={rest(theirPos)} path={theirs.path} moveKey={theirs.key} reduce={reduceMotion} offset={same ? 2.6 : 0} ring="#f2c36b" />
            <Pawn sprites={mySprites} rest={rest(myPos)} path={mine.path} moveKey={mine.key} reduce={reduceMotion} offset={same ? -2.6 : 0} ring="#f0a3b5" />
          </>
        ) : null}
      </svg>
      <div className="flex items-center gap-4">
        <Die value={last.roll ?? null} rollKey={rollKey} reduce={reduceMotion} size={64} />
        <div className="flex flex-col gap-2">
          <p className="max-w-[16rem] text-sm text-cream/85" aria-live="polite">{note}</p>
          {myTurn ? (
            <button type="button" onClick={() => void act("sl_roll", {})} className="flex items-center justify-center gap-2 rounded-full bg-rose-deep px-6 py-2.5 font-bold text-white">
              <Dice5 className="size-5" /> Roll
            </button>
          ) : null}
        </div>
      </div>
      <p className="text-xs text-cream/70">
        <span className="mr-1 inline-block size-3 rounded-full bg-[#f0a3b5] align-middle" /> {me.displayName} on {myPos} ·{" "}
        <span className="mr-1 inline-block size-3 rounded-full bg-[#f2c36b] align-middle" /> {partner.displayName} on {theirPos}
      </p>
    </div>
  );
}
