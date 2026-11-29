"use client";

import { Dice5 } from "lucide-react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { Die } from "@/components/arcade/dice";
import { SL_LADDERS, SL_SNAKES, slCell } from "@/features/arcade/boards";
import type { SlState } from "@/features/arcade/classics";

const C = 10; // a square is 10 units wide in the SVG

const centre = (sq: number) => {
  const { x, y } = slCell(sq);
  return { x: x * C + C / 2, y: y * C + C / 2 };
};

function Ladder({ from, to }: { from: number; to: number }) {
  const a = centre(from);
  const b = centre(to);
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
  const a = centre(from); // head
  const b = centre(to); // tail
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 5;
  const ny = (dx / len) * 5;
  const d = `M ${a.x} ${a.y} Q ${mx + nx} ${my + ny} ${mx} ${my} T ${b.x} ${b.y}`;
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

export function SnakesBody({ match, me, partner, act, reduceMotion }: BodyProps<SlState>) {
  const s = match.state;
  const over = match.status !== "active";
  const myTurn = match.turn === me.id && !over;
  const last = s.last;
  const who = (id?: string) => (id === me.id ? "You" : partner.displayName);
  const note =
    last.kind === "move" || last.kind === "ladder" || last.kind === "snake" || last.kind === "bounce"
      ? `${who(last.by)} rolled a ${last.roll}${last.kind === "ladder" ? " and climbed a ladder!" : last.kind === "snake" ? " and slid down a snake!" : last.kind === "bounce" ? ". Too far, stay put." : "."}${last.roll === 6 && !over ? " A six: roll again!" : ""}`
      : "Roll to start";
  const rollKey = `${last.by ?? ""}-${last.roll ?? 0}-${last.from ?? 0}-${s.pos[me.id]}-${s.pos[partner.id]}`;
  const mp = centre(Math.max(1, s.pos[me.id] || 1));
  const pp = centre(Math.max(1, s.pos[partner.id] || 1));
  const same = (s.pos[me.id] || 0) === (s.pos[partner.id] || 0);

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <svg viewBox="0 0 100 100" className="w-full max-w-[min(92vw,58vh)] rounded-lg shadow-lg ring-2 ring-white/20" role="img" aria-label="Snakes and Ladders board" shapeRendering="geometricPrecision">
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
        {Object.entries(SL_LADDERS).map(([f, t]) => <Ladder key={`l${f}`} from={Number(f)} to={t} />)}
        {Object.entries(SL_SNAKES).map(([f, t]) => <Snake key={`s${f}`} from={Number(f)} to={t} />)}
        <circle cx={pp.x + (same ? 2 : 0)} cy={pp.y} r="2.7" fill="#f2c36b" stroke="#2b2233" strokeWidth="0.6" style={{ transition: reduceMotion ? undefined : "all 0.6s ease" }} />
        <circle cx={mp.x - (same ? 2 : 0)} cy={mp.y} r="2.7" fill="#f0a3b5" stroke="#2b2233" strokeWidth="0.6" style={{ transition: reduceMotion ? undefined : "all 0.6s ease" }} />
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
        <span className="mr-1 inline-block size-3 rounded-full bg-[#f0a3b5] align-middle" /> {me.displayName} on {s.pos[me.id] || 0} ·{" "}
        <span className="mr-1 inline-block size-3 rounded-full bg-[#f2c36b] align-middle" /> {partner.displayName} on {s.pos[partner.id] || 0}
      </p>
    </div>
  );
}
