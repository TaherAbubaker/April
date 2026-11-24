"use client";

import { useEffect, useRef } from "react";
import { ARCADE_H, ARCADE_W, createArcadeRenderer, SPOTS, type ArcadeView, type ArcadeRenderer } from "@/features/arcade/scene";

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

export interface BoardText {
  heading: string;
  line: string;
  note: string;
}

/**
 * The arcade scene on a canvas, with the chalkboard text and the empty-chair button laid over it as real
 * HTML (crisp text, keyboard and screen-reader friendly).
 */
export function ArcadeScene({
  view,
  board,
  onChair,
  chairLabel,
}: {
  view: ArcadeView;
  board: BoardText;
  /** Tap the empty chair (to invite your person). Omit when there's nothing to do there. */
  onChair?: () => void;
  chairLabel: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ArcadeRenderer | null>(null);
  const viewRef = useRef(view);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createArcadeRenderer(canvas);
    rendererRef.current = renderer;
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      // ~30 fps is plenty for a quiet scene and kinder to phone batteries
      if (now - last > 33) {
        last = now;
        renderer.draw(viewRef.current, now);
      }
      raf = requestAnimationFrame(loop);
    };
    if (viewRef.current.reducedMotion) renderer.draw(viewRef.current, 0);
    else raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // With reduced motion there's no loop, so repaint whenever something changes.
  useEffect(() => {
    if (view.reducedMotion) rendererRef.current?.draw(view, 0);
  }, [view]);

  const b = SPOTS.board;
  const seat = SPOTS.partnerSeat;
  return (
    <div className="relative w-full overflow-hidden bg-[#241b36]" style={{ aspectRatio: `${ARCADE_W} / ${ARCADE_H}`, containerType: "inline-size" }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" style={{ imageRendering: "pixelated" }} aria-hidden="true" />

      <div
        className="pointer-events-none absolute flex flex-col items-center justify-center text-center font-pixel leading-tight text-[#efe9d6]"
        style={{ left: pct(b.x, ARCADE_W), top: pct(b.y, ARCADE_H), width: pct(b.w, ARCADE_W), height: pct(b.h, ARCADE_H) }}
        role="group"
        aria-label={`Rivalry: ${board.line}. ${board.note}`}
      >
        <span style={{ fontSize: "2.3cqw", letterSpacing: "0.12em", opacity: 0.75 }}>{board.heading}</span>
        <span style={{ fontSize: "3.6cqw", marginTop: "0.5cqw" }}>{board.line}</span>
        <span style={{ fontSize: "2.2cqw", marginTop: "0.6cqw", opacity: 0.8 }}>{board.note}</span>
      </div>

      {onChair ? (
        <button
          type="button"
          onClick={onChair}
          aria-label={chairLabel}
          title={chairLabel}
          className="absolute rounded-md outline-offset-2 transition-colors hover:bg-white/10 focus-visible:bg-white/10"
          style={{ left: pct(seat.x - 14, ARCADE_W), top: pct(seat.y - 28, ARCADE_H), width: pct(28, ARCADE_W), height: pct(36, ARCADE_H) }}
        />
      ) : null}
    </div>
  );
}
