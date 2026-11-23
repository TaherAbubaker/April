"use client";

import { Lock, Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { useMusic } from "@/components/music/music-provider";
import { formatTime } from "@/features/music/format";
import { PanelFrame } from "./panel-frame";

export function JukeboxPanel({ onClose, partnerName }: { onClose(): void; partnerName: string | null }) {
  const m = useMusic();
  const who = partnerName ?? "Your person";
  const status = m.needsTap
    ? "The music is playing for the room. Tap play to listen on this device."
    : m.partnerListening && m.hearing
      ? `You and ${who} are listening together.`
      : m.partnerListening
        ? `${who} is listening.`
        : m.playing
          ? `Playing. ${who} will hear it too when they're here.`
          : "Press play. It plays for both of you, and keeps going while you look around April.";

  return (
    <PanelFrame title="Jukebox" onClose={onClose}>
      <p className="mt-1 font-bold text-rose-deep">{m.track?.title ?? "…"}</p>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => m.step(-1)}
          aria-label="Previous song"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-linen-deep text-ink-soft hover:bg-petal"
        >
          <SkipBack size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={m.needsTap ? m.join : m.toggle}
          aria-label={m.playing && !m.needsTap ? "Pause" : "Play"}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-rose text-white shadow-soft hover:bg-rose-deep"
        >
          {m.playing && !m.needsTap ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={() => m.step(1)}
          aria-label="Next song"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-linen-deep text-ink-soft hover:bg-petal"
        >
          <SkipForward size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3">
        <input
          type="range"
          aria-label="Song position"
          min={0}
          max={m.duration || 1}
          step={0.5}
          value={Math.min(m.currentTime, m.duration || 1)}
          disabled={!m.duration}
          onChange={(e) => m.seek(Number(e.target.value))}
          className="w-full accent-rose"
        />
        <div className="flex justify-between text-xs text-ink-soft">
          <span>{formatTime(m.currentTime)}</span>
          <span>{formatTime(m.duration)}</span>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <Volume2 size={16} aria-hidden="true" className="shrink-0 text-ink-soft" />
        <input
          type="range"
          aria-label="Volume on this device"
          min={0}
          max={1}
          step={0.05}
          value={m.volume}
          onChange={(e) => m.setVolume(Number(e.target.value))}
          className="w-full accent-rose"
        />
      </div>

      <p className="mt-3 text-sm font-bold">Songs</p>
      <ul className="mt-1 space-y-1">
        {m.tracks.map((t) => {
          const locked = m.level < t.minLevel;
          const current = m.track?.key === t.key;
          return (
            <li key={t.key}>
              <button
                type="button"
                disabled={locked}
                onClick={() => m.select(t.key)}
                aria-current={current}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm font-bold ${
                  current ? "border-rose bg-petal text-rose-deep" : "border-linen-deep text-ink-soft hover:border-blossom"
                } ${locked ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <span className="truncate">{locked ? "A new song" : t.title}</span>
                {locked ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                    <Lock size={11} aria-hidden="true" /> Level {t.minLevel}
                  </span>
                ) : current && m.playing ? (
                  <span className="shrink-0 text-xs font-semibold">Playing</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      {m.error ? (
        <p role="alert" className="mt-2 text-xs font-bold text-danger">
          {m.error}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-ink-soft" aria-live="polite">
        {status}
      </p>
    </PanelFrame>
  );
}
