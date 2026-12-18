"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { HEX, type Art } from "@/features/studio/palette";
import { cn } from "@/lib/cn";

/** Draws a stored picture crisp and scaled to its box. See-through pixels stay see-through. */
export function PixelArt({ art, className, label, style }: { art: Art; className?: string; label?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, art.w, art.h);
    for (let i = 0; i < art.px.length; i++) {
      const ch = art.px[i];
      if (ch === ".") continue;
      ctx.fillStyle = HEX[ch] ?? "#000";
      ctx.fillRect(i % art.w, Math.floor(i / art.w), 1, 1);
    }
  }, [art]);
  return (
    <canvas
      ref={ref}
      width={art.w}
      height={art.h}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={style}
      className={cn("[image-rendering:pixelated]", className)}
    />
  );
}
