"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Cloud, CloudFog, CloudLightning, CloudRain, Lock, Rainbow, Snowflake, Star, Sun, ThermometerSnowflake, ThermometerSun, Umbrella, Wind, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { ClueKind, FsClueFull, FsClueView, FsDay, FsState, Weather } from "@/features/arcade/classics";
import { buzz, sfx } from "@/features/arcade/sfx";

export const WEATHERS: { key: Weather; label: string; Icon: LucideIcon; tint: string }[] = [
  { key: "clear", label: "Clear", Icon: Sun, tint: "#f2c94c" },
  { key: "cloudy", label: "Cloudy", Icon: Cloud, tint: "#b8c4d6" },
  { key: "rain", label: "Rain", Icon: CloudRain, tint: "#56ccf2" },
  { key: "storm", label: "Storm", Icon: CloudLightning, tint: "#bb86fc" },
  { key: "snow", label: "Snow", Icon: Snowflake, tint: "#e6f4ff" },
  { key: "fog", label: "Fog", Icon: CloudFog, tint: "#9aa7b5" },
  { key: "breeze", label: "Windy", Icon: Wind, tint: "#6fcf97" },
  { key: "heat", label: "Heat", Icon: ThermometerSun, tint: "#ff7043" },
  { key: "frost", label: "Frost", Icon: ThermometerSnowflake, tint: "#80deea" },
  { key: "rainbow", label: "Rainbow", Icon: Rainbow, tint: "#ff80ab" },
];
const weatherOf = (k: Weather | undefined) => WEATHERS.find((w) => w.key === k) ?? WEATHERS[0];

const KIND: Record<ClueKind, { label: string; bg: string; ink: string }> = {
  scene: { label: "Scene", bg: "#fff7e8", ink: "#2b2233" },
  sense: { label: "You sense…", bg: "#e8f4ff", ink: "#1d2a3a" },
  critter: { label: "Animal watch", bg: "#eaf7e8", ink: "#1f2d1f" },
  emoji: { label: "Emoji code", bg: "#fff0f6", ink: "#3a1d2b" },
  riddle: { label: "Riddle", bg: "#f3e8d0", ink: "#3a2a14" },
  cipher: { label: "Scrambled word", bg: "#1f2a44", ink: "#f6f0ff" },
  math: { label: "Thermometer sum", bg: "#14221a", ink: "#9cffb0" },
};

// A little deterministic scatter, so the effects look the same on both screens and need no randomness while rendering.
const rnd = (i: number, salt = 1) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function ClueCard({ kind, text, gold, who }: { kind: ClueKind; text: string; gold?: boolean; who: string }) {
  const k = KIND[kind];
  const split = kind === "cipher" ? text.lastIndexOf(": ") : -1;
  return (
    <motion.div initial={{ rotate: -2, y: 12, opacity: 0 }} animate={{ rotate: gold ? 1 : -0.6, y: 0, opacity: 1 }} className={`w-full rounded-2xl p-4 shadow-xl ${gold ? "ring-4 ring-[#f2c94c]" : ""}`} style={{ background: k.bg, color: k.ink }}>
      <p className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider opacity-70">
        <span>{gold ? "Radar blip · " : ""}{k.label}</span>
        <span>{who}</span>
      </p>
      {kind === "cipher" && split > 0 ? (
        <>
          <p className="mt-2 text-sm font-semibold">{text.slice(0, split + 1)}</p>
          <p className="mt-2 flex flex-wrap justify-center gap-1.5" aria-label={text.slice(split + 2)}>
            {[...text.slice(split + 2)].map((c, i) => (
              <span key={i} className="grid size-9 place-items-center rounded-md bg-white/15 text-xl font-extrabold">{c}</span>
            ))}
          </p>
        </>
      ) : (
        <p className={`mt-2 font-bold leading-snug ${kind === "emoji" ? "text-center text-4xl tracking-widest" : kind === "math" ? "font-mono text-lg" : kind === "riddle" ? "text-lg italic" : "text-lg"}`}>{text}</p>
      )}
    </motion.div>
  );
}

