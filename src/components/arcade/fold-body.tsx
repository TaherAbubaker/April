"use client";

import { Eraser, PaintBucket, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GridCanvas, PalettePicker } from "@/components/arcade/grid-canvas";
import type { BodyProps } from "@/components/arcade/sea-body";
import { PAPER, PALETTE, brushCells, charOf, colorOfChar, lineCells, type Cell } from "@/features/arcade/canvas";
import type { FfState } from "@/features/arcade/classics";

const W = 32;
const H = 20;
const BLANK = ".".repeat(W * H);
const COLOR_NAMES = ["Ink", "Cream", "Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink", "Brown", "Grey", "Sky"];

function paintHalf(ctx: CanvasRenderingContext2D, cell: number, px: string, oy: number) {
  for (let i = 0; i < px.length; i++) {
    const c = colorOfChar(px[i]);
    if (!c) continue;
    ctx.fillStyle = c;
    ctx.fillRect((i % W) * cell, (Math.floor(i / W) + oy) * cell, cell, cell);
  }
}

/** The finished creature: head over body, 32 x 40 pixels. */
function Creature({ top, bottom, label }: { top: string; bottom: string; label: string }) {
  return (
    <GridCanvas
      cols={W}
      rows={H * 2}
      maxCell={8}
      heightShare={0.4}
      label={label}
      draw={(ctx, cell) => {
        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, W * cell, H * 2 * cell);
        paintHalf(ctx, cell, top, 0);
        paintHalf(ctx, cell, bottom, H);
      }}
    />
  );
}

function flood(px: string[], start: Cell, ch: string) {
  const from = px[start.y * W + start.x];
  if (from === ch) return;
  const stack = [start];
  while (stack.length) {
    const c = stack.pop() as Cell;
    if (c.x < 0 || c.y < 0 || c.x >= W || c.y >= H || px[c.y * W + c.x] !== from) continue;
    px[c.y * W + c.x] = ch;
    stack.push({ x: c.x + 1, y: c.y }, { x: c.x - 1, y: c.y }, { x: c.x, y: c.y + 1 }, { x: c.x, y: c.y - 1 });
  }
}

