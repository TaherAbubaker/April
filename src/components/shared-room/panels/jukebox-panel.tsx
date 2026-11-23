"use client";

import { Pause, Play, Repeat, Volume2 } from "lucide-react";
import { useMusic } from "@/components/music/music-provider";
import { formatTime, SONG } from "@/features/music/format";
import { PanelFrame } from "./panel-frame";

export function JukeboxPanel({ onClose, partnerName }: { onClose(): void; partnerName: string | null }) {
  const m = useMusic();
  return (
    <PanelFrame title="Jukebox" onClose={onClose}>
      <p className="mt-1 font-bold text-rose-deep">{SONG.title}</p>
      <p className="text-xs text-ink-soft">{SONG.artist}</p>

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={m.toggle}
          aria-label={m.playing ? "Pause" : "Play"}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-rose text-white shadow-soft hover:bg-rose-deep"
        >
          {m.playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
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
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Volume2 size={16} aria-hidden="true" className="shrink-0 text-ink-soft" />
        <input
          type="range"
          aria-label="Volume"
          min={0}
          max={1}
          step={0.05}
          value={m.volume}
          onChange={(e) => m.setVolume(Number(e.target.value))}
          className="w-full accent-rose"
        />
        <button
          type="button"
          onClick={() => m.setLoop(!m.loop)}
          aria-pressed={m.loop}
          aria-label="Repeat"
          title={m.loop ? "Repeat is on" : "Repeat is off"}
          className={`grid size-8 shrink-0 place-items-center rounded-full border ${m.loop ? "border-rose bg-petal text-rose-deep" : "border-linen-deep text-ink-soft"}`}
        >
          <Repeat size={15} aria-hidden="true" />
        </button>
      </div>

      {m.error ? <p role="alert" className="mt-2 text-xs font-bold text-danger">{m.error}</p> : null}
      <p className="mt-3 text-xs text-ink-soft" aria-live="polite">
        {m.partnerListening
          ? `${partnerName ?? "Your person"} is listening too. You're listening together.`
          : m.playing
            ? "Playing for you. If your person presses play, you'll see it here."
            : "Press play. The music keeps going while you look around April."}
      </p>
    </PanelFrame>
  );
}
