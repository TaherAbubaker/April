"use client";

import { Pause, Play } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isGamePath } from "@/components/arcade/arcade-provider";
import { createClient } from "@/lib/supabase/client";
import { levelForXp } from "@/features/progression/room-level";
import { devXpOverride } from "@/features/room/dev";
import { clampVolume, listeningIds } from "@/features/music/format";
import { needsCorrection, positionAt, stepTrack, type SharedPlayback, type Track } from "@/features/music/sync";

interface MusicApi {
  tracks: Track[];
  /** The room's level, which decides which songs are unlocked. */
  level: number;
  /** The song the jukebox is on (shared by both of you). */
  track: Track | null;
  /** The jukebox is playing for the room. */
  playing: boolean;
  /** This device is actually making sound right now. */
  hearing: boolean;
  /** The jukebox is playing but this browser wouldn't start the sound until you tap. */
  needsTap: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  /** Your person is hearing the jukebox right now too. */
  partnerListening: boolean;
  error: string | null;
  toggle(): void;
  join(): void;
  seek(seconds: number): void;
  select(key: string): void;
  step(direction: 1 | -1): void;
  setVolume(volume: number): void;
}

const MusicContext = createContext<MusicApi | null>(null);

export function useMusic(): MusicApi {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error("useMusic must be used inside <MusicProvider>");
  return ctx;
}

interface RoomRow {
  jukebox_track: string;
  jukebox_playing: boolean;
  jukebox_pos: number;
  jukebox_at: string;
}
interface TrackRow {
  key: string;
  title: string;
  file: string;
  min_room_level: number;
  sort: number;
}

const toShared = (row: RoomRow): SharedPlayback => ({ track: row.jukebox_track, playing: row.jukebox_playing, pos: row.jukebox_pos, at: Date.parse(row.jukebox_at) });

const POLL_MS = 4000;

const ERROR_TEXT: Record<string, string> = {
  track_locked: "That song isn't unlocked yet.",
};

function readVolume(): number {
  try {
    const raw = window.localStorage.getItem("april:volume");
    return raw === null ? 0.6 : clampVolume(Number(raw));
  } catch {
    return 0.6;
  }
}

/**
 * One audio player for the whole signed-in app, so the music keeps playing while you move between
 * Home, Chat and the rest. What's playing is shared: press play, pause, skip or seek and both of you
 * follow. Browsers only let sound start from a tap, so a device that hasn't had one yet shows "Tap to listen".
 */
