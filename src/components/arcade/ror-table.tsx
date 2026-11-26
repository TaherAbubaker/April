"use client";

import { motion } from "framer-motion";
import { BookHeart, Moon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MiniShell, pillButton, primaryButton } from "@/components/arcade/mini-shell";
import { miniErrorText, type RorRound, type RorState } from "@/features/minigames/types";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

interface Props {
  me: Person;
  partner: Person;
  reduceMotion: boolean;
}

export function RorTable({ me, partner, reduceMotion }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [gameId, setGameId] = useState<string | null>(null);
  const [state, setState] = useState<RorState | null>(null);
  const [story, setStory] = useState("");
  const [isTrue, setIsTrue] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = useCallback(async () => {
    const { data, error: e } = await supabase.rpc("ror_start");
    if (e || typeof data !== "string") setError(miniErrorText(e?.message ?? ""));
    else {
      setState(null);
      setGameId(data);
    }
  }, [supabase]);

  useEffect(() => {
    const t = setTimeout(() => void start(), 0);
    return () => clearTimeout(t);
  }, [start]);

  const refresh = useCallback(async () => {
    if (!gameId) return;
    const { data } = await supabase.rpc("ror_state", { p_game: gameId });
    if (data) setState(data as RorState);
  }, [supabase, gameId]);

  useEffect(() => {
    if (!gameId) return;
    const first = setTimeout(() => void refresh(), 0);
    const poll = setInterval(() => document.visibilityState === "visible" && void refresh(), 2000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [gameId, refresh]);

  const rounds = state?.rounds ?? [];
  const lastRound: RorRound | undefined = rounds[rounds.length - 1];
  useEffect(() => {
    const t = setTimeout(() => {
      setStory("");
      setIsTrue(null);
    }, 0);
    return () => clearTimeout(t);
  }, [rounds.length]);

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true);
    setError(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) setError(miniErrorText(e.message));
    await refresh();
  };

  const names: Record<string, string> = { [me.id]: "You", [partner.id]: partner.displayName };
  const over = state?.game.status === "ended";
  const open = lastRound && lastRound.guess === null ? lastRound : null;
  const nextTeller = !lastRound ? (state?.game.startedBy ?? me.id) : lastRound.teller === me.id ? partner.id : me.id;
  const myTurnToTell = !over && !open && nextTeller === me.id;
  const iGuess = !over && open && open.teller !== me.id;
  const fooled = (id: string) => rounds.filter((r) => r.teller === id && r.guess !== null && (r.guess === "real") !== r.isTrue).length;
  const told = (id: string) => rounds.filter((r) => r.teller === id && r.guess !== null).length;

  return (
    <MiniShell
      title="Real or Rumor"
      tint="rgba(240,163,181,0.30)"
      actions={
        state && !over ? (
          <button type="button" disabled={busy} onClick={() => void run(() => supabase.rpc("ror_end", { p_game: gameId }))} className={pillButton}>
            <Moon size={15} aria-hidden="true" /> Finish
          </button>
        ) : null
      }
    >
      <div className="w-full max-w-xl">
        {error ? (
          <p role="alert" className="mx-auto mb-3 w-fit rounded-full bg-rose-deep/80 px-4 py-1.5 text-sm font-bold">
            {error}
          </p>
        ) : null}
        {!state ? (
          <p className="mt-10 text-center text-cream/70">Gathering round…</p>
        ) : (
          <>
            <h1 className="text-center font-display text-3xl font-semibold">{over ? "That's a wrap" : "Real or Rumor?"}</h1>
            <p className="mt-1 text-center text-sm text-cream/75">
              {over ? `${rounds.filter((r) => r.guess).length} stories told.` : "Take turns telling a short story. It's true, or you made it up. The other one decides."}
            </p>

            {over ? (
              <div className="mt-5 rounded-3xl bg-[#2b2142] p-6 text-center ring-1 ring-white/15">
                <p className="text-sm text-cream/80">
                  You fooled {partner.displayName} {fooled(me.id)} of {told(me.id)} times. {partner.displayName} fooled you {fooled(partner.id)} of {told(partner.id)}.
                </p>
                {state.game.xp[me.id]?.got ? <p className="mt-2 text-sm font-bold text-sun">+{state.game.xp[me.id].got} XP for your Home ({state.game.xp[me.id].night}/{state.game.xp[me.id].cap} tonight)</p> : null}
                <button type="button" onClick={() => void start()} className={`${primaryButton} mt-4`}>
                  Play again
                </button>
              </div>
            ) : null}

            {myTurnToTell ? (
              <motion.div initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-5 rounded-3xl bg-[#fff4e3] p-5 text-[#2b2142]">
                <label htmlFor="ror-story" className="font-bold">
                  Your turn. Tell a short story.
                </label>
                <textarea
                  id="ror-story"
                  value={story}
                  onChange={(e) => setStory(e.target.value.slice(0, 600))}
                  rows={5}
                  placeholder="That time I…"
                  className="mt-2 w-full resize-none rounded-xl bg-white px-3 py-2.5 text-base ring-2 ring-[#2b2142]/15 focus:outline-none focus:ring-[#2b2142]/60"
                />
                <p className="mt-3 text-sm font-bold">Is it true? (only you see this)</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {[
                    { v: true, label: "It really happened" },
                    { v: false, label: "I made it up" },
                  ].map((o) => (
                    <button key={String(o.v)} type="button" aria-pressed={isTrue === o.v} onClick={() => setIsTrue(o.v)} className={`rounded-xl px-3 py-2.5 text-sm font-bold ring-2 ${isTrue === o.v ? "bg-[#2b2142] text-cream ring-[#2b2142]" : "bg-white/70 ring-[#2b2142]/20 hover:ring-[#2b2142]/60"}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
                <button type="button" disabled={busy || !story.trim() || isTrue === null} onClick={() => void run(() => supabase.rpc("ror_tell", { p_game: gameId, p_story: story, p_true: isTrue }))} className={`${primaryButton} mt-4`}>
                  Tell it
                </button>
              </motion.div>
            ) : null}

            {!over && !open && !myTurnToTell ? (
              <p role="status" className="mt-6 text-center text-cream/80">
                {partner.displayName} is thinking of a story…
              </p>
            ) : null}

            {open ? (
              <motion.div key={open.id} initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-5 rounded-3xl bg-[#fff4e3] p-5 text-[#2b2142]">
                <p className="text-xs font-bold uppercase tracking-wide opacity-60">{open.teller === me.id ? "Your story" : `${partner.displayName}'s story`}</p>
                <p className="mt-2 whitespace-pre-wrap break-words text-lg">{open.story}</p>
                {iGuess ? (
                  <>
                    <p className="mt-4 text-sm font-bold">Real, or a rumor?</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <button type="button" disabled={busy} onClick={() => void run(() => supabase.rpc("ror_guess", { p_round: open.id, p_guess: "real" }))} className="rounded-xl bg-[#2b2142] px-3 py-3 font-bold text-cream hover:bg-[#3b2f63] disabled:opacity-60">
                        Real
                      </button>
                      <button type="button" disabled={busy} onClick={() => void run(() => supabase.rpc("ror_guess", { p_round: open.id, p_guess: "rumor" }))} className="rounded-xl bg-rose px-3 py-3 font-bold text-white hover:bg-rose-deep disabled:opacity-60">
                        Rumor
                      </button>
                    </div>
                  </>
                ) : (
                  <p role="status" className="mt-4 text-sm opacity-75">
                    Waiting for {partner.displayName} to decide… (you said it was {open.isTrue ? "true" : "made up"})
                  </p>
                )}
              </motion.div>
            ) : null}

            {rounds.length > 0 ? (
              <>
                <p className="mt-6 text-center text-xs font-bold uppercase tracking-wide text-cream/60">
                  Fooled: You {fooled(me.id)} · {partner.displayName} {fooled(partner.id)}
                </p>
                <ol className="mt-2 grid gap-2">
                  {[...rounds]
                    .reverse()
                    .filter((r) => r.guess !== null)
                    .map((r) => {
                      const right = (r.guess === "real") === r.isTrue;
                      const mine = r.teller === me.id;
                      return (
                        <li key={r.id} className="rounded-xl bg-white/10 px-4 py-3 text-sm">
                          <p className="text-xs font-bold text-sun">
                            {names[r.teller]} told · it was {r.isTrue ? "TRUE" : "a RUMOR"} · {mine ? partner.displayName : "You"} said {r.guess === "real" ? "real" : "rumor"} {right ? "(spot on)" : "(fooled!)"}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap break-words">{r.story}</p>
                          {r.isTrue ? (
                            <button type="button" disabled={busy} aria-pressed={r.kept} onClick={() => void run(() => supabase.rpc("ror_keep", { p_round: r.id, p_keep: !r.kept }))} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/20">
                              <BookHeart size={13} aria-hidden="true" /> {r.kept ? "Kept" : "Keep this one"}
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                </ol>
              </>
            ) : null}
          </>
        )}
      </div>
    </MiniShell>
  );
}
