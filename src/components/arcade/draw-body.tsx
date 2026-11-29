"use client";

import { Eraser, Send, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { GridCanvas, PalettePicker } from "@/components/arcade/grid-canvas";
import type { BodyProps } from "@/components/arcade/sea-body";
import { useServerClock } from "@/components/arcade/use-server-clock";
import { PAPER, PALETTE, brushCells, formatPoints, lineCells, parsePoints, type Cell } from "@/features/arcade/canvas";
import type { DtState, DtStroke } from "@/features/arcade/classics";

const N = 48;
const COLOR_NAMES = ["Ink", "Eraser", "Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink", "Brown", "Grey", "Sky"];

function paintStrokes(ctx: CanvasRenderingContext2D, cell: number, strokes: DtStroke[]) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, N * cell, N * cell);
  for (const s of strokes) {
    ctx.fillStyle = PALETTE[s.c] ?? PALETTE[0];
    const pts = parsePoints(s.p);
    const cells: Cell[] = pts.length === 1 ? pts : pts.slice(1).flatMap((p, i) => lineCells(pts[i], p));
    for (const c of cells) for (const b of brushCells(c, s.s, N, N)) ctx.fillRect(b.x * cell, b.y * cell, cell, cell);
  }
}

function DrawInner({ match, me, partner, act, supabase, refresh }: BodyProps<DtState>) {
  const s = match.state;
  const over = match.status !== "active";
  const isDrawer = s.drawer === me.id;
  const now = useServerClock(supabase);
  const [word, setWord] = useState<string | null>(null);
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(1);
  const [mine, setMine] = useState<DtStroke[]>([]);
  const [live, setLive] = useState<Cell[] | null>(null);
  const [guess, setGuess] = useState("");
  const [left, setLeft] = useState(75);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const roundKey = `${s.round}`;

  useEffect(() => {
    if (!isDrawer || s.phase !== "draw" || over) return;
    let alive = true;
    void supabase.rpc("dt_word", { p_match: match.id }).then(({ data }) => {
      if (alive && typeof data === "string") setWord(data);
    });
    return () => {
      alive = false;
    };
  }, [isDrawer, s.phase, roundKey, over, supabase, match.id]);

  // Countdown on the server's clock; when it hits zero, ask the server to close the round.
  useEffect(() => {
    if (s.phase !== "draw" || over) return;
    let asked = false;
    const tick = () => {
      const t = Math.max(0, Math.ceil(s.ends_at - now() / 1000));
      setLeft(t);
      if (t === 0 && !asked) {
        asked = true;
        void supabase.rpc("dt_check", { p_match: match.id }).then(() => refresh?.());
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [s.phase, s.ends_at, over, now, supabase, match.id, refresh]);

  // Result screen: move on after a few seconds (either of you can; the server ignores the second).
  useEffect(() => {
    if (s.phase !== "result" || over) return;
    const id = setTimeout(() => {
      void supabase.rpc("dt_next", { p_match: match.id, p_round: s.round }).then(() => refresh?.());
    }, 5000);
    return () => clearTimeout(id);
  }, [s.phase, s.round, over, supabase, match.id, refresh]);

  const send = useCallback(
    (fn: string, args: Record<string, unknown>) => {
      queue.current = queue.current.then(() => supabase.rpc(fn, { p_match: match.id, ...args }).then(() => undefined));
    },
    [supabase, match.id],
  );

  const strokes = isDrawer && s.phase === "draw" ? mine : s.strokes;
  const canDraw = isDrawer && s.phase === "draw" && !over && left > 0;
  const pending: DtStroke[] = live ? [{ c: color, s: size, p: formatPoints(live) }] : [];

  const add = (c: Cell) =>
    setLive((cur) => {
      if (!cur) return [c];
      const last = cur[cur.length - 1];
      if (last.x === c.x && last.y === c.y) return cur;
      return cur.length >= 380 ? cur : [...cur, c];
    });

  const finishStroke = () => {
    if (!live || live.length === 0) return;
    const stroke: DtStroke = { c: color, s: size, p: formatPoints(live) };
    setMine((m) => [...m, stroke]);
    setLive(null);
    send("dt_stroke", { p_color: stroke.c, p_size: stroke.s, p_points: stroke.p });
  };

  const guessIt = () => {
    const g = guess.trim();
    if (!g) return;
    setGuess("");
    void act("dt_guess", { p_text: g });
  };

  const names: Record<string, string> = { [me.id]: me.displayName, [partner.id]: partner.displayName };
  const mm = String(Math.floor(left / 60));
  const ss = String(left % 60).padStart(2, "0");

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between text-sm font-bold text-cream/80">
        <span>Round {Math.min(s.round, s.rounds)} of {s.rounds}</span>
        <span className="font-pixel text-lg text-sun">{s.phase === "draw" && !over ? `${mm}:${ss}` : "—"}</span>
        <span>
          {me.displayName} {s.score[me.id] ?? 0} · {s.score[partner.id] ?? 0} {partner.displayName}
        </span>
      </div>

      {isDrawer && s.phase === "draw" && !over ? (
        <p className="rounded-full bg-white/10 px-4 py-1 text-base font-bold">
          Draw: <span className="text-sun">{word ?? "…"}</span>
        </p>
      ) : s.phase === "draw" && !over ? (
        <p className="font-pixel text-2xl tracking-[0.25em]" aria-label={`${s.hint.replace(/ /g, "").length} letters`}>
          {s.hint.split("").join(" ")}
        </p>
      ) : null}

      <GridCanvas
        cols={N}
        rows={N}
        maxCell={10}
        heightShare={isDrawer ? 0.5 : 0.52}
        label="The drawing"
        draw={(ctx, cell) => paintStrokes(ctx, cell, [...strokes, ...pending])}
        onDown={canDraw ? (c) => setLive([c]) : undefined}
        onMove={canDraw ? add : undefined}
        onUp={canDraw ? finishStroke : undefined}
      />

      {canDraw ? (
        <div className="flex w-full flex-col items-center gap-2">
          <PalettePicker colors={PALETTE} value={color} onPick={setColor} labels={COLOR_NAMES} />
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" aria-label={`Brush ${n}`} aria-pressed={size === n} onClick={() => setSize(n)} className={`grid size-9 place-items-center rounded-full ${size === n ? "bg-white/30" : "bg-white/10"}`}>
                <span className="rounded-full bg-cream" style={{ width: 4 + n * 4, height: 4 + n * 4 }} />
              </button>
            ))}
            <button type="button" aria-label="Undo" onClick={() => { setMine((m) => m.slice(0, -1)); send("dt_undo", { p_all: false }); }} className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <Undo2 className="size-4" />
            </button>
            <button type="button" aria-label="Clear" onClick={() => { setMine([]); send("dt_undo", { p_all: true }); }} className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <Eraser className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      {!isDrawer && s.phase === "draw" && !over ? (
        <form
          className="flex w-full max-w-sm gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            guessIt();
          }}
        >
          <input value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={30} placeholder="Type your guess" aria-label="Your guess" className="min-w-0 flex-1 rounded-full bg-white/15 px-4 py-2 text-cream placeholder:text-cream/50 focus:outline-none focus:ring-2 focus:ring-sun" />
          <button type="submit" aria-label="Send guess" className="grid size-10 place-items-center rounded-full bg-rose-deep text-white">
            <Send className="size-4" />
          </button>
        </form>
      ) : null}

      {s.guesses.length > 0 && s.phase === "draw" ? (
        <ul className="flex max-w-sm flex-wrap justify-center gap-1.5 text-sm">
          {s.guesses.slice(-8).map((g, i) => (
            <li key={i} className="rounded-full bg-white/10 px-3 py-0.5 text-cream/85">
              {names[g.by] ?? "?"}: {g.text}
            </li>
          ))}
        </ul>
      ) : null}

      {s.phase === "result" ? (
        <p className="rounded-2xl bg-white/10 px-5 py-3 text-center text-lg font-bold">
          {s.last.kind === "guessed" ? `${s.last.by === me.id ? "You" : partner.displayName} got it!` : "Time's up!"} It was <span className="text-sun">{s.last.word}</span>.
        </p>
      ) : null}
    </div>
  );
}

/** A fresh board for every round. */
export function DrawBody(props: BodyProps<DtState>) {
  return <DrawInner key={props.match.state.round} {...props} />;
}