export function MusicProvider({ roomId, meId, partnerId, children }: { roomId: string; meId: string; partnerId: string | null; children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedKey = useRef<string | null>(null);
  const offsetRef = useRef(0); // server clock minus this device's clock, in ms
  const sharedRef = useRef<SharedPlayback | null>(null);
  const tracksRef = useRef<Track[]>([]);
  const levelRef = useRef(1);

  const [tracks, setTracks] = useState<Track[]>([]);
  const [level, setLevel] = useState(1);
  const [shared, setShared] = useState<SharedPlayback | null>(null);
  const [hearing, setHearing] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.6);
  const [partnerListening, setPartnerListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const subscribed = useRef(false);

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  useEffect(() => {
    sharedRef.current = shared;
  }, [shared]);
  useEffect(() => {
    tracksRef.current = tracks;
    levelRef.current = level;
  }, [tracks, level]);

  // ---- the audio element
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;
    const v = readVolume();
    audio.volume = v;
    const init = setTimeout(() => setVolumeState(v), 0);

    const onPlaying = () => {
      setHearing(true);
      setNeedsTap(false);
    };
    const onPause = () => setHearing(false);
    const onTime = () => setCurrentTime(audio.currentTime);
    const onMeta = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onError = () => {
      setHearing(false);
      if (audio.src) setError("The song couldn't be played on this device.");
    };
    const onEnded = () => {
      // A finished song plays again, for both of you. Both devices notice at once and write the same
      // "start over" to the shared jukebox, so it doesn't matter who gets there first.
      const cur = sharedRef.current;
      if (!cur) return;
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
      void supabase.rpc("room_jukebox_set", { p_track: cur.track, p_playing: true, p_pos: 0, p_if_track: cur.track }).then(() => undefined);
    };
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("error", onError);
    audio.addEventListener("ended", onEnded);
    return () => {
      clearTimeout(init);
      audio.pause();
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("ended", onEnded);
      audioRef.current = null;
      loadedKey.current = null;
    };
  }, [supabase]);

  // ---- fetching: the playlist once, then the shared state and the room level (live + polled)
  const refresh = useCallback(async () => {
    const [room, progress] = await Promise.all([
      supabase.from("shared_rooms").select("jukebox_track, jukebox_playing, jukebox_pos, jukebox_at").eq("id", roomId).single(),
      supabase.from("room_progression").select("xp").eq("room_id", roomId).single(),
    ]);
    if (room.data) setShared(toShared(room.data as RoomRow));
    const xp = devXpOverride() ?? progress.data?.xp;
    if (typeof xp === "number") setLevel(levelForXp(xp));
  }, [supabase, roomId]);

  const syncClock = useCallback(async () => {
    const t0 = Date.now();
    const { data } = await supabase.rpc("world_now");
    const t1 = Date.now();
    if (typeof data === "string") offsetRef.current = Date.parse(data) - (t0 + t1) / 2;
  }, [supabase]);

  useEffect(() => {
    void supabase
      .from("jukebox_tracks")
      .select("key, title, file, min_room_level, sort")
      .order("sort")
      .then(({ data }) => {
        if (data) setTracks((data as TrackRow[]).map((t) => ({ key: t.key, title: t.title, file: t.file, minLevel: t.min_room_level, sort: t.sort })));
      });
    void syncClock().then(refresh);
    const channel = supabase
      .channel(`april-jukebox:${roomId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "shared_rooms", filter: `id=eq.${roomId}` }, (payload) =>
        setShared(toShared(payload.new as RoomRow)),
      )
      .subscribe();
    const poll = setInterval(() => void refresh(), POLL_MS);
    const clock = setInterval(() => void syncClock(), 60_000);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, refresh, syncClock]);

  // ---- follow the shared state
  const follow = useCallback(() => {
    const audio = audioRef.current;
    const state = sharedRef.current;
    const track = state ? tracksRef.current.find((t) => t.key === state.track) : undefined;
    if (!audio || !state || !track) return;

    if (loadedKey.current !== track.key) {
      loadedKey.current = track.key;
      audio.src = track.file;
      setDuration(0);
      setError(null);
    }
    const target = positionAt(state, serverNow());
    if (state.playing) {
      if (audio.duration > 0 && target >= audio.duration) return; // it has ended; the "ended" handler moves things on
      if (needsCorrection(audio.currentTime, target)) audio.currentTime = target;
      if (audio.paused) {
        audio.play().catch(() => setNeedsTap(true));
      }
    } else {
      if (!audio.paused) audio.pause();
      if (needsCorrection(audio.currentTime, state.pos, 0.4)) audio.currentTime = state.pos;
      setNeedsTap(false);
    }
  }, [serverNow]);

  useEffect(() => {
    follow();
  }, [shared, tracks, follow]);
  useEffect(() => {
    const timer = setInterval(follow, 4000); // quietly corrects drift
    return () => clearInterval(timer);
  }, [follow]);

  // ---- share "I can hear it" so each of you can see you're listening together
  useEffect(() => {
    const channel = supabase.channel(`april-music:${roomId}`, { config: { presence: { key: meId } } });
    channelRef.current = channel;
    channel
      .on("presence", { event: "sync" }, () => {
        const ids = listeningIds(channel.presenceState() as Record<string, Array<{ listening?: boolean }>>);
        setPartnerListening(partnerId !== null && ids.includes(partnerId));
      })
      .subscribe((status) => {
        subscribed.current = status === "SUBSCRIBED";
        if (subscribed.current) void channel.track({ listening: audioRef.current ? !audioRef.current.paused : false });
      });
    return () => {
      subscribed.current = false;
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, roomId, meId, partnerId]);
  useEffect(() => {
    if (subscribed.current) void channelRef.current?.track({ listening: hearing });
  }, [hearing]);

  // ---- actions: all of them change the shared state, so your person hears it too
  const send = useCallback(
    (track: string, playing: boolean, pos: number) => {
      setError(null);
      setShared({ track, playing, pos, at: serverNow() }); // instant for you; the other device follows within a moment
      void supabase.rpc("room_jukebox_set", { p_track: track, p_playing: playing, p_pos: pos }).then(({ error: err }) => {
        if (err) {
          const code = err.message.match(/track_locked/)?.[0];
          setError((code && ERROR_TEXT[code]) || "Couldn't reach the jukebox. Try again.");
          void refresh();
        }
      });
    },
    [supabase, serverNow, refresh],
  );

  const toggle = useCallback(() => {
    const state = sharedRef.current;
    const audio = audioRef.current;
    if (!state || !audio) return;
    if (state.playing && !audio.paused) {
      send(state.track, false, audio.currentTime);
    } else if (state.playing) {
      audio.play().catch(() => setNeedsTap(true)); // it's playing for the room; this device just hasn't started yet
    } else {
      // This tap is what lets the browser start the sound; mirror it into the shared state.
      follow();
      void audio.play().catch(() => setNeedsTap(true));
      send(state.track, true, audio.currentTime || state.pos);
    }
  }, [send, follow]);

  const join = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    follow();
    audio.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
  }, [follow]);

  const api = useMemo<MusicApi>(() => {
    const track = shared ? (tracks.find((t) => t.key === shared.track) ?? null) : null;
    return {
      tracks,
      level,
      track,
      playing: shared?.playing ?? false,
      hearing,
      needsTap,
      currentTime,
      duration,
      volume,
      partnerListening,
      error,
      toggle,
      join,
      seek: (seconds) => {
        const state = sharedRef.current;
        if (!state || !Number.isFinite(seconds)) return;
        const pos = Math.max(0, Math.min(seconds, duration || seconds));
        if (audioRef.current) audioRef.current.currentTime = pos;
        setCurrentTime(pos);
        send(state.track, state.playing, pos);
      },
      select: (key) => send(key, true, 0),
      step: (direction) => {
        const state = sharedRef.current;
        const next = state ? stepTrack(tracksRef.current, levelRef.current, state.track, direction) : null;
        if (next) {
          void audioRef.current?.play().catch(() => setNeedsTap(true)); // keep this tap's permission to play
          send(next.key, true, 0);
        }
      },
      setVolume: (v) => {
        const next = clampVolume(v);
        if (audioRef.current) audioRef.current.volume = next;
        setVolumeState(next);
        try {
          window.localStorage.setItem("april:volume", String(next));
        } catch {
          // storage can be blocked; the volume just won't be remembered
        }
      },
    };
  }, [tracks, level, shared, hearing, needsTap, currentTime, duration, volume, partnerListening, error, toggle, join, send]);

  // Lock-screen / headphone controls on phones.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    if (api.track) navigator.mediaSession.metadata = new MediaMetadata({ title: api.track.title, artist: "April" });
    navigator.mediaSession.setActionHandler("play", () => toggle());
    navigator.mediaSession.setActionHandler("pause", () => toggle());
    return () => {
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
    };
  }, [toggle, api.track]);

  return (
    <MusicContext.Provider value={api}>
      {children}
      <MiniPlayer />
    </MusicContext.Provider>
  );
}

/** While the jukebox is playing and you're away from Home, a small pill keeps it in reach. */
function MiniPlayer() {
  const { playing, track, toggle, join, needsTap, partnerListening } = useMusic();
  const pathname = usePathname();
  if (!playing || pathname === "/home" || isGamePath(pathname)) return null;
  return (
    <div className="fixed bottom-24 left-4 z-40 md:bottom-6 md:left-6">
      <div className="flex items-center gap-2 rounded-full border border-blossom bg-paper py-1.5 pl-2 pr-4 shadow-lift">
        <button
          type="button"
          onClick={needsTap ? join : toggle}
          aria-label={needsTap ? "Tap to listen" : "Pause the music"}
          className="grid size-8 place-items-center rounded-full bg-rose text-white"
        >
          {needsTap ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
        </button>
        <Link href="/home" className="text-sm font-bold text-ink-soft hover:text-rose-deep">
          {needsTap ? "Tap to listen" : (track?.title ?? "Jukebox")}
          {partnerListening && !needsTap ? " · together" : ""}
        </Link>
      </div>
    </div>
  );
}
