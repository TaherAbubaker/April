import type { RoomProgress } from "./room-level";

/** Level badge + progress bar for the shared room. */
export function RoomLevelMeter({ progress }: { progress: RoomProgress }) {
  const pct = Math.round(progress.fraction * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-pixel text-2xl font-semibold text-rose-deep">Lv {progress.level}</p>
        <p className="font-display text-lg font-semibold text-ink">{progress.title}</p>
      </div>
      <div
        role="progressbar"
        aria-label="Room XP to next level"
        aria-valuemin={0}
        aria-valuemax={progress.span}
        aria-valuenow={progress.into}
        className="mt-2.5 h-3.5 overflow-hidden rounded-full bg-linen shadow-inset"
      >
        <div className="h-full rounded-full bg-blossom transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-sm text-ink-soft">
        {progress.into} / {progress.span} XP to level {progress.level + 1}
      </p>
    </div>
  );
}
