/**
 * The jukebox is shared: the database holds one "what's playing" state per room, and each device
 * works out where in the song it should be from that. Pure functions, so they can be tested.
 */

export interface Track {
  key: string;
  title: string;
  file: string;
  minLevel: number;
  sort: number;
}

/** `at` is a server timestamp in ms: the moment `pos` (seconds) was true. */
export interface SharedPlayback {
  track: string;
  playing: boolean;
  pos: number;
  at: number;
}

/** Where the song should be right now. A paused song stays where it was left. */
export function positionAt(state: SharedPlayback, serverNowMs: number): number {
  if (!state.playing) return state.pos;
  return Math.max(0, state.pos + (serverNowMs - state.at) / 1000);
}

/** Only worth nudging the audio when it has drifted noticeably, so playback never stutters. */
export function needsCorrection(actual: number, target: number, tolerance = 1.5): boolean {
  return Math.abs(actual - target) > tolerance;
}

export function unlockedTracks(tracks: Track[], level: number): Track[] {
  return tracks.filter((t) => t.minLevel <= level).sort((a, b) => a.sort - b.sort);
}

/** The next song you've unlocked, wrapping round to the first. Moving back (`step` = -1) works the same way. */
export function stepTrack(tracks: Track[], level: number, current: string, step: 1 | -1): Track | null {
  const list = unlockedTracks(tracks, level);
  if (list.length === 0) return null;
  const i = list.findIndex((t) => t.key === current);
  if (i === -1) return list[0];
  return list[(i + step + list.length) % list.length];
}
