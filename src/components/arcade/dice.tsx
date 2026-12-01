"use client";

import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { sfx } from "@/features/arcade/sfx";

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

/** A pixel die. `rollKey` changes whenever a new roll arrives, so it tumbles once. */
export function Die({ value, rollKey, reduce, size = 72 }: { value: number | null; rollKey: string; reduce: boolean; size?: number }) {
  const first = useRef(rollKey);
  useEffect(() => {
    if (first.current === rollKey) return;
    first.current = rollKey;
    if (value) sfx.dice();
  }, [rollKey, value]);
  return (
    <motion.div
      key={rollKey}
      role="img"
      aria-label={value ? `Rolled ${value}` : "Die"}
      initial={reduce ? false : { rotate: -200, scale: 0.6 }}
      animate={{ rotate: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 16 }}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 10 10" shapeRendering="crispEdges" className="size-full drop-shadow-lg">
        <rect x="0" y="0" width="10" height="10" fill="#fff7e8" />
        <rect x="0" y="9" width="10" height="1" fill="#d9c9ac" />
        <rect x="9" y="0" width="1" height="10" fill="#d9c9ac" />
        {(value ? PIPS[value] : []).map(([x, y], i) => (
          <rect key={i} x={2 + x * 2.5} y={2 + y * 2.5} width="1.5" height="1.5" fill={value === 1 ? "#e0524d" : "#2b2233"} />
        ))}
      </svg>
    </motion.div>
  );
}
