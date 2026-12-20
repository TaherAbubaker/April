"use client";

import { KeepMemoryButton } from "@/components/memories/keep-button";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Flag, Music, Pause } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMusic } from "@/components/music/music-provider";
import { useRequests } from "@/components/requests/requests-provider";
import { cardBackUrl, cardFaceUrl, CARD_H, CARD_W } from "@/features/arcade/card-art";
import {
  canPlayCard,
  COLOR_NAME,
  describeCard,
  gameErrorText,
  isWild,
  MATCH_COLUMNS,
  sortHand,
  UNO_COLORS,
  type MatchRow,
  type Scoreboard,
  type UnoColor,
} from "@/features/arcade/uno";
import { paintAvatar } from "@/features/room/renderer/avatar";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

interface Props {
  me: Person;
  partner: Person;
  initialMatch: MatchRow;
  initialHand: string[];
  initialScoreboard: Scoreboard;
  reduceMotion: boolean;
}

const COLOR_HEX: Record<UnoColor, string> = { r: "#d8584a", y: "#f2d05b", g: "#6fae78", b: "#5b95cf" };
const REACTIONS = ["😂", "😭", "😡", "❤️", "👏"];

function avatarUrl(cfg: Person["avatar"]): string {
  const c = document.createElement("canvas");
  c.width = 14;
  c.height = 22;
  paintAvatar(c.getContext("2d")!, cfg, "idle0");
  return c.toDataURL("image/png");
}

function Card({ card, scale, className = "", style }: { card: string | null; scale: number; className?: string; style?: React.CSSProperties }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setSrc(card ? cardFaceUrl(card) : cardBackUrl()), 0);
    return () => clearTimeout(t);
  }, [card]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src ?? undefined}
      alt={card ? describeCard(card) : "A face-down card"}
      width={CARD_W * scale}
      height={CARD_H * scale}
      draggable={false}
      className={className}
      style={{ imageRendering: "pixelated", width: CARD_W * scale, height: CARD_H * scale, ...style }}
    />
  );
}

function lastText(m: MatchRow, names: Record<string, string>, myId: string): string {
  const l = m.state.last;
  const who = l.by ? (l.by === myId ? "You" : (names[l.by] ?? "They")) : "";
  const verb = (you: string, they: string) => (l.by === myId ? you : they);
  switch (l.kind) {
    case "start":
      return "Cards dealt. Good luck!";
    case "play":
      return `${who} ${verb("played", "played")} ${describeCard(l.card ?? "", l.color)}${l.uno ? " and called UNO!" : ""}`;
    case "draw":
      return `${who} ${verb("drew", "drew")} ${l.n ?? 1} card${(l.n ?? 1) === 1 ? "" : "s"}`;
    case "pass":
      return `${who} ${verb("passed", "passed")}`;
    case "uno":
      return `${who} ${verb("called", "called")} UNO!`;
    case "catch":
      return `${who} caught ${l.victim === myId ? "you" : (names[l.victim ?? ""] ?? "them")} without UNO: +${l.n ?? 2}`;
    case "resign":
      return `${who} gave up`;
    default:
      return "";
  }
}

