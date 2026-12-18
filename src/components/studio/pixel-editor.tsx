"use client";

import { Eraser, PaintBucket, Paintbrush, Redo2, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { HEX, PALETTE, emptyPx, floodFill, line, stamp } from "@/features/studio/palette";
import { cn } from "@/lib/cn";

type Tool = "brush" | "erase" | "fill";

interface Props {
  w: number;
  px: string;
  onChange: (px: string) => void;
  /** Stickers get a smaller palette of brush sizes. */
  maxBrush?: number;
}

/** A pixel grid you draw on with a finger or mouse. Undo and redo keep the last 40 steps. */
export function PixelEditor({ w, px, onChange, maxBrush = 3 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>("brush");
  const [color, setColor] = useState("2");
  const [size, setSize] = useState(1);
  const [hist, setHist] = useState<{ past: string[]; future: string[] }>({ past: [], future: [] });
  const last = useRef<[number, number] | null>(null);
  const live = useRef(px);
  useEffect(() => { live.current = px; }, [px]);
  const cell = 480 / w; // drawn at 480 and scaled by CSS

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const S = 480 / w;
    ctx.clearRect(0, 0, 480, 480);
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        ctx.fillStyle = (x + y) % 2 ? "#f3ead8" : "#fbf4e6"; // paper checkerboard shows what is see-through
        ctx.fillRect(x * S, y * S, S, S);
        const ch = px[y * w + x];
        if (ch !== ".") {
          ctx.fillStyle = HEX[ch];
          ctx.fillRect(x * S, y * S, S, S);
        }
      }
    }
    ctx.strokeStyle = "rgba(59,44,48,0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= w; i++) {
      ctx.beginPath();
      ctx.moveTo(i * S + 0.5, 0);
      ctx.lineTo(i * S + 0.5, 480);
      ctx.moveTo(0, i * S + 0.5);
      ctx.lineTo(480, i * S + 0.5);
      ctx.stroke();
    }
  }, [px, w]);

  const commit = useCallback((next: string) => { live.current = next; onChange(next); }, [onChange]);
  const remember = () => {
    const before = live.current;
    setHist((h) => ({ past: [...h.past, before].slice(-40), future: [] }));
  };

  const at = (e: React.PointerEvent): [number, number] => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [Math.min(w - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * w))), Math.min(w - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * w)))];
  };
  const paint = (x: number, y: number) => {
    const ch = tool === "erase" ? "." : color;
    let next = live.current;
    const from = last.current ?? [x, y];
    for (const [px2, py2] of line(from[0], from[1], x, y)) next = stamp(next, w, px2, py2, size, ch);
    last.current = [x, y];
    if (next !== live.current) commit(next);
  };

  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    remember();
    if (tool === "fill") {
      commit(floodFill(live.current, w, x, y, color));
      return;
    }
    last.current = null;
    paint(x, y);
  };
  const move = (e: React.PointerEvent) => {
    if (!last.current || tool === "fill") return;
    const [x, y] = at(e);
    paint(x, y);
  };
  const up = () => { last.current = null; };

  const doUndo = () => {
    const prev = hist.past.at(-1);
    if (prev === undefined) return;
    const now = live.current;
    setHist({ past: hist.past.slice(0, -1), future: [...hist.future, now] });
    commit(prev);
  };
  const doRedo = () => {
    const nxt = hist.future.at(-1);
    if (nxt === undefined) return;
    const now = live.current;
    setHist({ past: [...hist.past, now], future: hist.future.slice(0, -1) });
    commit(nxt);
  };

  const btn = (active: boolean) => cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold transition-colors", active ? "border-rose bg-petal text-rose-deep" : "border-linen-deep bg-paper text-ink-soft hover:bg-petal");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Drawing tools">
        <button type="button" className={btn(tool === "brush")} aria-pressed={tool === "brush"} onClick={() => setTool("brush")}><Paintbrush size={16} aria-hidden="true" /> Brush</button>
        <button type="button" className={btn(tool === "erase")} aria-pressed={tool === "erase"} onClick={() => setTool("erase")}><Eraser size={16} aria-hidden="true" /> Eraser</button>
        <button type="button" className={btn(tool === "fill")} aria-pressed={tool === "fill"} onClick={() => setTool("fill")}><PaintBucket size={16} aria-hidden="true" /> Fill</button>
        <span className="mx-1 h-8 w-px bg-linen-deep" aria-hidden="true" />
        {Array.from({ length: maxBrush }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" className={btn(size === n)} aria-pressed={size === n} aria-label={`Brush size ${n}`} onClick={() => setSize(n)}>{n}</button>
        ))}
        <span className="mx-1 h-8 w-px bg-linen-deep" aria-hidden="true" />
        <button type="button" className={btn(false)} onClick={doUndo} disabled={!hist.past.length} aria-label="Undo"><Undo2 size={16} aria-hidden="true" /></button>
        <button type="button" className={btn(false)} onClick={doRedo} disabled={!hist.future.length} aria-label="Redo"><Redo2 size={16} aria-hidden="true" /></button>
        <button type="button" className={btn(false)} onClick={() => { remember(); commit(emptyPx(w)); }} aria-label="Clear everything"><Trash2 size={16} aria-hidden="true" /></button>
      </div>

      <canvas
        ref={canvas}
        width={480}
        height={480}
        data-cell={cell}
        aria-label={`Drawing grid, ${w} by ${w}`}
        className="aspect-square w-full max-w-[30rem] cursor-crosshair touch-none rounded-lg border-4 border-white shadow-soft [image-rendering:pixelated]"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />

      <div className="flex max-w-[30rem] flex-wrap gap-1.5" role="radiogroup" aria-label="Colour">
        {PALETTE.map((p) => (
          <button
            key={p.key}
            type="button"
            role="radio"
            aria-checked={color === p.key}
            aria-label={p.name}
            title={p.name}
            onClick={() => { setColor(p.key); if (tool === "erase") setTool("brush"); }}
            className={cn("size-8 rounded-md border-2 transition-transform", color === p.key ? "scale-110 border-ink" : "border-white")}
            style={{ background: p.hex }}
          />
        ))}
      </div>
    </div>
  );
}
