"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Cell } from "@/features/arcade/canvas";

interface Props {
  cols: number;
  rows: number;
  /** Biggest a cell may get, in CSS pixels. */
  maxCell?: number;
  /** Share of the window height the grid may use. */
  heightShare?: number;
  draw: (ctx: CanvasRenderingContext2D, cell: number) => void;
  onDown?: (c: Cell) => void;
  onMove?: (c: Cell) => void;
  onUp?: () => void;
  label: string;
  className?: string;
}

/** A pixel grid on a canvas that fits its container and turns pointer positions into cells. */
export function GridCanvas({ cols, rows, maxCell = 14, heightShare = 0.5, draw, onDown, onMove, onUp, label, className }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [cell, setCell] = useState(8);
  const down = useRef(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const byW = Math.floor(el.clientWidth / cols);
      const byH = Math.floor((window.innerHeight * heightShare) / rows);
      setCell(Math.max(3, Math.min(maxCell, byW, byH)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [cols, rows, maxCell, heightShare]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    draw(ctx, cell);
  });

  const cellAt = (e: PointerEvent<HTMLCanvasElement>): Cell => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * cols);
    const y = Math.floor(((e.clientY - r.top) / r.height) * rows);
    return { x: Math.max(0, Math.min(cols - 1, x)), y: Math.max(0, Math.min(rows - 1, y)) };
  };

  return (
    <div ref={wrap} className={`flex w-full justify-center ${className ?? ""}`}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        width={cols * cell}
        height={rows * cell}
        className="rounded-lg shadow-lg ring-2 ring-white/20"
        style={{ width: cols * cell, height: rows * cell, imageRendering: "pixelated", touchAction: "none" }}
        onPointerDown={(e) => {
          if (!onDown) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          down.current = true;
          onDown(cellAt(e));
        }}
        onPointerMove={(e) => {
          if (down.current) onMove?.(cellAt(e));
        }}
        onPointerUp={() => {
          if (down.current) onUp?.();
          down.current = false;
        }}
        onPointerCancel={() => {
          if (down.current) onUp?.();
          down.current = false;
        }}
      />
    </div>
  );
}

export function PalettePicker({ colors, value, onPick, labels }: { colors: readonly string[]; value: number; onPick: (i: number) => void; labels?: string[] }) {
  return (
    <div role="radiogroup" aria-label="Colour" className="flex flex-wrap justify-center gap-1.5">
      {colors.map((c, i) => (
        <button
          key={c + i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={labels?.[i] ?? `Colour ${i + 1}`}
          onClick={() => onPick(i)}
          className={`size-8 rounded-md border-2 ${value === i ? "scale-110 border-white" : "border-white/25"}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}
