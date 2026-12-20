"use client";

import { KeepMemoryButton } from "@/components/memories/keep-button";
import { motion } from "framer-motion";
import { ArrowLeft, Flag } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRequests } from "@/components/requests/requests-provider";
import { EMPTY_SCOREBOARD, MATCH_COLUMNS, type Scoreboard } from "@/features/arcade/uno";
import { xoErrorText, type XoMatchRow } from "@/features/arcade/xo";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

interface Props {
  me: Person;
  partner: Person;
  initialMatch: XoMatchRow;
  initialScoreboard: Scoreboard;
  reduceMotion: boolean;
}

/** A pixel X or O, drawn from rectangles so it matches the rest of April. */
function Mark({ kind, win }: { kind: "x" | "o"; win: boolean }) {
  const fill = kind === "x" ? "#f0a3b5" : "#f2c36b";
  return (
    <svg viewBox="0 0 10 10" shapeRendering="crispEdges" className={`size-3/5 ${win ? "drop-shadow-[0_0_6px_rgba(255,236,170,0.9)]" : ""}`} aria-hidden="true">
      {kind === "x" ? (
        <g fill={fill}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <g key={i}>
              <rect x={1 + i} y={1 + i} width="2" height="2" />
              <rect x={7 - i} y={1 + i} width="2" height="2" />
            </g>
          ))}
        </g>
      ) : (
        <g fill={fill}>
          <rect x="3" y="0" width="4" height="2" />
          <rect x="3" y="8" width="4" height="2" />
          <rect x="0" y="3" width="2" height="4" />
          <rect x="8" y="3" width="2" height="4" />
          <rect x="1" y="1" width="2" height="2" />
          <rect x="7" y="1" width="2" height="2" />
          <rect x="1" y="7" width="2" height="2" />
          <rect x="7" y="7" width="2" height="2" />
        </g>
      )}
    </svg>
  );
}

