"use client";

import { Pause } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { clampVolume, listeningIds, SONG } from "@/features/music/format";

interface MusicApi {
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  loop: boolean;
  /** Your person is listening to the jukebox right now too. */
  partnerListening: boolean;
  /** Set when the browser refused to play (for example, blocked audio). */
  error: string | null;
  toggle(): void;
  seek(seconds: number): void;
  setVolume(volume: number): void;
  setLoop(loop: boolean): void;
}

const MusicContext = createContext<MusicApi | null>(null);

export function useMusic(): MusicApi {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error("useMusic must be used inside <MusicProvider>");
  return ctx;
}

function readStored<T>(key: string, fallback: T, parse: (raw: string) => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : parse(raw);
  } catch {
    return fallback;
  }
}
function store(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // storage can be blocked; the setting just won't be remembered
  }
}

/**
 * One audio player for the whole signed-in app, so the music keeps playing while you move between
 * Home, Chat and the rest. Playback always starts from a click (browsers block anything else), and
 * "listening" is shared over presence so you can see when you're listening together.
 */
export function MusicProvider({ roomId, meId, partnerId, children }: { roomId: string; meId: string; partnerId: string | null; children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.6);
  const [loop, setLoopState] = useState(true);
  const [partnerListening, setPartnerListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  const subscribed = useRef(false);

  // Create the player once, on the client.
  useEffect(() => {
    const audio = new Audio(SONG.src);
    audio.preload = "metadata";
    audioRef.current = audio;
    const v = clampVolume(readStored("april:volume", 0.6, Number));
    const l = readStored("april:loop", true, (raw) => raw === "1");
    audio.volume = v;
    audio.loop = l;
    // Initial values from storage can only be read on the client.
    const init = setTimeout(() => {
      setVolumeState(v);
      setLoopState(l);
    }, 0);

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => setCurrentTime(audio.currentTime);
    const onMeta = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onError = () => {
      setPlaying(false);
      setError("The song couldn't be played on this device.");
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onPause);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("error", onError);

    return () => {
      clearTimeout(init);
      audio.pause();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onPause);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, []);

  // Share "I'm listening" with your person.
  useEffect(() => {
    const supabase = createClient();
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
  }, [roomId, meId, partnerId]);

  useEffect(() => {
    if (subscribed.current) void channelRef.current?.track({ listening: playing });
  }, [playing]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setError(null);
      audio.play().catch(() => setError("Your browser blocked the music. Tap play again."));
    } else {
      audio.pause();
    }
  }, []);

  // Lock-screen / headphone controls on phones.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: SONG.title, artist: SONG.artist });
    navigator.mediaSession.setActionHandler("play", () => toggle());
    navigator.mediaSession.setActionHandler("pause", () => toggle());
    return () => {
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
    };
  }, [toggle]);

  const api = useMemo<MusicApi>(
    () => ({
      playing,
      currentTime,
      duration,
      volume,
      loop,
      partnerListening,
      error,
      toggle,
      seek: (seconds) => {
        const audio = audioRef.current;
        if (audio && Number.isFinite(seconds)) {
          audio.currentTime = Math.max(0, Math.min(seconds, audio.duration || seconds));
          setCurrentTime(audio.currentTime);
        }
      },
      setVolume: (v) => {
        const next = clampVolume(v);
        if (audioRef.current) audioRef.current.volume = next;
        setVolumeState(next);
        store("april:volume", String(next));
      },
      setLoop: (value) => {
        if (audioRef.current) audioRef.current.loop = value;
        setLoopState(value);
        store("april:loop", value ? "1" : "0");
      },
    }),
    [playing, currentTime, duration, volume, loop, partnerListening, error, toggle],
  );

  return (
    <MusicContext.Provider value={api}>
      {children}
      <MiniPlayer />
    </MusicContext.Provider>
  );
}

/** While music plays and you're away from Home, a small pill keeps it in reach. */
function MiniPlayer() {
  const { playing, toggle, partnerListening } = useMusic();
  const pathname = usePathname();
  if (!playing || pathname === "/home") return null;
  return (
    <div className="fixed bottom-24 left-4 z-40 md:bottom-6 md:left-6">
      <div className="flex items-center gap-2 rounded-full border border-blossom bg-paper py-1.5 pl-2 pr-4 shadow-lift">
        <button type="button" onClick={toggle} aria-label="Pause the music" className="grid size-8 place-items-center rounded-full bg-rose text-white">
          <Pause size={16} aria-hidden="true" />
        </button>
        <Link href="/home" className="text-sm font-bold text-ink-soft hover:text-rose-deep">
          {SONG.title}
          {partnerListening ? " · together" : ""}
        </Link>
      </div>
    </div>
  );
}