function Fx({ w, reduce }: { w: Weather; reduce: boolean }) {
  if (reduce) return null;
  const n = w === "fog" ? 5 : 16;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const left = `${rnd(i, 2) * 100}%`;
        const delay = rnd(i, 3) * 2;
        const dur = 1.4 + rnd(i, 4) * 1.4;
        if (w === "rain" || w === "storm")
          return <motion.span key={i} className="absolute top-0 h-4 w-0.5 rounded bg-[#56ccf2]/70" style={{ left }} animate={{ y: [-20, 260], opacity: [0, 1, 0] }} transition={{ duration: dur * 0.5, repeat: Infinity, delay }} />;
        if (w === "snow" || w === "frost")
          return <motion.span key={i} className="absolute top-0 size-2 rounded-full bg-white/80" style={{ left }} animate={{ y: [-10, 260], x: [0, 14, -14, 0] }} transition={{ duration: dur * 2, repeat: Infinity, delay }} />;
        if (w === "breeze")
          return <motion.span key={i} className="absolute h-0.5 w-10 rounded bg-white/50" style={{ top: `${rnd(i, 5) * 100}%` }} animate={{ x: [-60, 420], opacity: [0, 1, 0] }} transition={{ duration: dur * 0.7, repeat: Infinity, delay }} />;
        if (w === "fog")
          return <motion.span key={i} className="absolute h-16 w-40 rounded-full bg-white/20 blur-xl" style={{ top: `${rnd(i, 6) * 90}%` }} animate={{ x: [-80, 360] }} transition={{ duration: 7 + i, repeat: Infinity, delay: -i * 2, ease: "linear" }} />;
        if (w === "heat")
          return <motion.span key={i} className="absolute bottom-0 h-20 w-3 rounded-full bg-[#ff7043]/30 blur-sm" style={{ left }} animate={{ y: [0, -40], opacity: [0.6, 0] }} transition={{ duration: dur, repeat: Infinity, delay }} />;
        if (w === "rainbow")
          return <motion.span key={i} className="absolute left-1/2 top-12 rounded-full border-[6px]" style={{ width: 80 + i * 14, height: 80 + i * 14, marginLeft: -(40 + i * 7), borderColor: `hsl(${i * 40} 90% 65% / 0.55)`, clipPath: "inset(0 0 50% 0)" }} animate={{ opacity: [0.3, 0.8, 0.3] }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.1 }} />;
        if (w === "clear")
          return <motion.span key={i} className="absolute left-1/2 top-1/2 h-24 w-1 origin-bottom rounded bg-[#f2c94c]/40" style={{ rotate: i * (360 / n) }} animate={{ opacity: [0.2, 0.8, 0.2] }} transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.08 }} />;
        return <motion.span key={i} className="absolute size-3 rounded-full bg-white/30" style={{ left, top: `${rnd(i, 7) * 100}%` }} animate={{ x: [0, 30, 0] }} transition={{ duration: dur * 2, repeat: Infinity, delay }} />;
      })}
      {w === "storm" ? <motion.span className="absolute inset-0 bg-white" animate={{ opacity: [0, 0, 0.7, 0, 0.4, 0] }} transition={{ duration: 2.4, repeat: Infinity }} /> : null}
    </div>
  );
}

const CHEERS = ["YESSS!", "WE GOT IT!", "NAILED IT!", "PERFECT READ!", "THAT'S THE ONE!", "WE'RE SO GOOD!"];