export function XoTable({ me, partner, initialMatch, initialScoreboard, reduceMotion }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const { send } = useRequests();
  const [match, setMatch] = useState(initialMatch);
  const [board, setBoard] = useState(initialScoreboard ?? EMPTY_SCOREBOARD);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [rematchSent, setRematchSent] = useState(false);
  const seqRef = useRef(initialMatch.seq);

  const refresh = useCallback(async () => {
    const { data } = await supabase.from("game_matches").select(MATCH_COLUMNS).eq("id", initialMatch.id).maybeSingle();
    const m = data as unknown as XoMatchRow | null;
    if (m && m.seq >= seqRef.current) {
      seqRef.current = m.seq;
      setMatch(m);
    }
  }, [supabase, initialMatch.id]);

  useEffect(() => {
    const channel = supabase
      .channel(`april-game:${initialMatch.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_matches", filter: `id=eq.${initialMatch.id}` }, () => void refresh())
      .subscribe();
    const poll = setInterval(() => void refresh(), 2000);
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [supabase, initialMatch.id, refresh]);

  const finished = match.status !== "active";
  useEffect(() => {
    if (!finished) return;
    void supabase.rpc("game_scoreboard").then(({ data }) => data && setBoard(data as Scoreboard));
  }, [finished, supabase]);

  const place = async (cell: number) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc("xo_play", { p_match: match.id, p_cell: cell });
    if (e) setError(xoErrorText(e.message));
    await refresh();
    setBusy(false);
  };

  const giveUp = async () => {
    setConfirmGiveUp(false);
    const { error: e } = await supabase.rpc("xo_resign", { p_match: match.id });
    if (e) setError(xoErrorText(e.message));
    await refresh();
  };

  const rematch = async () => {
    setRematchSent(true);
    const e = await send("game_invite", { game: "xo" });
    if (e) {
      setRematchSent(false);
      setError(e);
    }
  };

  const st = match.state;
  const myTurn = match.status === "active" && match.turn === me.id;
  const myMark = st.marks[me.id];
  const winLine = new Set(st.lines ?? []);
  const myWins = board.wins[me.id] ?? 0;
  const theirWins = board.wins[partner.id] ?? 0;
  const iWon = match.winner === me.id;
  const draw = finished && match.winner === null && match.status === "finished";
  const myXp = st.xp?.[me.id];
  const abandoned = match.status === "abandoned";

  return (
    <div data-game-screen className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#241b36] text-cream" style={{ backgroundImage: "radial-gradient(ellipse at 50% 45%, #3f2f5c 0%, #241b36 70%)" }}>
      <header className="flex items-center gap-2 px-3 py-2">
        <Link href="/play" aria-label="Leave to the Arcade" className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="flex-1 text-center">
          <p className="font-display text-lg font-semibold leading-none">XO</p>
          <p className="mt-0.5 text-xs text-cream/70">
            {me.displayName} {myWins} – {theirWins} {partner.displayName}
          </p>
        </div>
        {match.status === "active" ? (
          <button type="button" onClick={() => setConfirmGiveUp(true)} aria-label="Give up" className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
            <Flag className="size-5" />
          </button>
        ) : (
          <span className="size-10" />
        )}
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-5 px-4 pb-6">
        <p role="status" className="min-h-7 text-center text-lg font-bold">
          {match.status === "active" ? (myTurn ? `Your turn — you're ${myMark?.toUpperCase()}` : `${partner.displayName} is thinking…`) : abandoned ? "Game ended. No points either way." : draw ? "A draw!" : iWon ? "You win!" : `${partner.displayName} wins`}
        </p>
        {error ? (
          <p role="alert" className="rounded-full bg-rose-deep/80 px-4 py-1 text-sm font-bold">
            {error}
          </p>
        ) : null}

        <div className="grid aspect-square w-full max-w-[min(26rem,70vh)] shrink-0 grid-cols-3 grid-rows-3 gap-2 rounded-3xl bg-[#3a2c55] p-2.5 ring-1 ring-white/10" role="grid" aria-label="XO board">
          {Array.from({ length: 9 }, (_, i) => {
            const c = st.board[i];
            const win = winLine.has(i);
            const open = c === "." && myTurn && !busy;
            return (
              <motion.button
                key={i}
                type="button"
                role="gridcell"
                disabled={!open}
                aria-label={`Square ${i + 1}${c === "." ? ", empty" : `, ${c.toUpperCase()}`}`}
                onClick={() => void place(i)}
                whileHover={open && !reduceMotion ? { scale: 1.04 } : undefined}
                className={`grid place-items-center rounded-2xl transition ${win ? "bg-[#6a4d8f]" : "bg-[#2b2142]"} ${open ? "cursor-pointer hover:bg-[#4a3870]" : "cursor-default"}`}
              >
                {c !== "." ? (
                  <motion.span initial={reduceMotion ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 24 }} className="grid size-full place-items-center">
                    <Mark kind={c as "x" | "o"} win={win} />
                  </motion.span>
                ) : open ? (
                  <span className="size-3/5 opacity-0 transition-opacity hover:opacity-30">
                    <Mark kind={myMark ?? "x"} win={false} />
                  </span>
                ) : null}
              </motion.button>
            );
          })}
        </div>

        {finished ? (
          <div data-noshot className="flex flex-col items-center gap-3 text-center">
            {myXp && !abandoned ? <p className="text-sm font-bold text-sun">{myXp.got > 0 ? `+${myXp.got} XP for your Home (${myXp.night}/${myXp.cap} tonight)` : "You are full of XP for tonight. Back tomorrow!"}</p> : null}
            {abandoned ? null : !draw ? <p className="text-sm text-cream/75">+1 point for {iWon ? "you" : partner.displayName}</p> : <p className="text-sm text-cream/75">No point for a draw.</p>}
            {match.status === "finished" ? <KeepMemoryButton matchId={match.id} /> : null}
            <div className="flex gap-2">
              <button type="button" disabled={rematchSent} onClick={() => void rematch()} className="rounded-full bg-rose px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-60">
                {rematchSent ? `Waiting for ${partner.displayName}…` : "Play again"}
              </button>
              <Link href="/play" className="rounded-full bg-white/10 px-5 py-2.5 text-sm font-bold hover:bg-white/20">
                Back to the Arcade
              </Link>
            </div>
          </div>
        ) : null}
      </main>

      {confirmGiveUp ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/60 px-6" role="dialog" aria-modal="true" aria-label="Give up?">
          <div className="w-full max-w-xs rounded-2xl bg-[#2b2142] p-5 text-center ring-1 ring-white/15">
            <p className="font-display text-xl font-semibold">End this game?</p>
            <p className="mt-1 text-sm text-cream/75">Nobody loses and nobody gets a point.</p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={() => setConfirmGiveUp(false)} className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
                Keep playing
              </button>
              <button type="button" onClick={() => void giveUp()} className="rounded-full bg-rose px-4 py-2 text-sm font-bold text-white hover:bg-rose-deep">
                End game
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
