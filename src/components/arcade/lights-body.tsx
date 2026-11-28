"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { useServerClock } from "@/components/arcade/use-server-clock";
import type { LfState } from "@/features/arcade/classics";

const SKIN_ME = "#d9a37a";
const SKIN_THEM = "#f5d0b0";

/** A pixel hand and sleeve resting on the table, reaching left. Mirrored for the other side. */
function Hand({ skin, sleeve }: { skin: string; sleeve: string }) {
  return (
    <g shapeRendering="crispEdges">
      <rect x="54" y="26" width="10" height="7" fill={sleeve} />
      <rect x="54" y="26" width="10" height="1" fill="#ffffff" opacity="0.18" />
      <rect x="48" y="26" width="7" height="7" fill={skin} />
      <rect x="46" y="27" width="3" height="2" fill={skin} />
      <rect x="46" y="30" width="3" height="2" fill={skin} />
      <rect x="45" y="28" width="2" height="1" fill={skin} />
      <rect x="47" y="24" width="4" height="3" fill={skin} />
      <rect x="49" y="29" width="5" height="1" fill="#000" opacity="0.12" />
      <rect x="48" y="32" width="7" height="1" fill="#000" opacity="0.18" />
    </g>
  );
}

function Pips({ n, label }: { n: number; label: string }) {
  return (
    <span className="flex items-center gap-1" aria-label={`${label}: ${n} of 3`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 8 8" className="size-5" shapeRendering="crispEdges">
          <rect x="3" y="0" width="2" height="1" fill={i < n ? "#7fe0ff" : "#4a3a66"} />
          <rect x="1" y="1" width="6" height="1" fill={i < n ? "#7fe0ff" : "#4a3a66"} />
          <rect x="0" y="2" width="8" height="2" fill={i < n ? "#7fe0ff" : "#4a3a66"} />
          <rect x="1" y="4" width="6" height="1" fill={i < n ? "#3fa8d8" : "#4a3a66"} />
          <rect x="2" y="5" width="4" height="1" fill={i < n ? "#3fa8d8" : "#4a3a66"} />
          <rect x="3" y="6" width="2" height="1" fill={i < n ? "#3fa8d8" : "#4a3a66"} />
        </svg>
      ))}
    </span>
  );
}

