"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";

/** A short, quiet buzz on phones. Safe everywhere: does nothing without vibration support or when motion is reduced. */
export function buzz(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(pattern);
  } catch {
    /* not supported */
  }
}

/** Buzz once each time `on` turns true (the moment it becomes your turn). Skips the very first render. */
export function useBuzzWhen(on: boolean, reduce: boolean): void {
  const prev = useRef<boolean | null>(null);
  useEffect(() => {
    if (prev.current === false && on && !reduce) buzz(14);
    prev.current = on;
  }, [on, reduce]);
}

const SPARK_COLORS = ["#f5c46b", "#f0a3b5", "#fff3dc", "#86b37a", "#6fa8d6"];

/** A tiny burst of pixel confetti that plays once when it mounts. */
export function Sparkles({ count = 18 }: { count?: number }) {
  const items = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
    const dist = 70 + ((i * 37) % 60);
    return { id: i, x: Math.cos(angle) * dist, y: Math.sin(angle) * dist - 20, color: SPARK_COLORS[i % SPARK_COLORS.length], size: 5 + (i % 3) * 2, delay: (i % 4) * 0.02 };
  });
  return (
    <span className="pointer-events-none absolute left-1/2 top-1/2 size-0" aria-hidden="true">
      {items.map((p) => (
        <motion.span
          key={p.id}
          className="absolute block"
          style={{ width: p.size, height: p.size, background: p.color, left: -p.size / 2, top: -p.size / 2 }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 40], opacity: [1, 1, 0], scale: [1, 1, 0.6] }}
          transition={{ duration: 1.1, delay: p.delay, ease: "easeOut" }}
        />
      ))}
    </span>
  );
}

/** The line under the header. Pops softly when the words change; your turn gets a small breathing dot. */
export function StatusLine({ text, myTurn, celebrate, reduce, children }: { text: string; myTurn: boolean; celebrate: boolean; reduce: boolean; children?: ReactNode }) {
  return (
    <div className="relative flex min-h-7 items-center justify-center">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={text}
          role="status"
          className="flex items-center gap-2 text-center text-lg font-bold"
          initial={reduce ? false : { opacity: 0, y: 6, scale: celebrate ? 0.7 : 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? undefined : { opacity: 0, y: -4 }}
          transition={celebrate ? { type: "spring", stiffness: 380, damping: 14 } : { duration: 0.16 }}
        >
          {myTurn ? (
            <motion.span
              aria-hidden="true"
              className="size-2.5 rounded-full bg-sun"
              animate={reduce ? undefined : { scale: [1, 1.5, 1], opacity: [1, 0.6, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            />
          ) : null}
          {text}
        </motion.p>
      </AnimatePresence>
      {celebrate && !reduce ? <Sparkles /> : null}
      {children}
    </div>
  );
}
