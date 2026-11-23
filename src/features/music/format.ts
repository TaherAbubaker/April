export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 0.6;
  return Math.min(1, Math.max(0, v));
}

/** Who is listening, from a Realtime presence state of `{ [userId]: [{ listening }] }`. */
export function listeningIds(state: Record<string, Array<{ listening?: boolean }>>): string[] {
  return Object.entries(state)
    .filter(([, metas]) => metas.some((m) => m.listening === true))
    .map(([id]) => id);
}

export const SONG = { src: "/audio/our-song.mp3", title: "Our song", artist: "April" } as const;
