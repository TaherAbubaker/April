"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** A small card that opens over the room. On wide screens it floats over the room; on phones the room is short, so it sits just below it. */
export function PanelFrame({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // The panel sits over the game canvas; keep taps on it from also reaching the objects behind it.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // On phones the panel sits below the room, so bring it into view.
    if (window.matchMedia("(max-width: 639px)").matches) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const stop = (e: Event) => e.stopPropagation();
    const events = ["pointerdown", "mousedown", "touchstart"] as const;
    for (const name of events) el.addEventListener(name, stop);
    return () => {
      for (const name of events) el.removeEventListener(name, stop);
    };
  }, []);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={title}
      className="relative z-20 mt-3 rounded-lg bg-paper p-4 shadow-lift ring-1 ring-linen-deep sm:absolute sm:right-5 sm:top-5 sm:mt-0 sm:max-h-[80%] sm:w-72 sm:overflow-y-auto"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-display text-lg font-semibold">{title}</p>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-ink-soft hover:bg-petal">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {children}
    </div>
  );
}