function Confetti({ w }: { w: Weather }) {
  const tint = weatherOf(w).tint;
  const colors = [tint, "#f2c94c", "#f0a3b5", "#6fcf97", "#fff7e8"];
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
      {Array.from({ length: 34 }, (_, i) => {
        const ang = rnd(i, 8) * Math.PI * 2;
        const dist = 90 + rnd(i, 9) * 150;
        return (
          <motion.span
            key={i}
            className="absolute size-2.5 rounded-sm"
            style={{ background: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
            animate={{ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist + 60, opacity: 0, rotate: rnd(i, 10) * 720, scale: 1 }}
            transition={{ duration: 1.3 + rnd(i, 11) * 0.8, ease: "easeOut" }}
          />
        );
      })}
    </div>
  );
}

function Fits({ clue, truth }: { clue: FsClueFull; truth: Weather }) {
  return (
    <p className="mt-2 flex flex-wrap gap-1">
      {clue.fits.map((f) => {
        const w = weatherOf(f);
        const hit = f === truth;
        return (
          <span key={f} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${hit ? "bg-[#6fcf97] text-[#14221f]" : "bg-black/10 opacity-70"}`}>
            <w.Icon size={11} aria-hidden="true" /> {w.label}
          </span>
        );
      })}
    </p>
  );
}

function Recap({ day, me, partner, playerA }: { day: FsDay; me: { id: string }; partner: { displayName: string }; playerA: string }) {
  return (
    <div className="w-full space-y-2">
      <p className="text-center text-xs font-bold uppercase tracking-wide text-cream/60">How your clues fit together</p>
      {day.clues.map((c, i) => {
        const k = KIND[c.kind];
        const mine = (i === 0) === (playerA === me.id);
        return (
          <div key={i} className="rounded-xl p-3 text-sm" style={{ background: k.bg, color: k.ink }}>
            <p className="flex justify-between text-[10px] font-extrabold uppercase tracking-wider opacity-70"><span>{k.label}</span><span>{mine ? "Your clue" : `${partner.displayName}'s clue`}</span></p>
            <p className="mt-1 font-semibold">{c.text}</p>
            {c.answer ? <p className="mt-1 text-xs font-bold opacity-80">Answer: {c.answer}</p> : null}
            <Fits clue={c} truth={day.weather} />
          </div>
        );
      })}
      <p className="text-center text-xs text-cream/70">Only one weather fits both.</p>
    </div>
  );
}

const rating = (stars: number, max: number) => (stars >= max * 0.9 ? "Weather legends" : stars >= max * 0.65 ? "Sky detectives" : stars >= max * 0.35 ? "Cloud gazers" : "Stormed in (but together)");

export function ForecastBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<FsState>) {
  const s = match.state;
  const over = match.status !== "active";
  const [view, setView] = useState<{ key: string; v: FsClueView } | null>(null);
  const caseKey = `${match.id}-${s.round}`;
  const iPicked = Boolean(s.picked[me.id]);
  const theirPick = Boolean(s.picked[partner.id]);
  const myLean = s.leans[me.id];
  const theirLean = s.leans[partner.id];
  const day = s.days[s.days.length - 1];
  const showing = (s.phase === "reveal" || over) && day;

  useEffect(() => {
    if (over || s.phase !== "pick") return;
    let alive = true;
    void supabase.rpc("fs_clue", { p_match: match.id }).then(({ data }) => {
      if (alive && data) setView({ key: `${caseKey}-${s.attempt}`, v: data as FsClueView });
    });
    return () => {
      alive = false;
    };
  }, [supabase, match.id, caseKey, s.attempt, s.phase, over]);

  // Sounds and buzzes for what just happened, on both screens.
  const seenSeq = useRef(match.seq);
  useEffect(() => {
    if (seenSeq.current === match.seq) return;
    seenSeq.current = match.seq;
    const l = s.last;
    if (l.kind === "locked" && l.by !== me.id) sfx.tick();
    else if (l.kind === "clash") { sfx.clash(); buzz([60, 40, 60]); }
    else if (l.kind === "miss" || l.kind === "failed") { sfx.miss(); buzz(200); }
    else if (l.kind === "solved") {
      sfx.fanfare();
      buzz([80, 50, 80, 50, 160]);
      if (l.rainbow) setTimeout(() => sfx.sparkle(), 700);
    }
  }, [match.seq, s.last, me.id]);

  const fresh = view && view.key === `${caseKey}-${s.attempt}` ? view.v : null;
  const cheer = CHEERS[(s.round * 7 + (s.last.streak ?? 0)) % CHEERS.length];

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      {/* The team's shared run: cases, umbrellas, rainbow streak */}
      <div className="flex w-full items-center justify-between gap-2" aria-label={`Case ${s.round} of ${s.rounds}, ${s.umbrellas} umbrellas, ${s.stars} stars`}>
        <div className="flex gap-1">
          {Array.from({ length: s.rounds }, (_, i) => {
            const d = s.days[i];
            return (
              <span key={i} className={`grid size-7 place-items-center rounded-md text-[11px] font-extrabold ${d ? (d.stars === 3 ? "bg-[#f2c94c] text-[#2b2233]" : d.stars ? "bg-[#6fcf97] text-[#14221f]" : "bg-[#c2415a] text-white") : i + 1 === s.round ? "bg-white/25 ring-2 ring-white/60" : "bg-white/10"}`}>
                {d ? d.stars : i + 1}
              </span>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <span className="flex gap-0.5" aria-label={`${s.umbrellas} umbrellas left`}>
            {[0, 1, 2].map((i) => (
              <motion.span key={i} animate={{ scale: i < s.umbrellas ? 1 : 0.8, opacity: i < s.umbrellas ? 1 : 0.25 }}>
                <Umbrella size={20} className={i < s.umbrellas ? "text-[#56ccf2]" : "text-white"} aria-hidden="true" />
              </motion.span>
            ))}
          </span>
          <span className="flex gap-0.5" aria-label={`Rainbow streak ${s.streak % 3} of 3`}>
            {["#ff6b6b", "#f2c94c", "#6fcf97"].map((c, i) => (
              <span key={c} className="h-4 w-2.5 rounded-sm" style={{ background: s.streak % 3 > i ? c : "rgba(255,255,255,0.15)" }} />
            ))}
          </span>
        </div>
      </div>

      {showing ? (
        <div className="relative w-full">
          {(() => {
            const w = weatherOf(day.weather);
            const won = day.stars > 0;
            return (
              <motion.div initial={reduceMotion ? false : { scale: 0.85, opacity: 0 }} animate={won || reduceMotion ? { scale: 1, opacity: 1 } : { scale: 1, opacity: 1, x: [0, -8, 8, -6, 6, 0] }} transition={{ type: "spring", stiffness: 220, damping: 16, x: { type: "tween", duration: 0.5 } }} className="relative overflow-hidden rounded-2xl bg-[#2b2142] p-5 text-center ring-1 ring-white/10" style={won ? { boxShadow: `0 0 40px ${w.tint}55` } : undefined}>
                <Fx w={day.weather} reduce={reduceMotion} />
                {won && !reduceMotion ? <Confetti key={`${caseKey}-c`} w={day.weather} /> : null}
                <div className="relative">
                  {won ? (
                    <motion.p initial={reduceMotion ? false : { scale: 0.3, rotate: -8 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: "spring", stiffness: 300, damping: 9 }} className="text-3xl font-black tracking-tight text-[#f2c94c]" style={{ textShadow: "0 3px 0 #8a5a14" }}>
                      {day.attempt === 1 ? cheer : "PHEW! WE GOT IT!"}
                    </motion.p>
                  ) : (
                    <p className="text-2xl font-black text-[#f0a3b5]">Not this time…</p>
                  )}
                  <motion.div animate={reduceMotion ? undefined : { scale: [1, 1.12, 1] }} transition={{ duration: 1.4, repeat: Infinity }}>
                    <w.Icon size={64} style={{ color: w.tint }} className="mx-auto mt-2" aria-hidden="true" />
                  </motion.div>
                  <p className="text-sm text-cream/70">It was</p>
                  <p className="text-3xl font-extrabold">{w.label}</p>
                  <p className="mt-2 flex justify-center gap-1" aria-label={`${day.stars} stars`}>
                    {[1, 2, 3].map((i) => (
                      <motion.span key={i} initial={reduceMotion ? false : { scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.25 + i * 0.18, type: "spring", stiffness: 300 }}>
                        <Star size={26} className={i <= day.stars ? "fill-[#f2c94c] text-[#f2c94c]" : "text-white/25"} aria-hidden="true" />
                      </motion.span>
                    ))}
                  </p>
                  {s.last.kind === "solved" && s.last.streak && s.last.streak >= 2 && day.attempt === 1 ? <p className="mt-1 text-sm font-bold text-[#6fcf97]">{s.last.streak} first tries in a row!</p> : null}
                  {s.last.kind === "solved" && s.last.rainbow ? (
                    <motion.p initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.9 }} className="mt-1 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#ff6b6b] via-[#f2c94c] to-[#6fcf97] px-3 py-1 text-sm font-extrabold text-[#2b2233]">
                      <Rainbow size={16} aria-hidden="true" /> RAINBOW! +1 umbrella
                    </motion.p>
                  ) : null}
                  {!won ? <p className="mt-2 text-sm text-cream/75">{s.out ? "The umbrellas are gone." : "That one cost the stars, not another umbrella."}</p> : null}
                  <div className="mt-3 flex justify-center gap-5 text-sm">
                    {[me, partner].map((p) => {
                      const pick = day.picks[p.id];
                      const ok = pick === day.weather;
                      return (
                        <div key={p.id}>
                          <p className="text-cream/70">{p.id === me.id ? "You" : p.displayName}</p>
                          <p className={`font-bold ${ok ? "text-[#6fcf97]" : "text-[#f0a3b5]"}`}>{weatherOf(pick).label} {ok ? "✓" : "✗"}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            );
          })()}
          <div className="mt-3">
            <Recap day={day} me={me} partner={partner} playerA={match.player_a} />
            {day.bonus ? (
              <div className="mt-2 rounded-xl bg-[#f2c94c] p-3 text-sm text-[#2b2233]">
                <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-70">Radar blip</p>
                <p className="font-semibold">{day.bonus.text}</p>
                {day.bonus.answer ? <p className="text-xs font-bold opacity-80">Answer: {day.bonus.answer}</p> : null}
              </div>
            ) : null}
          </div>
          {over ? (
            <div className="mt-3 rounded-2xl bg-white/10 p-3 text-center">
              <p className="text-lg font-extrabold">{match.state.ok ? rating(s.stars, s.rounds * 3) : "We'll get the next storm"}</p>
              <p className="text-sm text-cream/75">{s.stars} of {s.rounds * 3} stars · {s.umbrellas} {s.umbrellas === 1 ? "umbrella" : "umbrellas"} left</p>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => void act("fs_next", {})} className="mx-auto mt-4 block rounded-full bg-rose px-7 py-3 text-base font-extrabold text-white shadow-lg hover:bg-rose-deep disabled:opacity-60">
              {s.out || s.round >= s.rounds ? "See how we did" : "Next case"}
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-center text-sm text-cream/80" aria-live="polite">
            <strong>Case {s.round}</strong>{s.attempt === 2 ? " · second try" : ""}. Only <em>you</em> can see this card. Tell {partner.displayName} what it says; they hold the other half.
          </p>
          <AnimatePresence mode="wait">
            {fresh ? (
              <motion.div key={`${caseKey}-${s.attempt}`} exit={{ opacity: 0, y: -10 }} className="flex w-full flex-col gap-2">
                <ClueCard kind={fresh.mine.kind} text={fresh.mine.text} who="Your clue" />
                {fresh.bonus ? <ClueCard kind={fresh.bonus.kind} text={fresh.bonus.text} gold who="For both of you" /> : null}
              </motion.div>
            ) : (
              <div className="h-24 w-full animate-pulse rounded-2xl bg-white/10" aria-label="Loading your clue" />
            )}
          </AnimatePresence>

          {s.last.kind === "clash" && s.last.picks ? (
            <p className="w-full rounded-xl bg-[#f2c94c]/20 p-2 text-center text-sm font-semibold text-[#f2c94c]" role="status">
              Different forecasts! You said {weatherOf(s.last.picks[me.id]).label}, {partner.displayName} said {weatherOf(s.last.picks[partner.id]).label}. Talk it out.
            </p>
          ) : null}
          {s.last.kind === "miss" ? (
            <p className="w-full rounded-xl bg-[#c2415a]/25 p-2 text-center text-sm font-semibold text-[#f0a3b5]" role="status">
              You agreed, but that wasn&apos;t it. An umbrella blew away, and a radar blip appeared. Try again.
            </p>
          ) : null}

          <div className="grid w-full grid-cols-5 gap-1.5" role="group" aria-label="Pick tomorrow's weather">
            {WEATHERS.map(({ key, label, Icon, tint }) => {
              const mine = myLean === key;
              const theirs = theirLean === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={iPicked || busy}
                  onClick={() => { sfx.tick(); void act("fs_lean", { p_weather: mine ? null : key }); }}
                  aria-pressed={mine}
                  className={`relative grid place-items-center gap-0.5 rounded-xl py-2 text-[11px] font-bold ring-2 transition ${mine ? "bg-[#4a3870] ring-white" : "bg-[#3a2c55] ring-transparent hover:bg-[#4a3870]"} disabled:cursor-default disabled:opacity-60`}
                >
                  <Icon size={24} style={{ color: tint }} aria-hidden="true" />
                  {label}
                  {theirs ? <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-[#f2c36b] text-[10px] font-extrabold text-[#2b2233]" title={`${partner.displayName} is leaning this way`}>{partner.displayName.slice(0, 1)}</span> : null}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={!myLean || iPicked || busy}
            onClick={() => { sfx.lock(); void act("fs_pick", { p_weather: myLean }); }}
            className="flex items-center gap-2 rounded-full bg-rose px-7 py-3 text-base font-extrabold text-white shadow-lg hover:bg-rose-deep disabled:opacity-50"
          >
            {iPicked ? <Check size={18} aria-hidden="true" /> : <Lock size={18} aria-hidden="true" />}
            {iPicked ? "Locked in" : myLean ? `Lock in ${weatherOf(myLean).label}` : "Choose a forecast"}
          </button>
          <p className="text-sm text-cream/70" aria-live="polite">
            {iPicked ? (theirPick ? "Revealing…" : `Waiting for ${partner.displayName} to lock in…`) : theirPick ? `${partner.displayName} has locked in.` : "Tap to lean, tap again to undo. Your partner sees where you lean. Lock in when you agree."}
          </p>
        </>
      )}
    </div>
  );
}
