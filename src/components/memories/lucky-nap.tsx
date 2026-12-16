"use client";

import { useReducedMotion } from "framer-motion";

/** Lucky, the tortoiseshell cat, asleep in a curl. 16x9 pixels, one letter per colour. */
const ROWS = [
  "................",
  "....oo..........",
  "...ooooo.oo.....",
  "..odooooooood...",
  "..oKooooooooKo..",
  ".ooooooooooooooo",
  "oodooooooodooooo",
  ".ooodoooooooood.",
  "..tttttttttttt..",
];
const COLORS: Record<string, string> = { o: "#d98a4a", d: "#5b3428", K: "#2b2233", t: "#b9703a" };

export function LuckyNap({ size = 5, awake = false, className }: { size?: number; awake?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const rows = awake ? ROWS.map((r) => r.replace("K", "W")) : ROWS;
  return (
    <span className={className} role="img" aria-label={awake ? "Lucky, awake" : "Lucky, asleep"} style={{ display: "inline-block", position: "relative" }}>
      <svg width={16 * size} height={9 * size} viewBox="0 0 16 9" shapeRendering="crispEdges" aria-hidden="true">
        {rows.flatMap((row, y) =>
          [...row].map((ch, x) => (ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={ch === "W" ? "#fff7ea" : COLORS[ch]} />)),
        )}
      </svg>
      {awake || reduce ? null : <span aria-hidden="true" className="april-zzz absolute -top-2 right-1 font-pixel text-xs text-ink-faint">z</span>}
    </span>
  );
}