export function UnoTable({ me, partner, initialMatch, initialHand, initialScoreboard, reduceMotion }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const music = useMusic();
  const { send } = useRequests();
  const [match, setMatch] = useState(initialMatch);
  const [hand, setHand] = useState(initialHand);
  const [board, setBoard] = useState(initialScoreboard);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [armedUno, setArmedUno] = useState(false);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [rematchSent, setRematchSent] = useState(false);
  const [reaction, setReaction] = useState<{ emoji: string; n: number } | null>(null);
  const seqRef = useRef(initialMatch.seq);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [scale, setScale] = useState(2);
  useEffect(() => {
    const fit = () => setScale(window.innerWidth >= 1100 && window.innerHeight >= 760 ? 4 : window.innerWidth >= 700 ? 3 : 2);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const [avatars, setAvatars] = useState<{ me: string; them: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setAvatars({ me: avatarUrl(me.avatar), them: avatarUrl(partner.avatar) }), 0);
    return () => clearTimeout(t);
  }, [me.avatar, partner.avatar]);

  const refresh = useCallback(async () => {
    const [{ data: m }, { data: h }] = await Promise.all([
      supabase.from("game_matches").select(MATCH_COLUMNS).eq("id", initialMatch.id).maybeSingle(),
      supabase.from("game_hands").select("cards").eq("match_id", initialMatch.id).eq("user_id", me.id).maybeSingle(),
    ]);
    if (m && (m as MatchRow).seq >= seqRef.current) {
      seqRef.current = (m as MatchRow).seq;
      setMatch(m as MatchRow);
      if (h) setHand(h.cards as string[]);
    }
  }, [supabase, initialMatch.id, me.id]);

  useEffect(() => {
    const channel = supabase
      .channel(`april-game:${initialMatch.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_matches", filter: `id=eq.${initialMatch.id}` }, () => void refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "game_hands", filter: `match_id=eq.${initialMatch.id}` }, () => void refresh())
      .on("broadcast", { event: "react" }, ({ payload }) => {
        if (payload?.by !== me.id) setReaction({ emoji: String(payload.emoji), n: Date.now() });
      })
      .subscribe();
    channelRef.current = channel;
    const poll = setInterval(() => void refresh(), 2000);
    return () => {
      clearInterval(poll);
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, initialMatch.id, refresh, me.id]);

  useEffect(() => {
    if (!reaction) return;
    const t = setTimeout(() => setReaction(null), 2200);
    return () => clearTimeout(t);
  }, [reaction]);

  // Scores update when the game ends.
  const finished = match.status !== "active";
  useEffect(() => {
    if (!finished) return;
    void supabase.rpc("game_scoreboard").then(({ data }) => data && setBoard(data as Scoreboard));
  }, [finished, supabase]);

  const act = useCallback(
    async (fn: string, args: Record<string, unknown>) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      const { error: err } = await supabase.rpc(fn, args);
      if (err) setError(gameErrorText(err.message));
      setArmedUno(false);
      await refresh();
      setBusy(false);
    },
    [busy, supabase, refresh],
  );

  const st = match.state;
  const myTurn = match.status === "active" && match.turn === me.id;
  const names = { [me.id]: me.displayName, [partner.id]: partner.displayName };
  const theirCount = st.counts[partner.id] ?? 0;
  const sorted = useMemo(() => sortHand(hand), [hand]);
  const playable = (c: string) => myTurn && (!st.drew ? canPlayCard(c, st.top, st.color, st.pending) : false);
  const canPlayAny = sorted.some(playable);

  const play = (card: string) => {
    if (!myTurn) return;
    if (isWild(card)) {
      setPickFor(card);
      return;
    }
    void act("uno_play", { p_match: match.id, p_card: card, p_uno: armedUno });
  };
  const pickColor = (c: UnoColor) => {
    const card = pickFor;
    setPickFor(null);
    if (card) void act("uno_play", { p_match: match.id, p_card: card, p_color: c, p_uno: armedUno });
  };

  const iWon = match.winner === me.id;
  const myWins = board.wins[me.id] ?? 0;
  const theirWins = board.wins[partner.id] ?? 0;
  const mayCallLate = st.catchable === me.id;
  const mayCatch = st.catchable === partner.id;
  const spin = reduceMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 420, damping: 32 };

  const rematch = async () => {
    setRematchSent(true);
    const e = await send("game_invite", { game: "uno" });
    if (e) {
      setRematchSent(false);
      setError(e);
    }
  };

  return (
    <div data-game-screen className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#241b36] text-cream" style={{ backgroundImage: "radial-gradient(ellipse at 50% 45%, #3f2f5c 0%, #241b36 70%)" }}>
      <header className="flex items-center gap-2 px-3 py-2">
        <Link href="/play" aria-label="Leave to the Arcade" className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="flex-1 text-center">
          <p className="font-display text-lg font-semibold leading-none">UNO</p>
          <p className="mt-0.5 text-xs text-cream/70">
            {me.displayName} {myWins} – {theirWins} {partner.displayName}
          </p>
        </div>
        <button type="button" onClick={() => music.toggle()} aria-label={music.playing ? "Pause music" : "Play music"} className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
          {music.playing ? <Pause className="size-5" /> : <Music className="size-5" />}
        </button>
        {match.status === "active" ? (
          <button type="button" onClick={() => setConfirmGiveUp(true)} aria-label="Give up" className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20">
            <Flag className="size-5" />
          </button>
        ) : null}
      </header>

      {/* opponent */}
      <section className="flex flex-col items-center px-3" aria-label={`${partner.displayName}'s cards`}>
        <div className="flex items-center gap-2">
          {avatars ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatars.them} alt="" width={28} height={44} style={{ imageRendering: "pixelated" }} className={match.turn === partner.id && match.status === "active" ? "drop-shadow-[0_0_6px_#ffd36b]" : ""} />
          ) : null}
          <p className="text-sm font-bold">
            {partner.displayName} <span className="font-normal text-cream/70">· {theirCount} card{theirCount === 1 ? "" : "s"}</span>
          </p>
          <AnimatePresence>
            {reaction ? (
              <motion.span key={reaction.n} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -4, opacity: 1, scale: 1.2 }} exit={{ opacity: 0 }} className="text-2xl">
                {reaction.emoji}
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>
        <div className="mt-1 flex h-[70px] items-start justify-center" style={{ height: CARD_H * 1.5 }}>
          {Array.from({ length: Math.min(theirCount, 12) }).map((_, i, a) => (
            <Card key={i} card={null} scale={1.5} style={{ marginLeft: i === 0 ? 0 : -Math.max(14, 30 - a.length * 1.2) }} />
          ))}
        </div>
      </section>

      {/* table centre */}
      <section className="flex flex-1 flex-col items-center justify-center gap-3 px-3">
        <p className="min-h-5 text-center text-sm text-cream/80" aria-live="polite">
          {lastText(match, names, me.id)}
        </p>
        <div className="flex items-center gap-6">
          <button type="button" disabled={!myTurn || st.drew || busy} onClick={() => void act("uno_draw", { p_match: match.id })} aria-label="Draw a card" className="relative rounded-md outline-offset-4 enabled:hover:-translate-y-1 enabled:active:translate-y-0 transition-transform disabled:opacity-80">
            <Card card={null} scale={scale} />
            {myTurn && !st.drew && !canPlayAny ? <span className="absolute inset-0 animate-pulse rounded-md ring-4 ring-sun" /> : null}
          </button>
          <div className="relative">
            <span className="absolute -inset-2 rounded-xl" style={{ boxShadow: `0 0 0 4px ${COLOR_HEX[st.color]}, 0 0 24px ${COLOR_HEX[st.color]}88` }} aria-hidden="true" />
            <AnimatePresence mode="popLayout">
              <motion.div key={`${match.seq}-${st.top}`} initial={reduceMotion ? false : { y: 90, scale: 0.8, rotate: -8, opacity: 0 }} animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }} transition={spin}>
                <Card card={st.top} scale={scale} />
              </motion.div>
            </AnimatePresence>
            {st.pending > 0 ? <span className="absolute -right-3 -top-3 rounded-full bg-rose px-2 py-0.5 text-xs font-bold text-white shadow-lift">+{st.pending}</span> : null}
          </div>
        </div>
        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: COLOR_HEX[st.color] }}>
          {COLOR_NAME[st.color]} to match
        </p>
        <p className="text-sm font-bold" aria-live="polite">
          {match.status !== "active" ? "" : myTurn ? (st.drew ? "Play the card you drew, or pass." : st.pending > 0 ? `Stack a draw card or take ${st.pending}.` : canPlayAny ? "Your turn" : "Nothing fits — draw a card.") : `${partner.displayName} is thinking…`}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {myTurn && st.drew ? (
            <button type="button" onClick={() => void act("uno_pass", { p_match: match.id })} className="rounded-full bg-white/15 px-5 py-2 text-sm font-bold hover:bg-white/25">
              Pass
            </button>
          ) : null}
          {myTurn && !st.drew && st.pending > 0 ? (
            <button type="button" onClick={() => void act("uno_draw", { p_match: match.id })} className="rounded-full bg-white/15 px-5 py-2 text-sm font-bold hover:bg-white/25">
              Take {st.pending}
            </button>
          ) : null}
          {mayCatch ? (
            <button type="button" onClick={() => void act("uno_catch", { p_match: match.id })} className="animate-pulse rounded-full bg-rose px-5 py-2 text-sm font-bold text-white">
              Catch! No UNO
            </button>
          ) : null}
          {mayCallLate ? (
            <button type="button" onClick={() => void act("uno_call", { p_match: match.id })} className="animate-pulse rounded-full bg-sun px-5 py-2 text-sm font-bold text-dusk">
              UNO!
            </button>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="rounded-full bg-rose/90 px-4 py-1 text-sm font-bold text-white">
            {error}
          </p>
        ) : null}
      </section>

      {/* my hand */}
      <section className="px-2 pb-3" aria-label="Your cards">
        <div className="mb-1 flex items-center justify-center gap-2">
          {avatars ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatars.me} alt="" width={20} height={32} style={{ imageRendering: "pixelated" }} />
          ) : null}
          <span className="text-xs font-bold text-cream/80">{me.displayName}</span>
          {myTurn && hand.length === 2 ? (
            <button type="button" aria-pressed={armedUno} onClick={() => setArmedUno((v) => !v)} className={`rounded-full px-3 py-1 text-xs font-bold ${armedUno ? "bg-sun text-dusk" : "bg-white/15"}`}>
              {armedUno ? "UNO armed ✓" : "Say UNO"}
            </button>
          ) : null}
          <span className="ml-2 flex gap-1">
            {REACTIONS.map((e) => (
              <button key={e} type="button" aria-label={`React ${e}`} onClick={() => { setReaction(null); void channelRef.current?.send({ type: "broadcast", event: "react", payload: { by: me.id, emoji: e } }); }} className="text-base opacity-70 hover:opacity-100">
                {e}
              </button>
            ))}
          </span>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="mx-auto flex w-max min-w-full justify-center px-2 pt-4">
            {sorted.map((c, i) => {
              const ok = playable(c);
              return (
                <motion.button
                  key={`${c}-${i}`}
                  type="button"
                  layout={!reduceMotion}
                  transition={spin}
                  disabled={!ok || busy}
                  onClick={() => play(c)}
                  aria-label={`${describeCard(c)}${ok ? "" : " (can't play)"}`}
                  className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-sun"
                  style={{ marginLeft: i === 0 ? 0 : sorted.length > 9 ? -26 : sorted.length > 6 ? -14 : 6, transform: ok ? "translateY(-14px)" : undefined, opacity: myTurn && !ok ? 0.45 : 1 }}
                >
                  <Card card={c} scale={scale} />
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* colour picker */}
      {pickFor ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/60" role="dialog" aria-label="Pick a colour">
          <div className="rounded-2xl bg-[#2b2142] p-5 text-center">
            <p className="mb-3 font-display text-lg font-semibold">Pick a colour</p>
            <div className="grid grid-cols-2 gap-3">
              {UNO_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => pickColor(c)} className="h-16 w-24 rounded-lg text-sm font-bold text-dusk shadow-lift hover:scale-105" style={{ background: COLOR_HEX[c] }}>
                  {COLOR_NAME[c]}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setPickFor(null)} className="mt-3 text-sm text-cream/70 underline">
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {confirmGiveUp ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/60" role="dialog" aria-label="Give up">
          <div className="max-w-xs rounded-2xl bg-[#2b2142] p-5 text-center">
            <p className="font-display text-lg font-semibold">End this game?</p>
            <p className="mt-1 text-sm text-cream/70">Nobody loses and nobody gets a point.</p>
            <div className="mt-4 flex justify-center gap-3">
              <button type="button" onClick={() => setConfirmGiveUp(false)} className="rounded-full bg-white/15 px-4 py-2 text-sm font-bold">
                Keep playing
              </button>
              <button type="button" onClick={() => { setConfirmGiveUp(false); void act("uno_resign", { p_match: match.id }); }} className="rounded-full bg-rose px-4 py-2 text-sm font-bold text-white">
                End game
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* result */}
      {finished ? (
        <div data-noshot className="absolute inset-0 z-20 grid place-items-center bg-black/70" role="dialog" aria-label="Game over">
          <motion.div initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative w-[min(92vw,22rem)] overflow-hidden rounded-2xl bg-[#2b2142] p-6 text-center shadow-lift ring-1 ring-rose/40">
            {!reduceMotion && match.winner
              ? Array.from({ length: 18 }).map((_, i) => (
                  <motion.span key={i} className="absolute top-0 size-2 rounded-sm" style={{ left: `${(i * 37) % 100}%`, background: Object.values(COLOR_HEX)[i % 4] }} initial={{ y: -10, opacity: 1 }} animate={{ y: 360, opacity: 0, rotate: 240 }} transition={{ duration: 2.2 + (i % 5) * 0.3, delay: (i % 6) * 0.1, repeat: Infinity }} />
                ))
              : null}
            <p className="font-display text-3xl font-semibold">
              {match.status === "abandoned" || !match.winner ? "Game ended. No points" : iWon ? "You won!" : `${partner.displayName} won`}
            </p>
            {match.winner ? <p className="mt-1 text-sm text-cream/80">+1 point to {names[match.winner]}</p> : null}
            {st.xp?.[me.id] ? (
              <p className="mt-1 text-sm font-bold text-sun">
                {st.xp[me.id].got > 0 ? `+${st.xp[me.id].got} XP for your Home (${st.xp[me.id].night}/${st.xp[me.id].cap} tonight)` : "You are full of XP for tonight. Back tomorrow!"}
              </p>
            ) : null}
            <p className="mt-3 text-lg font-bold">
              {me.displayName} {myWins} – {theirWins} {partner.displayName}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {match.status === "finished" ? <KeepMemoryButton matchId={match.id} /> : null}
              <button type="button" disabled={rematchSent} onClick={() => void rematch()} className="rounded-full bg-rose px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-60">
                {rematchSent ? `Waiting for ${partner.displayName}…` : "Play again"}
              </button>
              <Link href="/play" className="rounded-full bg-white/15 px-5 py-2.5 text-sm font-bold hover:bg-white/25">
                Back to the Arcade
              </Link>
            </div>
          </motion.div>
        </div>
      ) : null}
    </div>
  );
}
