"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Lightbulb, Send, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { EmHistory, EmState, EmView } from "@/features/arcade/classics";

/**
 * Emoji Riddles. A stage for the puzzle, a ring that counts the seconds down, and a reveal after every round.
 * Answers never reach the browser: you only see your own hints and guesses.
 */

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const split = (s: string): string[] => (segmenter ? Array.from(segmenter.segment(s), (x) => x.segment).filter((x) => x.trim()) : Array.from(s).filter((x) => x.trim()));

function useNow(active: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now() / 1000), 0);
    if (!active) return () => clearTimeout(first);
    const t = setInterval(() => setNow(Date.now() / 1000), 150);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [active]);
  return now;
}

function Ring({ fraction, seconds, urgent }: { fraction: number; seconds: number; urgent: boolean }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-16 place-items-center" role="timer" aria-label={`${seconds} seconds left`}>
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="6" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={urgent ? "#ff7a7a" : "#f5c46b"} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, fraction)))} style={{ transition: "stroke-dashoffset 0.15s linear, stroke 0.3s" }} />
      </svg>
      <span className={`font-display text-xl font-bold tabular-nums ${urgent ? "text-[#ff9a9a]" : "text-cream"}`}>{seconds}</span>
    </div>
  );
}

function Score({ name, score, active, gain }: { name: string; score: number; active: boolean; gain: number | null }) {
  return (
    <div className={`relative flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3.5 py-2.5 ring-1 backdrop-blur ${active ? "bg-white/15 ring-[#f5c46b]/60" : "bg-white/8 ring-white/10"}`}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f0a3b5] to-[#b84568] font-display text-base font-bold text-white">{name.slice(0, 1).toUpperCase()}</span>
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-cream/70">{name}</p>
        <p className="font-display text-2xl font-bold leading-none tabular-nums">{score}</p>
      </div>
      <AnimatePresence>
        {gain ? (
          <motion.span key={`${score}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: -2 }} exit={{ opacity: 0 }} className="absolute right-3 top-2 text-sm font-extrabold text-[#f5c46b]">+{gain}</motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Slots({ words, reveal }: { words: number[]; reveal?: string[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-2" aria-hidden="true">
      {words.map((n, wi) => (
        <div key={wi} className="flex gap-1">
          {Array.from({ length: n }, (_, k) => (
            <span key={k} className="grid h-7 w-5 place-items-center border-b-2 border-white/40 font-display text-sm font-bold text-[#f5c46b]">{reveal?.[wi]?.[k] ?? ""}</span>
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmojiBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<EmState>) {
  const s = match.state;
  const cur = s.cur;
  const done = match.status !== "active" || s.phase === "done";
  const mine = cur.players[me.id];
  const theirs = cur.players[partner.id];
  const rawNow = useNow(!done);
  const now = rawNow || s.cur.begins + 0.01;
  const [view, setView] = useState<EmView | null>(null);
  const [draft, setDraft] = useState({ r: s.cur.i, v: "" });
  const text = draft.r === s.cur.i ? draft.v : "";
  const setText = (v: string) => setDraft({ r: s.cur.i, v });
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const nameOf = (id: string | null) => (id === me.id ? "You" : partner.displayName);

  useEffect(() => {
    let on = true;
    void supabase.rpc("em_view", { p_match: match.id }).then(({ data }) => {
      if (on) setView((data as EmView | null) ?? null);
    });
    return () => { on = false; };
  }, [supabase, match.id, match.seq]);

  // when the clock runs out, ask the server to apply it
  useEffect(() => {
    if (done) return;
    const at = (cur.begins + cur.limit) * 1000 - Date.now() + 700;
    const t = setTimeout(() => void supabase.rpc("em_check", { p_match: match.id }).then(() => undefined), Math.max(300, at));
    return () => clearTimeout(t);
  }, [supabase, match.id, cur.begins, cur.limit, done]);

  // a wrong guess shakes the box
  const lastTries = useRef(0);
  useEffect(() => {
    const t = mine?.tries ?? 0;
    if (t > lastTries.current && mine?.st !== "solved") setShake((n) => n + 1);
    lastTries.current = t;
  }, [mine?.tries, mine?.st, cur.i]);

  const countdown = cur.begins - now;
  const started = countdown <= 0;
  const left = Math.max(0, cur.begins + cur.limit - now);
  const guessing = mine?.st === "guess" && started && !done;
  const tiles = useMemo(() => split(cur.emojis), [cur.emojis]);
  const last = s.last;
  const showReveal = last && !started && s.hist.length > 0;
  const iAuthor = cur.author === me.id;

  function submit(e: FormEvent) {
    e.preventDefault();
    const g = text.trim();
    if (!g || !guessing || busy) return;
    void act("em_guess", { p_text: g });
    setText("");
    inputRef.current?.focus();
  }

  const hintCost = 10;
  const gain = (id: string): number | null => (last && !started ? last.pts[id] || null : null);

  if (done) return <Finale s={s} me={me} partnerName={partner.displayName} partnerId={partner.id} nameOf={nameOf} reduceMotion={reduceMotion} />;

  return (
    <div className="flex w-full max-w-xl flex-col gap-4 pb-4" data-noshot>
      <div className="flex gap-2.5">
        <Score name={me.displayName} score={s.score[me.id] ?? 0} active={mine?.st === "guess"} gain={gain(me.id)} />
        <Score name={partner.displayName} score={s.score[partner.id] ?? 0} active={theirs?.st === "guess"} gain={gain(partner.id)} />
      </div>

      <div className="flex items-center justify-center gap-1.5" aria-label={`Puzzle ${cur.i + 1} of ${s.n}`}>
        {Array.from({ length: s.n }, (_, i) => (
          <span key={i} className={`h-1.5 rounded-full transition-all ${i < cur.i ? "w-4 bg-[#f5c46b]" : i === cur.i ? "w-7 bg-white" : "w-4 bg-white/20"}`} />
        ))}
      </div>

      <motion.section
        key={cur.i}
        initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="relative overflow-hidden rounded-[28px] bg-gradient-to-b from-white/16 to-white/6 p-5 text-center shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)] ring-1 ring-white/15 backdrop-blur-md"
        aria-label="The puzzle"
      >
        <div className="pointer-events-none absolute -top-20 left-1/2 h-40 w-72 -translate-x-1/2 rounded-full bg-[#f0a3b5]/25 blur-3xl" aria-hidden="true" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="text-left">
            <span className="inline-block rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cream/85">
              {cur.kind === "own" ? `${nameOf(cur.author)} wrote this` : cur.category}
            </span>
            <p className="mt-1.5 text-xs text-cream/60">
              {s.mode === "race" && cur.kind === "built" ? "Race: you both guess" : cur.guessers.length === 1 ? (cur.guessers[0] === me.id ? "Your turn to guess" : `${partner.displayName} is guessing`) : ""}
            </p>
          </div>
          {started ? <Ring fraction={left / cur.limit} seconds={Math.ceil(left)} urgent={left <= 10} /> : null}
        </div>

        <div className="relative my-5 flex min-h-20 flex-wrap items-center justify-center gap-2.5 sm:gap-3" role="img" aria-label={`Emoji puzzle with ${tiles.length} symbols`}>
          {tiles.map((t, i) => (
            <motion.span
              key={`${cur.i}-${i}`}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.4, rotate: -12 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ delay: reduceMotion ? 0 : 0.08 * i, type: "spring", stiffness: 320, damping: 16 }}
              className="grid size-[3.6rem] place-items-center rounded-2xl bg-white/12 text-[2.1rem] leading-none shadow-inner ring-1 ring-white/10 sm:size-16 sm:text-4xl"
            >
              {t}
            </motion.span>
          ))}
        </div>

        <Slots words={cur.words} />
        {view?.hints?.length ? (
          <ul className="relative mt-4 flex flex-col items-center gap-1.5">
            {view.hints.map((h, i) => (
              <motion.li key={i} initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-1.5 rounded-full bg-[#f5c46b]/18 px-3 py-1 font-mono text-xs text-[#ffe2a6] ring-1 ring-[#f5c46b]/30">
                <Lightbulb className="size-3.5 shrink-0" aria-hidden="true" /> {h}
              </motion.li>
            ))}
          </ul>
        ) : null}

        {!started ? (
          <div className="relative mt-5 rounded-2xl bg-black/25 py-3">
            <p className="text-xs uppercase tracking-widest text-cream/60">{s.hist.length ? "Next puzzle in" : "Get ready"}</p>
            <AnimatePresence mode="wait">
              <motion.p key={Math.ceil(countdown)} initial={reduceMotion ? false : { scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="font-display text-4xl font-bold text-[#f5c46b]">
                {Math.max(1, Math.ceil(countdown))}
              </motion.p>
            </AnimatePresence>
          </div>
        ) : null}
      </motion.section>

      {started && mine?.st === "guess" ? (
        <form onSubmit={submit} className="flex flex-col gap-2.5">
          <motion.div key={shake} animate={shake && !reduceMotion ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.35 }} className="flex gap-2">
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={60}
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="What is it?"
              aria-label="Your guess"
              className="min-w-0 flex-1 rounded-2xl bg-white/12 px-4 py-3.5 text-lg font-semibold text-cream placeholder:text-cream/40 ring-1 ring-white/20 backdrop-blur focus:bg-white/18 focus:outline-none focus:ring-2 focus:ring-[#f5c46b]"
            />
            <button type="submit" disabled={busy || !text.trim()} className="grid w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#f0a3b5] to-[#b84568] text-white shadow-lg transition active:scale-95 disabled:opacity-40" aria-label="Send guess">
              <Send className="size-5" />
            </button>
          </motion.div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5" aria-label={`${3 - mine.tries} tries left`}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={`grid size-6 place-items-center rounded-full text-xs transition ${i < mine.tries ? "bg-white/10 text-white/30" : "bg-[#f0a3b5]/25 text-[#f0a3b5]"}`}>{i < mine.tries ? <X className="size-3.5" /> : "♥"}</span>
              ))}
              {view?.mine?.length ? <span className="ml-1 truncate text-xs text-cream/50">not: {view.mine.join(", ")}</span> : null}
            </div>
            <button type="button" disabled={busy || mine.hints >= 2} onClick={() => void act("em_hint", {})} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-xs font-bold text-cream ring-1 ring-white/15 hover:bg-white/18 disabled:opacity-40">
              <Lightbulb className="size-4 text-[#f5c46b]" aria-hidden="true" /> Hint <span className="text-cream/60">-{hintCost}</span>
            </button>
          </div>
        </form>
      ) : null}

      {started && mine && mine.st !== "guess" ? <StatusLine mine={mine.st} pts={mine.pts} theirsSt={theirs?.st} theirTries={theirs?.tries ?? 0} partner={partner.displayName} iAuthor={iAuthor} view={view} answer={view?.answer ?? null} /> : null}

      <AnimatePresence>{showReveal && last ? <Reveal key={last.emojis + s.hist.length} h={last} me={me.id} partner={partner.id} names={nameOf} reduceMotion={reduceMotion} /> : null}</AnimatePresence>
    </div>
  );
}

function StatusLine({ mine, pts, theirsSt, theirTries, partner, iAuthor, view, answer }: { mine: string; pts: number; theirsSt?: string; theirTries: number; partner: string; iAuthor: boolean; view: EmView | null; answer: string | null }) {
  return (
    <div className="rounded-2xl bg-white/10 px-4 py-3 text-center text-sm ring-1 ring-white/12" aria-live="polite">
      {mine === "solved" ? <p className="font-bold text-[#a6f0b8]"><Check className="mr-1 inline size-4" />Got it! +{pts}. {theirsSt === "guess" ? `Waiting for ${partner}…` : ""}</p> : null}
      {mine === "failed" ? <p className="font-bold text-[#ff9a9a]"><X className="mr-1 inline size-4" />Out of tries. {theirsSt === "guess" ? `Waiting for ${partner}…` : ""}</p> : null}
      {mine === "watch" ? (
        <div className="space-y-1.5">
          <p className="text-cream/85">{partner} is guessing… {theirTries ? `${theirTries} wrong so far.` : ""}</p>
          {iAuthor && answer ? <p className="text-xs text-cream/60">Your answer: <b className="text-[#f5c46b]">{answer}</b></p> : null}
          {view?.theirs?.length ? <p className="text-xs text-cream/60">Their guesses: {view.theirs.join(" · ")}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function Reveal({ h, me, partner, names, reduceMotion }: { h: EmHistory; me: string; partner: string; names: (id: string | null) => string; reduceMotion: boolean }) {
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-3xl bg-gradient-to-br from-[#f5c46b]/20 to-[#f0a3b5]/14 p-4 text-center ring-1 ring-[#f5c46b]/35" aria-live="polite">
      <p className="text-xs font-bold uppercase tracking-widest text-[#f5c46b]">It was</p>
      <p className="mt-0.5 font-display text-2xl font-bold capitalize text-cream">{h.answer}</p>
      <div className="mt-2 flex justify-center gap-5 text-sm">
        {[me, partner].map((id) => (
          <span key={id} className={`inline-flex items-center gap-1 ${h.got[id] ? "text-[#a6f0b8]" : "text-cream/45"}`}>
            {h.got[id] ? <Check className="size-4" /> : <X className="size-4" />} {names(id)} {h.pts[id] ? `+${h.pts[id]}` : ""}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

function Finale({ s, me, partnerId, partnerName, nameOf, reduceMotion }: { s: EmState; me: { id: string; displayName: string }; partnerId: string; partnerName: string; nameOf: (id: string | null) => string; reduceMotion: boolean }) {
  const mine = s.score[me.id] ?? 0;
  const theirs = s.score[partnerId] ?? 0;
  const headline = mine === theirs ? "A perfect tie." : mine > theirs ? "You read every riddle." : `${partnerName} read you like a book.`;
  return (
    <div className="flex w-full max-w-xl flex-col gap-4 pb-6" data-noshot>
      <motion.div initial={reduceMotion ? false : { scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-[28px] bg-gradient-to-b from-white/16 to-white/6 p-6 text-center ring-1 ring-white/15 backdrop-blur-md">
        <p className="text-5xl" aria-hidden="true">{mine === theirs ? "🤝" : mine > theirs ? "🏆" : "🎉"}</p>
        <h2 className="mt-2 font-display text-2xl font-bold">{headline}</h2>
        <div className="mt-4 flex items-center justify-center gap-8">
          <div><p className="text-xs text-cream/65">{me.displayName}</p><p className="font-display text-4xl font-bold tabular-nums text-[#f5c46b]">{mine}</p></div>
          <span className="text-cream/40">vs</span>
          <div><p className="text-xs text-cream/65">{partnerName}</p><p className="font-display text-4xl font-bold tabular-nums text-[#f5c46b]">{theirs}</p></div>
        </div>
      </motion.div>
      <ul className="grid gap-2" aria-label="All the puzzles">
        {s.hist.map((h, i) => (
          <li key={i} className="flex items-center gap-3 rounded-2xl bg-white/8 px-3.5 py-2.5 ring-1 ring-white/10">
            <span className="shrink-0 text-2xl tracking-tight">{h.emojis}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold capitalize">{h.answer}</p>
              {h.kind === "own" ? <p className="text-[11px] text-cream/55">written by {nameOf(h.author)}</p> : null}
            </div>
            <div className="flex shrink-0 gap-2 text-xs font-bold">
              <span className={h.got[me.id] ? "text-[#a6f0b8]" : "text-cream/35"}>{h.pts[me.id] || "–"}</span>
              <span className={h.got[partnerId] ? "text-[#a6f0b8]" : "text-cream/35"}>{h.pts[partnerId] || "–"}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