export function LightsBody({ match, me, partner, act, supabase, reduceMotion }: BodyProps<LfState>) {
  const s = match.state;
  const over = match.status !== "active";
  const now = useServerClock(supabase);
  const [liftedRound, setLiftedRound] = useState(0);
  const [pressedRound, setPressedRound] = useState(0);
  const lastLifted = useRef(0);

  // The lid lifts when the server's clock reaches lift_at (our clock corrected to the server's).
  useEffect(() => {
    if (s.phase !== "wait") return;
    const t = setTimeout(() => {
      lastLifted.current = s.round;
      setLiftedRound(s.round);
    }, Math.max(0, s.lift_at - now()));
    return () => clearTimeout(t);
  }, [s.phase, s.round, s.lift_at, now]);

  // After the result is shown (or when nobody grabs), either of us asks for the next round.
  useEffect(() => {
    if (over) return;
    const at = s.phase === "result" ? (s.next_at ?? 0) + 40 : s.lift_at + 8100;
    // keep asking (cheap, and safe to repeat) until the server moves on to the next round
    const t = setInterval(() => {
      if (now() >= at) void supabase.rpc("lf_next", { p_match: match.id }).then(() => undefined);
    }, 500);
    return () => clearInterval(t);
  }, [over, s.phase, s.round, s.next_at, s.lift_at, now, supabase, match.id]);

  const grabber = s.last?.grabber;
  const lifted = s.phase === "wait" ? liftedRound === s.round : s.last?.kind === "grab";
  const myHandOut = s.phase === "result" ? grabber === me.id : pressedRound === s.round;
  const theirHandOut = s.phase === "result" && grabber === partner.id;
  const winner = s.phase === "result" || over ? s.last?.by : undefined;
  const iWonRound = winner === me.id;

  const grab = () => {
    if (over || s.phase !== "wait") return;
    setPressedRound(s.round);
    void act("lf_grab", {});
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        grab();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  let headline: string;
  if (s.phase === "wait") headline = lifted ? "GRAB!" : "Wait for the lid…";
  else if (s.last?.kind === "false") headline = iWonRound ? `${partner.displayName} grabbed too early!` : "Too early! The lid was still down.";
  else headline = iWonRound ? `You got it!${s.last?.ms != null ? ` ${s.last.ms} ms` : ""}` : `${partner.displayName} got it${s.last?.ms != null ? ` in ${s.last.ms} ms` : ""}`;
  if (s.phase === "wait" && s.last?.kind === "void" && !lifted) headline = "Nobody grabbed it. Again…";

  const diamondX = winner ? (winner === me.id ? 10 : -10) : 0;
  const falseStart = s.phase === "result" && s.last?.kind === "false";

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between rounded-xl bg-white/5 px-4 py-2 ring-1 ring-white/10">
        <span className="flex items-center gap-2 text-sm font-bold">
          You <Pips n={s.score[me.id] ?? 0} label="Your diamonds" />
        </span>
        <span className="text-xs text-cream/60">Round {s.round}</span>
        <span className="flex items-center gap-2 text-sm font-bold">
          <Pips n={s.score[partner.id] ?? 0} label={`${partner.displayName}'s diamonds`} /> {partner.displayName}
        </span>
      </div>

      <div className="grid min-h-16 w-full place-items-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={headline}
            initial={reduceMotion ? false : { opacity: 0, scale: lifted && s.phase === "wait" ? 0.6 : 0.95, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className={`text-center font-display font-bold ${lifted && s.phase === "wait" ? "text-5xl text-sun sm:text-6xl" : "text-xl text-cream"}`}
          >
            {headline}
          </motion.p>
        </AnimatePresence>
      </div>

      <button type="button" onPointerDown={(e) => { e.preventDefault(); grab(); }} disabled={over || s.phase !== "wait"} aria-label="Grab the diamond" className="relative w-full touch-none overflow-hidden rounded-2xl ring-2 ring-white/10 disabled:cursor-default">
        <svg viewBox="0 -8 64 52" shapeRendering="crispEdges" className="block w-full">
          <rect y="-8" width="64" height="52" fill="#2b2142" />
          {[-2, 6, 14, 22].map((y) => <rect key={y} x="0" y={y} width="64" height="1" fill="#352a52" />)}
          <rect x="0" y="30" width="64" height="3" fill="#8a5a34" />
          <rect x="0" y="33" width="64" height="11" fill="#6b4428" />
          <rect x="0" y="38" width="64" height="1" fill="#5a3820" />
          <rect x="0" y="42" width="64" height="1" fill="#5a3820" />
          <rect x="27" y="27" width="10" height="3" fill="#b8b8c4" />
          <rect x="29" y="26" width="6" height="1" fill="#d4dae8" />

          <motion.g animate={{ x: diamondX, y: winner ? -2 : 0 }} transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 18 }}>
            <rect x="30" y="17" width="4" height="1" fill="#7fe0ff" />
            <rect x="29" y="18" width="6" height="1" fill="#7fe0ff" />
            <rect x="28" y="19" width="8" height="2" fill="#7fe0ff" />
            <rect x="29" y="21" width="6" height="1" fill="#3fa8d8" />
            <rect x="30" y="22" width="4" height="1" fill="#3fa8d8" />
            <rect x="31" y="23" width="2" height="1" fill="#3fa8d8" />
            <rect x="30" y="18" width="1" height="1" fill="#ffffff" />
            <rect x="31" y="17" width="1" height="1" fill="#ffffff" />
            <rect x="32" y="19" width="1" height="2" fill="#bff2ff" />
          </motion.g>

          <motion.g animate={{ y: lifted ? -13 : 0, x: falseStart ? [0, -1.5, 1.5, -1, 1, 0] : 0 }} transition={reduceMotion ? { duration: 0 } : lifted ? { type: "spring", stiffness: 520, damping: 22 } : { duration: falseStart ? 0.35 : 0.2 }}>
            <rect x="29" y="10" width="6" height="1" fill="#bfe9ff" opacity="0.55" />
            <rect x="27" y="11" width="10" height="1" fill="#bfe9ff" opacity="0.5" />
            <rect x="26" y="12" width="12" height="15" fill="#bfe9ff" opacity="0.2" />
            <rect x="26" y="12" width="1" height="15" fill="#9fd6ee" opacity="0.85" />
            <rect x="37" y="12" width="1" height="15" fill="#9fd6ee" opacity="0.85" />
            <rect x="28" y="13" width="1" height="9" fill="#ffffff" opacity="0.55" />
            <rect x="25" y="27" width="14" height="1" fill="#cfe9f5" />
            <rect x="31" y="8" width="2" height="2" fill="#d4dae8" />
          </motion.g>

          <motion.g animate={{ x: theirHandOut ? 16 : 0, y: theirHandOut ? -2 : 0 }} transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 700, damping: 24 }}>
            <g transform="translate(64 0) scale(-1 1)">
              <Hand skin={SKIN_THEM} sleeve="#6fa8d6" />
            </g>
          </motion.g>
          <motion.g animate={{ x: myHandOut ? -16 : 0, y: myHandOut ? -2 : 0 }} transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 900, damping: 26 }}>
            <Hand skin={SKIN_ME} sleeve="#d8584a" />
          </motion.g>

          {lifted && s.phase === "wait" ? [[26, 8], [38, 9], [33, 6]].map(([x, y], i) => <rect key={i} x={x} y={y} width="1" height="1" fill="#ffffff" />) : null}
        </svg>
      </button>

      <p className="text-xs text-cream/60">Tap the table (or press space) the moment the lid lifts. Too early and the round is theirs.</p>
    </div>
  );
}
