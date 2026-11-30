"use client";

import { Flower2, Leaf, Snowflake, Sprout, Sun, type LucideIcon } from "lucide-react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { snLegal } from "@/features/arcade/boards";
import type { SnState } from "@/features/arcade/classics";

const N = 7;
const SEASONS: { name: string; rule: string; Icon: LucideIcon; tint: string; board: string }[] = [
  { name: "Spring", rule: "Plant anywhere.", Icon: Sprout, tint: "#8fd18f", board: "#2f5a3f" },
  { name: "Summer", rule: "Grow next to one of yours.", Icon: Sun, tint: "#f2c94c", board: "#5a5a2a" },
  { name: "Autumn", rule: "Pull up one of theirs.", Icon: Leaf, tint: "#e2863d", board: "#5a3a2a" },
  { name: "Winter", rule: "Shelter a new plant. Frost takes the lonely.", Icon: Snowflake, tint: "#bfe4ff", board: "#2a3f5a" },
];
const COLOR = { a: "#f0a3b5", b: "#f2c36b" } as const;

export function SeasonsBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<SnState>) {
  const s = match.state;
  const over = match.status !== "active";
  const myTurn = match.turn === me.id && !over;
  const sea = SEASONS[Math.floor(Math.min(s.ply, s.plies - 1) / 2) % 4];
  const myMark = s.marks[me.id];
  const legal = new Set(myTurn ? snLegal(s.board, s.ply, myMark) : []);
  const count = (ch: string) => [...s.board].filter((c) => c === ch).length;
  const mine = count(myMark);
  const theirs = count(s.marks[partner.id]);
  const year = Math.min(4, Math.floor(s.ply / 8) + 1);

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between rounded-2xl bg-white/10 px-4 py-2" aria-live="polite">
        <span className="flex items-center gap-2">
          <sea.Icon size={26} style={{ color: sea.tint }} aria-hidden="true" />
          <span>
            <span className="block text-lg font-bold leading-tight">{sea.name} <span className="text-xs font-normal text-cream/60">year {year} of 4</span></span>
            <span className="block text-xs text-cream/75">{sea.rule}</span>
          </span>
        </span>
        <span className="text-right text-sm tabular-nums">
          <span style={{ color: COLOR[myMark] }} className="font-bold">You {mine}</span>
          <span className="mx-1 text-cream/40">·</span>
          <span style={{ color: COLOR[s.marks[partner.id]] }} className="font-bold">{partner.displayName} {theirs}</span>
        </span>
      </div>

      <div className="grid w-full max-w-[min(26rem,58vh)] grid-cols-7 gap-1 rounded-2xl p-2 ring-2 ring-white/10 transition-colors duration-700" style={{ background: sea.board }} role="grid" aria-label="Four Seasons garden">
        {Array.from({ length: N * N }, (_, i) => {
          const c = s.board[i];
          const ok = legal.has(i);
          const isLast = s.last.cell === i;
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              disabled={!ok || busy}
              aria-label={`${Math.floor(i / N) + 1}, ${(i % N) + 1}${c !== "." ? (c === myMark ? ", yours" : ", theirs") : ""}`}
              onClick={() => void act("sn_move", { p_cell: i })}
              className={`relative grid aspect-square place-items-center rounded-md bg-black/25 ${ok ? "cursor-pointer ring-2 ring-white/50 hover:bg-white/20" : "cursor-default"} ${isLast && !reduceMotion ? "animate-pulse" : ""}`}
            >
              {c !== "." ? <Flower2 size="70%" style={{ color: COLOR[c as "a" | "b"] }} aria-hidden="true" /> : null}
              {c === "." && ok ? <span className="size-1.5 rounded-full bg-white/70" aria-hidden="true" /> : null}
              {c !== "." && ok ? <span className="absolute inset-0 grid place-items-center text-lg font-bold text-white/90" aria-hidden="true">✕</span> : null}
            </button>
          );
        })}
      </div>

      <p className="min-h-5 text-center text-sm text-cream/80" aria-live="polite">
        {over ? "" : s.last.frozen ? `Frost took ${s.last.frozen} lonely plant${s.last.frozen === 1 ? "" : "s"}.` : s.last.passed ? "Someone had nothing to do and skipped a turn." : s.last.kind === "harvest" ? "A plant was pulled up." : ""}
      </p>
      <p className="text-xs text-cream/60">Turn {Math.min(s.ply + 1, s.plies)} of {s.plies}. Plants standing alone at the end of winter are lost, so grow in groups. The bigger garden wins.</p>
    </div>
  );
}
