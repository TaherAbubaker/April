"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { useServerClock } from "@/components/arcade/use-server-clock";
import type { BbPiece, BbState } from "@/features/arcade/classics";

const COLORS = ["", "#e0645a", "#f2c36b", "#86b37a", "#6fa8d6", "#c58adf", "#f0a3b5"];
const cellFill = (ch: string) => (ch === "." ? "#2b2142" : ch === "x" ? "#5a5468" : COLORS[Number(ch)] ?? "#9aa7b8");
const dims = (p: BbPiece) => ({ h: Math.max(...p.cells.map((c) => c[0])) + 1, w: Math.max(...p.cells.map((c) => c[1])) + 1 });

function fitsAt(board: string, p: BbPiece, r: number, c: number) {
  return p.cells.every(([dr, dc]) => r + dr >= 0 && r + dr < 8 && c + dc >= 0 && c + dc < 8 && board[(r + dr) * 8 + c + dc] === ".");
}

function PieceArt({ p, cell, className }: { p: BbPiece; cell: number; className?: string }) {
  const { h, w } = dims(p);
  return (
    <div className={`relative ${className ?? ""}`} style={{ width: w * cell, height: h * cell }}>
      {p.cells.map(([r, c]) => (
        <span key={`${r}-${c}`} className="absolute rounded-[3px]" style={{ left: c * cell, top: r * cell, width: cell - 2, height: cell - 2, background: COLORS[p.color], boxShadow: "inset 0 -3px 0 rgba(0,0,0,.25), inset 0 2px 0 rgba(255,255,255,.3)" }} />
      ))}
    </div>
  );
}

