"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { EMOTES, EMOTE_GLYPH_SIZE, glyphRects, type EmoteKey } from "@/features/room/emotes";

/** The same pixel picture the speech bubble shows, drawn as crisp SVG. */
export function EmoteGlyph({ glyph, size = "100%" }: { glyph: readonly string[]; size?: number | string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${EMOTE_GLYPH_SIZE} ${EMOTE_GLYPH_SIZE}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {glyphRects(glyph).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.color} />
      ))}
    </svg>
  );
}

interface Props {
  /** Where it opens, in room pixels. */
  x: number;
  y: number;
  roomWidth: number;
  roomHeight: number;
  onPick(key: EmoteKey): void;
  onClose(): void;
}

/** Stardew-style radial wheel: eight reactions around your character. Opens on click, picks on click, Esc closes. */
export function EmoteWheel({ x, y, roomWidth, roomHeight, onPick, onClose }: Props) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const count = EMOTES.length;
  return (
    <>
      <button type="button" aria-label="Close reactions" className="absolute inset-0 z-20 cursor-default" onClick={onClose} />
      <div
        role="menu"
        aria-label="Reactions"
        className="pointer-events-none absolute z-30"
        style={
          {
            "--r": "clamp(42px, 13cqw, 78px)",
            "--b": "clamp(32px, 9.5cqw, 52px)",
            left: `clamp(calc(var(--r) + var(--b) / 2 + 4px), ${(x / roomWidth) * 100}%, calc(100% - var(--r) - var(--b) / 2 - 4px))`,
            top: `clamp(calc(var(--r) + var(--b) / 2 + 4px), ${(y / roomHeight) * 100}%, calc(100% - var(--r) - var(--b) / 2 - 4px))`,
            width: 0,
            height: 0,
          } as React.CSSProperties
        }
      >
        <motion.div
          className="absolute rounded-full border-2 border-wood/50 bg-cream/60"
          style={{ left: "calc(var(--r) * -1 - var(--b) * 0.15)", top: "calc(var(--r) * -1 - var(--b) * 0.15)", width: "calc(var(--r) * 2 + var(--b) * 0.3)", height: "calc(var(--r) * 2 + var(--b) * 0.3)" }}
          initial={reduce ? false : { opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
        />
        <div
          className="absolute grid place-items-center text-center text-[clamp(10px,2.6cqw,14px)] font-bold leading-none text-ink-soft"
          style={{ left: "calc(var(--r) * -0.6)", top: "calc(var(--r) * -0.3)", width: "calc(var(--r) * 1.2)", height: "calc(var(--r) * 0.6)" }}
          aria-hidden="true"
        >
          {active ?? "React"}
        </div>
        {EMOTES.map((e, i) => {
          const a = (i / count) * Math.PI * 2 - Math.PI / 2;
          const cx = Math.cos(a).toFixed(4);
          const cy = Math.sin(a).toFixed(4);
          return (
            <motion.button
              key={e.key}
              type="button"
              role="menuitem"
              aria-label={e.label}
              className="pointer-events-auto absolute grid place-items-center rounded-full border-2 border-linen-deep bg-paper shadow-soft transition-colors hover:border-blossom hover:bg-petal focus-visible:border-blossom focus-visible:outline-none"
              style={{
                width: "var(--b)",
                height: "var(--b)",
                left: `calc(var(--r) * ${cx} - var(--b) / 2)`,
                top: `calc(var(--r) * ${cy} - var(--b) / 2)`,
              }}
              initial={reduce ? false : { opacity: 0, scale: 0.2, x: `calc(var(--r) * ${-Number(cx)})`, y: `calc(var(--r) * ${-Number(cy)})` }}
              animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
              whileHover={reduce ? undefined : { scale: 1.14 }}
              whileTap={reduce ? undefined : { scale: 0.92 }}
              transition={{ type: "spring", stiffness: 520, damping: 26, delay: reduce ? 0 : i * 0.02 }}
              onMouseEnter={() => setActive(e.label)}
              onFocus={() => setActive(e.label)}
              onMouseLeave={() => setActive(null)}
              onBlur={() => setActive(null)}
              onClick={() => onPick(e.key)}
            >
              <span className="block" style={{ width: "62%", height: "62%" }}>
                <EmoteGlyph glyph={e.glyph} />
              </span>
            </motion.button>
          );
        })}
      </div>
    </>
  );
}
