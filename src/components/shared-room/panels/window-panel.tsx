"use client";

import { ambienceAt, describeAmbience } from "@/features/room/ambience";
import { moonPhase, outsideMessage, timeOfDayLabel } from "@/features/room/window";
import { PanelFrame } from "./panel-frame";

export function WindowPanel({ onClose }: { onClose(): void }) {
  const now = new Date();
  const moon = moonPhase(now);
  const hour = now.getHours() + now.getMinutes() / 60;
  return (
    <PanelFrame title="The window" onClose={onClose}>
      <p className="mt-1 text-sm font-bold text-rose-deep">{timeOfDayLabel(hour)}</p>
      <p className="mt-1 text-sm text-ink-soft">{outsideMessage(hour)}</p>
      <p className="mt-3 text-sm">
        <span className="font-bold">Moon:</span> {moon.name} ({Math.round(moon.lit * 100)}% lit)
      </p>
      <p className="mt-1 text-sm">
        <span className="font-bold">Sky:</span> {describeAmbience(ambienceAt(now))}
      </p>
      <p className="mt-2 text-xs text-ink-soft">April has its own seasons and weather. It isn&apos;t the real sky outside.</p>
    </PanelFrame>
  );
}