export function BlastBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<BbState>) {
  const s = match.state;
  const over = match.status !== "active";
  const now = useServerClock(supabase);
  const boardRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ slot: number; x: number; y: number; touch: boolean; r: number; c: number; ok: boolean; cs: number } | null>(null);
  const [secs, setSecs] = useState(() => Math.max(0, Math.round(s.ends_at - Date.now() / 1000)));
  const [flash, setFlash] = useState<string | null>(null);
  const seenSeq = useRef(s.last?.seq ?? 0);
  const checked = useRef(false);

  const myBoard = s.boards[me.id];
  const theirBoard = s.boards[partner.id];
  const myPieces = s.pieces[me.id];
  const pieces = useMemo(() => myPieces ?? [], [myPieces]);
  const stuck = Boolean(s.stuck[me.id]);
  const canPlay = !over && !stuck && secs > 0;

  // the clock, and asking the server to close the game when it runs out
  useEffect(() => {
    const t = setInterval(() => {
      const left = Math.max(0, Math.ceil(s.ends_at - now() / 1000));
      setSecs(left);
      if (left === 0 && !over && !checked.current) {
        checked.current = true;
        void supabase.rpc("bb_check", { p_match: match.id }).then(() => undefined);
      }
    }, 250);
    return () => clearInterval(t);
  }, [s.ends_at, now, over, supabase, match.id]);

  // little messages when lines clear or junk arrives
  useEffect(() => {
    const seq = s.last?.seq ?? 0;
    if (seq <= seenSeq.current) return;
    seenSeq.current = seq;
    const by = s.last.by;
    let msg: string | null = null;
    if (by === me.id && (s.last.lines ?? 0) > 0) msg = (s.last.lines ?? 0) >= 2 ? `${["", "", "Double", "Triple", "Quad", "Mega"][Math.min(5, s.last.lines ?? 2)]}! +${(s.last.lines ?? 0) ** 2 * 10}` : "+10";
    else if (by !== me.id && (s.last.junk ?? 0) > 0) msg = `${partner.displayName} sent you ${s.last.junk} blocks!`;
    if (msg) {
      void Promise.resolve().then(() => setFlash(msg));
      const t = setTimeout(() => setFlash(null), 1400);
      return () => clearTimeout(t);
    }
  }, [s.last, me.id, partner.displayName]);

  /** Where would the piece land if the pointer is at (x, y)? Read from the board's position at that moment. */
  const aim = useCallback(
    (piece: BbPiece, x: number, y: number, touch: boolean) => {
      const rect = boardRef.current?.getBoundingClientRect();
      if (!rect) return { r: 0, c: 0, ok: false, cs: 40 };
      const cs = rect.width / 8;
      const { h, w } = dims(piece);
      const c = Math.round((x - (w * cs) / 2 - rect.left) / cs);
      const r = Math.round((y - (touch ? 64 : 0) - (h * cs) / 2 - rect.top) / cs);
      return { r, c, ok: fitsAt(myBoard, piece, r, c), cs };
    },
    [myBoard],
  );

  useEffect(() => {
    if (!drag) return;
    const piece = pieces[drag.slot];
    const move = (e: PointerEvent) => {
      if (!piece) return;
      setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY, ...aim(piece, e.clientX, e.clientY, d.touch) } : d));
    };
    const up = () => {
      setDrag(null);
      if (drag.ok) void act("bb_place", { p_slot: drag.slot, p_row: drag.r, p_col: drag.c });
    };
    const cancel = () => setDrag(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [drag, pieces, aim, act]);

  const preview = useMemo(() => {
    const set = new Map<number, boolean>();
    if (!drag) return set;
    pieces[drag.slot]?.cells.forEach(([dr, dc]) => {
      const r = drag.r + dr;
      const c = drag.c + dc;
      if (r >= 0 && r < 8 && c >= 0 && c < 8) set.set(r * 8 + c, drag.ok);
    });
    return set;
  }, [drag, pieces]);

  const dragPiece = drag ? pieces[drag.slot] : null;
  const mm = String(Math.floor(secs / 60)) + ":" + String(secs % 60).padStart(2, "0");

  return (
    <div className="flex w-full max-w-md select-none flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between gap-3">
        <div className="text-sm font-bold">
          <span className="text-cream/70">You</span> <span className="text-sun">{s.score[me.id] ?? 0}</span>
        </div>
        <div className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${secs <= 15 && !over ? "bg-rose/80 text-white" : "bg-white/10"}`} aria-label="Time left">
          {over ? "Time!" : mm}
        </div>
        <div className="flex items-center gap-2 text-sm font-bold">
          <span className="text-cream/70">{partner.displayName}</span> <span className="text-sun">{s.score[partner.id] ?? 0}</span>
          <div className="grid h-10 w-10 grid-cols-8 gap-px rounded bg-[#14102a] p-px" aria-label={`${partner.displayName}'s board`}>
            {Array.from(theirBoard ?? ".".repeat(64)).map((ch, i) => (
              <span key={i} style={{ background: ch === "." ? "#2b2142" : cellFill(ch) }} />
            ))}
          </div>
        </div>
      </div>

      <div className="relative w-full">
        <div ref={boardRef} className="grid aspect-square w-full touch-none grid-cols-8 gap-[3px] rounded-2xl bg-[#14102a] p-2 ring-1 ring-white/10" role="grid" aria-label="Your board">
          {Array.from(myBoard ?? ".".repeat(64)).map((ch, i) => {
            const pv = preview.get(i);
            return (
              <span key={i} role="gridcell" className="relative aspect-square rounded-[4px] transition-colors duration-150" style={{ background: pv !== undefined ? (pv ? COLORS[dragPiece?.color ?? 1] : "#7a2e3a") : cellFill(ch), opacity: pv !== undefined ? 0.8 : 1, boxShadow: ch !== "." && pv === undefined ? "inset 0 -3px 0 rgba(0,0,0,.25), inset 0 2px 0 rgba(255,255,255,.25)" : undefined }}>
                {ch === "x" ? <span className="absolute inset-[30%] rounded-sm bg-black/30" /> : null}
              </span>
            );
          })}
        </div>
        <AnimatePresence>
          {flash ? (
            <motion.p key={flash} initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16 }} className="pointer-events-none absolute inset-x-0 top-1/3 text-center font-display text-3xl font-bold text-sun drop-shadow-[0_2px_0_rgba(0,0,0,.5)]">
              {flash}
            </motion.p>
          ) : null}
        </AnimatePresence>
        {stuck && !over ? <p className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-rose/90 px-4 py-1 text-sm font-bold">No moves left. Waiting for the clock…</p> : null}
      </div>

      <div className="flex w-full items-center justify-around rounded-2xl bg-white/5 px-2 py-3 ring-1 ring-white/10" role="group" aria-label="Your pieces">
        {pieces.map((p, slot) => (
          <div key={slot} className="grid h-28 w-28 place-items-center">
            {p ? (
              <motion.div
                role="button"
                tabIndex={0}
                aria-label={`Piece ${slot + 1}`}
                onPointerDown={(e) => {
                  if (!canPlay || busy) return;
                  e.preventDefault();
                  const touch = e.pointerType !== "mouse";
                  setDrag({ slot, x: e.clientX, y: e.clientY, touch, ...aim(p, e.clientX, e.clientY, touch) });
                }}
                whileHover={reduceMotion || !canPlay ? undefined : { scale: 1.08 }}
                animate={{ opacity: drag?.slot === slot ? 0.25 : 1 }}
                className={`touch-none ${canPlay ? "cursor-grab" : "opacity-50"}`}
              >
                <PieceArt p={p} cell={Math.min(30, Math.floor(104 / Math.max(dims(p).w, dims(p).h)))} />
              </motion.div>
            ) : null}
          </div>
        ))}
      </div>

      {drag && dragPiece ? (
        <div className="pointer-events-none fixed z-[60]" style={{ left: drag.x, top: drag.y - (drag.touch ? 64 : 0), transform: "translate(-50%, -50%)", opacity: 0.92 }}>
          <PieceArt p={dragPiece} cell={drag.cs} />
        </div>
      ) : null}
      <p className="text-xs text-cream/55">Drag a piece onto the board. Clear 2+ lines to send blocks to {partner.displayName}.</p>
    </div>
  );
}
