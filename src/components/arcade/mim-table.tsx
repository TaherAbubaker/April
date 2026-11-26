"use client";

import { motion } from "framer-motion";
import { Flag } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MiniShell, pillButton, primaryButton } from "@/components/arcade/mini-shell";
import { miniErrorText, type MimState } from "@/features/minigames/types";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

interface Props {
  me: Person;
  partner: Person;
  reduceMotion: boolean;
}

export function MimTable({ me, partner, reduceMotion }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [gameId, setGameId] = useState<string | null>(null);
  const [state, setState] = useState<MimState | null>(null);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = useCallback(async () => {
    const { data, error: e } = await supabase.rpc("mim_start");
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
    const { data } = await supabase.rpc("mim_state", { p_game: gameId });
    if (data) setState(data as MimState);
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

  const round = state?.game.round ?? 1;
  useEffect(() => {
    const t = setTimeout(() => setWord(""), 0);
    return () => clearTimeout(t);
  }, [round, gameId]);

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true);
    setError(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) setError(miniErrorText(e.message));
    await refresh();
  };

  const active = state?.game.status === "active";
  const last = state?.history[state.history.length - 1];
  const [ids] = useState(() => [me.id, partner.id]);
  const lastWords = last ? ids.map((id) => last.words[id]).filter(Boolean) : [];
  const names: Record<string, string> = { [me.id]: "You", [partner.id]: partner.displayName };

  return (
    <MiniShell
      title="Meet in the Middle"
      tint="rgba(120,200,190,0.30)"
      actions={
        active ? (
          <button type="button" disabled={busy} onClick={() => void run(() => supabase.rpc("mim_end", { p_game: gameId }))} className={pillButton}>
            <Flag size={15} aria-hidden="true" /> Give up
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
          <p className="mt-10 text-center text-cream/70">Setting the table…</p>
        ) : (
          <>
            <h1 className="text-center font-display text-3xl font-semibold">{state.game.status === "matched" ? "You met in the middle!" : state.game.status === "ended" ? "No meeting this time" : `Round ${round}`}</h1>

            {state.game.status === "matched" ? (
              <motion.div initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-4 rounded-3xl bg-[#fff4e3] p-6 text-center text-[#2b2142]">
                <p className="text-sm font-bold uppercase tracking-wide opacity-60">You both wrote</p>
                <p className="mt-1 font-display text-5xl font-semibold">{state.game.word}</p>
                <p className="mt-2 text-sm opacity-70">in {state.history.length} {state.history.length === 1 ? "round" : "rounds"}.</p>
                {state.game.xp[me.id]?.got ? <p className="mt-2 text-sm font-bold text-rose-deep">+{state.game.xp[me.id].got} XP for your Home ({state.game.xp[me.id].night}/{state.game.xp[me.id].cap} tonight)</p> : null}
              </motion.div>
            ) : state.game.status === "ended" ? (
              <p className="mt-3 text-center text-cream/75">That one got away from you. It happens to the best pairs. Try a fresh start.</p>
            ) : (
              <p className="mt-2 text-center text-sm text-cream/75">
                {round === 1 ? "Both type any word, in secret. Then try to land on the same one." : `Type a word that sits between “${lastWords[0] ?? ""}” and “${lastWords[1] ?? ""}”.`}
              </p>
            )}

            {active && state.current ? (
              <div className="mt-5 rounded-3xl bg-[#fff4e3] p-5 text-[#2b2142]">
                {state.current.mine ? (
                  <div role="status" className="text-center">
                    <p className="font-bold">Sealed: {state.current.mine} 🔒</p>
                    <p className="mt-0.5 text-sm opacity-70">{state.current.theirsSealed ? "Revealing…" : `Waiting for ${partner.displayName}…`}</p>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(() => supabase.rpc("mim_submit", { p_game: gameId, p_word: word }));
                    }}
                    className="flex flex-col gap-3 sm:flex-row"
                  >
                    <label className="sr-only" htmlFor="mim-word">
                      Your word
                    </label>
                    <input
                      id="mim-word"
                      value={word}
                      maxLength={24}
                      autoComplete="off"
                      autoFocus
                      onChange={(e) => setWord(e.target.value)}
                      placeholder="One word"
                      className="min-w-0 flex-1 rounded-xl bg-white px-4 py-3 text-lg ring-2 ring-[#2b2142]/15 focus:outline-none focus:ring-[#2b2142]/60"
                    />
                    <button type="submit" disabled={busy || !word.trim()} className={primaryButton}>
                      Seal it
                    </button>
                  </form>
                )}
                <p className="mt-3 min-h-5 text-center text-sm opacity-70">{state.current.theirsSealed && !state.current.mine ? `${partner.displayName} has sealed theirs.` : ""}</p>
              </div>
            ) : (
              <div className="mt-5 text-center">
                <button type="button" onClick={() => void start()} className={primaryButton}>
                  Play again
                </button>
              </div>
            )}

            {state.history.length > 0 ? (
              <ol className="mt-6 grid gap-2">
                {[...state.history].reverse().map((h) => (
                  <li key={h.round} className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-2.5 text-sm">
                    <span className="text-xs font-bold uppercase tracking-wide text-cream/60">Round {h.round}</span>
                    <span className="font-bold">
                      {ids.map((id) => `${names[id]}: ${h.words[id]}`).join("   ·   ")}
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}
          </>
        )}
      </div>
    </MiniShell>
  );
}
