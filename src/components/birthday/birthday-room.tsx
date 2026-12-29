"use client";

import { Cake, Flame, Music, Pause, Play, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SharedRoom } from "@/components/shared-room/shared-room";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PartyPlayer } from "@/features/birthday/player";
import { SONGS, SONG_ORDER, isSongKey, type SongKey } from "@/features/birthday/songs";
import type { PartyVisual } from "@/features/room/renderer/room-scene";
import type { PlacedItem, Person, RoomState } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";
import { useBirthdayPass } from "./birthday-gate";

interface Props {
  room: RoomState;
  me: Person;
  partner: Person | null;
  reduceMotion: boolean;
}

interface PartyState {
  now: number;
  song: string | null;
  started: number | null;
  playing: boolean;
  candles: boolean;
  flagIdx: number | null;
  flagAt: number | null;
  blownAt: number | null;
}

type OpenCard = "music" | "cake" | "door" | null;

const FLAG_KEYS = ["bd_flag_h", "bd_flag_a", "bd_flag_p", "bd_flag_p2", "bd_flag_y"];
const POLL_MS = 2000;

/** The Birthday Room: the pixel scene plus the little cards that go with its objects. It only mounts inside an unlocked gate. */
export function BirthdayRoom({ room, me, partner, reduceMotion }: Props) {
  const pass = useBirthdayPass();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const player = useMemo(() => new PartyPlayer(), []);
  const [state, setState] = useState<PartyState | null>(null);
  const [card, setCard] = useState<OpenCard>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [volume, setVolume] = useState(0.6);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const stateRef = useRef<PartyState | null>(null);

  const refresh = useCallback(async () => {
    if (!pass) return;
    const { data, error } = await supabase.rpc("birthday_party", { p_token: pass });
    if (error || !data) return;
    const d = data as Record<string, unknown>;
    const next: PartyState = {
      now: Number(d.now),
      song: typeof d.song === "string" ? d.song : null,
      started: d.started === null ? null : Number(d.started),
      playing: d.playing === true,
      candles: d.candles === true,
      flagIdx: d.flagIdx === null ? null : Number(d.flagIdx),
      flagAt: d.flagAt === null ? null : Number(d.flagAt),
      blownAt: d.blownAt === null ? null : Number(d.blownAt),
    };
    stateRef.current = next;
    setState(next);
    player.update({ song: next.song, started: next.started, playing: next.playing }, next.now);
  }, [pass, supabase, player]);

  // Keep both of you in step: poll the shared party state.
  useEffect(() => {
    if (!pass) return;
    const first = setTimeout(() => void refresh(), 0);
    const t = setInterval(() => void refresh(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [pass, refresh]);

  // Leaving the room (or locking) ends the music.
  useEffect(() => () => player.stop(), [player]);

  const visual = useCallback((): PartyVisual => {
    const s = stateRef.current;
    return {
      candles: s?.candles ?? false,
      flag: s && s.flagAt !== null && s.flagIdx !== null ? { idx: s.flagIdx, at: s.flagAt } : null,
      blownAt: s?.blownAt ?? null,
      playing: s?.playing ?? false,
    };
  }, []);

  const call = useCallback(
    async (fn: string, args: Record<string, unknown>) => {
      if (!pass || busy) return;
      setBusy(true);
      setNote(null);
      const { error } = await supabase.rpc(fn, { p_token: pass, ...args });
      if (error) setNote("That didn't go through. Try again.");
      await refresh();
      setBusy(false);
    },
    [pass, busy, supabase, refresh],
  );

  const onParty = useCallback(
    (item: PlacedItem, target: "door" | "music" | "cake" | "flag") => {
      if (target === "flag") {
        const idx = FLAG_KEYS.indexOf(item.key);
        if (idx >= 0 && pass) void supabase.rpc("birthday_flag", { p_token: pass, p_idx: idx }).then(() => void refresh());
        return;
      }
      setNote(null);
      setCard(target);
    },
    [pass, supabase, refresh],
  );

  async function turnSoundOn() {
    setSoundOn(await player.unlock());
  }

  async function pick(song: SongKey) {
    await player.unlock().then(setSoundOn);
    await call("birthday_music", { p_song: song, p_playing: true });
  }

  async function stopMusic() {
    await call("birthday_music", { p_song: state?.song && isSongKey(state.song) ? state.song : "happy", p_playing: false });
  }

  const currentKey = state?.song && isSongKey(state.song) ? state.song : null;
  const playing = state?.playing === true;
  const silentButShared = playing && !soundOn && !player.running;

  if (!pass) return null;
  return (
    <div className="grid gap-4">
      <SharedRoom
        room={room}
        me={me}
        partner={partner}
        reduceMotion={reduceMotion}
        area="birthday"
        pass={pass}
        onParty={onParty}
        party={visual}
      />

      {silentButShared ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-ink-soft">
            {SONGS[currentKey ?? "happy"].title} is playing. Tap to hear it with {partner?.displayName ?? "your person"}.
          </p>
          <Button variant="soft" onClick={() => void turnSoundOn()}>
            <Volume2 size={16} /> Turn the sound on
          </Button>
        </Card>
      ) : null}

      {card === "music" ? (
        <Card>
          <CardTitle>
            <span className="inline-flex items-center gap-2">
              <Music size={18} /> Jukebox
            </span>
          </CardTitle>
          <ul className="mt-3 grid gap-2">
            {SONG_ORDER.map((key) => {
              const s = SONGS[key];
              const active = playing && currentKey === key;
              return (
                <li key={key} className="flex items-center justify-between gap-3 rounded-2xl border border-linen-deep bg-paper px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">{s.title}</p>
                    <p className="truncate text-xs text-ink-soft">{s.blurb}</p>
                  </div>
                  {active ? (
                    <Button variant="soft" disabled={busy} onClick={() => void stopMusic()} aria-label={`Pause ${s.title}`}>
                      <Pause size={16} /> Pause
                    </Button>
                  ) : (
                    <Button variant="soft" disabled={busy} onClick={() => void pick(key)} aria-label={`Play ${s.title}`}>
                      <Play size={16} /> Play
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <label className="mt-3 flex items-center gap-3 text-sm font-bold text-ink-soft">
            <Volume2 size={16} />
            <span className="sr-only">Volume</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                setVolume(v);
                player.setVolume(v);
              }}
              className="w-full accent-[var(--color-rose-deep,#c9587a)]"
            />
          </label>
          <p className="mt-2 text-xs text-ink-soft">You both hear the same song at the same moment. Volume is just for your speakers.</p>
        </Card>
      ) : null}

      {card === "cake" ? (
        <Card>
          <CardTitle>
            <span className="inline-flex items-center gap-2">
              <Cake size={18} /> The cake
            </span>
          </CardTitle>
          {state?.candles ? (
            <>
              <p className="mt-2 text-sm text-ink-soft">The candles are lit. Close your eyes and make a wish, then blow them out.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => void call("birthday_candles", { p_lit: false })}>
                  Blow out the candles
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-ink-soft">
                {state?.blownAt ? "Hope the wish was a good one. Light them again whenever you like." : "Three little candles, ready when you are."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => void call("birthday_candles", { p_lit: true })}>
                  <Flame size={16} /> Light the candles
                </Button>
              </div>
            </>
          )}
        </Card>
      ) : null}

      {card === "door" ? (
        <Card>
          <CardTitle>Leave the Birthday Room?</CardTitle>
          <p className="mt-2 text-sm text-ink-soft">The door locks behind you. Next time you will need the password again.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => router.push("/home")}>Leave the room</Button>
            <Button variant="soft" onClick={() => setCard(null)}>
              Stay a little longer
            </Button>
          </div>
        </Card>
      ) : null}

      {note ? <p className="text-sm font-bold text-rose-deep">{note}</p> : null}
    </div>
  );
}