function FoldInner({ match, me, partner, act, supabase }: BodyProps<FfState>) {
  const s = match.state;
  const over = match.status !== "active";
  const iAmTop = s.top === me.id;
  const drawing = !over && ((s.phase === "top" && iAmTop) || (s.phase === "bottom" && !iAmTop));
  const [px, setPx] = useState<string[]>(() => BLANK.split(""));
  const [color, setColor] = useState(0);
  const [tool, setTool] = useState<"pen" | "erase" | "fill">("pen");
  const [size, setSize] = useState(1);
  const [hint, setHint] = useState<string | null>(null);
  const [name, setName] = useState("");
  const last = useRef<Cell | null>(null);

  useEffect(() => {
    if (s.phase !== "bottom" || iAmTop || over) return;
    let alive = true;
    void supabase.rpc("ff_hint", { p_match: match.id }).then(({ data }) => {
      if (alive && typeof data === "string") setHint(data);
    });
    return () => {
      alive = false;
    };
  }, [s.phase, iAmTop, over, supabase, match.id, s.round]);

  const stamp = (c: Cell) => {
    const ch = tool === "erase" ? "." : charOf(color);
    if (tool === "fill") {
      setPx((p) => {
        const n = [...p];
        flood(n, c, ch);
        return n;
      });
      return;
    }
    const from = last.current ?? c;
    const cells = lineCells(from, c);
    last.current = c;
    setPx((p) => {
      const n = [...p];
      for (const k of cells) for (const b of brushCells(k, size, W, H)) n[b.y * W + b.x] = ch;
      return n;
    });
  };

  const empty = px.every((c) => c === ".");
  const creature = s.creatures[s.creatures.length - 1];
  const myName = s.names?.[me.id];
  const partnerName = s.names?.[partner.id];

  if (drawing) {
    const part = iAmTop ? "head" : "body";
    return (
      <div className="flex w-full max-w-xl flex-col items-center gap-3">
        <p className="text-center text-sm text-cream/80">
          {iAmTop ? `Draw a head. Let the neck reach the bottom edge: ${partner.displayName} will only see that last row.` : `Draw the body. The row of dots above shows where the neck comes out.`}
        </p>
        {!iAmTop && hint ? (
          <div className="w-full" aria-label="Where the neck comes out">
            <GridCanvas cols={W} rows={1} maxCell={14} heightShare={0.1} label="Neck row" draw={(ctx, cell) => {
              ctx.fillStyle = PAPER;
              ctx.fillRect(0, 0, W * cell, cell);
              for (let i = 0; i < W; i++) {
                const c = colorOfChar(hint[i]);
                if (c) { ctx.fillStyle = c; ctx.fillRect(i * cell, 0, cell, cell); }
              }
            }} />
          </div>
        ) : null}
        <GridCanvas
          cols={W}
          rows={H}
          maxCell={16}
          heightShare={0.4}
          label={`Your ${part}`}
          draw={(ctx, cell) => {
            ctx.fillStyle = PAPER;
            ctx.fillRect(0, 0, W * cell, H * cell);
            paintHalf(ctx, cell, px.join(""), 0);
            ctx.fillStyle = "rgba(0,0,0,0.06)";
            for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if ((x + y) % 2 === 0) ctx.fillRect(x * cell, y * cell, cell, cell);
            if (iAmTop) { ctx.fillStyle = "rgba(224,82,77,0.35)"; ctx.fillRect(0, (H - 1) * cell, W * cell, cell); }
          }}
          onDown={(c) => { last.current = null; stamp(c); }}
          onMove={stamp}
          onUp={() => { last.current = null; }}
        />
        <PalettePicker colors={PALETTE} value={color} onPick={(i) => { setColor(i); if (tool === "erase") setTool("pen"); }} labels={COLOR_NAMES} />
        <div className="flex items-center gap-2">
          {([["pen", Pencil, "Pen"], ["fill", PaintBucket, "Fill"], ["erase", Eraser, "Eraser"]] as const).map(([k, Icon, label]) => (
            <button key={k} type="button" aria-label={label} aria-pressed={tool === k} onClick={() => setTool(k)} className={`grid size-9 place-items-center rounded-full ${tool === k ? "bg-white/30" : "bg-white/10"}`}>
              <Icon className="size-4" />
            </button>
          ))}
          {[1, 2].map((n) => (
            <button key={n} type="button" aria-label={`Brush ${n}`} aria-pressed={size === n} onClick={() => setSize(n)} className={`grid size-9 place-items-center rounded-full ${size === n ? "bg-white/30" : "bg-white/10"}`}>
              <span className="rounded-sm bg-cream" style={{ width: 3 + n * 4, height: 3 + n * 4 }} />
            </button>
          ))}
          <button type="button" onClick={() => setPx(BLANK.split(""))} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold hover:bg-white/20">Clear</button>
        </div>
        <button type="button" disabled={empty} onClick={() => void act("ff_submit", { p_pixels: px.join("") })} className="rounded-full bg-rose-deep px-6 py-2.5 font-bold text-white disabled:opacity-40">
          {iAmTop ? "Fold it and pass it on" : "Unfold it!"}
        </button>
      </div>
    );
  }

  if (!over && (s.phase === "top" || s.phase === "bottom")) {
    return (
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <div className="grid h-40 w-56 place-items-center rounded-xl border-4 border-dashed border-white/25 text-5xl">{s.phase === "top" ? "✏️" : "📄"}</div>
        <p className="text-lg font-bold">{s.phase === "top" ? `${partner.displayName} is drawing a head…` : `${partner.displayName} is drawing the body…`}</p>
        <p className="text-sm text-cream/70">{s.phase === "top" ? "Next you'll draw the body, seeing only the neck. Start thinking of silly names." : "All you can do now is guess what it's turning into."}</p>
      </div>
    );
  }

  const shown = over ? s.creatures : creature ? [creature] : [];
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-4">
      {shown.map((c, i) => (
        <div key={i} className="flex flex-col items-center gap-2">
          <Creature top={c.top} bottom={c.bottom} label={`Creature ${i + 1}`} />
          {Object.keys(c.names ?? {}).length > 0 ? (
            <p className="text-center text-sm text-cream/85">
              {me.displayName} called it <b className="text-sun">{c.names[me.id]}</b> · {partner.displayName} called it <b className="text-sun">{c.names[partner.id]}</b>
            </p>
          ) : null}
        </div>
      ))}
      {!over && s.phase === "name" ? (
        myName ? (
          <p className="text-sm text-cream/75">You said “{myName}”. Waiting for {partner.displayName}…</p>
        ) : (
          <form className="flex w-full max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void act("ff_name", { p_name: name.trim() }); }}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="What's it called?" aria-label="Creature name" className="min-w-0 flex-1 rounded-full bg-white/15 px-4 py-2 text-cream placeholder:text-cream/50 focus:outline-none focus:ring-2 focus:ring-sun" />
            <button type="submit" className="rounded-full bg-rose-deep px-4 font-bold text-white">Name it</button>
          </form>
        )
      ) : null}
      {!over && s.phase === "named" ? (
        <>
          {partnerName && myName ? null : null}
          <button type="button" onClick={() => void act("ff_next", { p_round: s.round })} className="rounded-full bg-rose-deep px-6 py-2.5 font-bold text-white">
            {s.round >= s.rounds ? "Finish" : "Next creature (swap roles)"}
          </button>
        </>
      ) : null}
    </div>
  );
}

/** A clean sheet for every round and every hand-off. */
export function FoldBody(props: BodyProps<FfState>) {
  return <FoldInner key={`${props.match.state.round}-${props.match.state.phase}`} {...props} />;
}
