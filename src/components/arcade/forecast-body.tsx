"use client";

import { motion } from "framer-motion";
import { Cloud, CloudRain, Droplets, Snowflake, Sun, Thermometer, Wind, Eye, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { FsClue, FsState, Weather } from "@/features/arcade/classics";

const WEATHERS: { key: Weather; label: string; Icon: LucideIcon; tint: string }[] = [
  { key: "clear", label: "Clear", Icon: Sun, tint: "#f2c94c" },
  { key: "cloudy", label: "Cloudy", Icon: Cloud, tint: "#b8c4d6" },
  { key: "rain", label: "Rain", Icon: CloudRain, tint: "#56ccf2" },
  { key: "snow", label: "Snow", Icon: Snowflake, tint: "#e6f4ff" },
  { key: "breeze", label: "Breeze", Icon: Wind, tint: "#6fcf97" },
];
const weatherOf = (k: Weather) => WEATHERS.find((w) => w.key === k) ?? WEATHERS[0];

const CLUES: { key: keyof FsClue; label: string; Icon: LucideIcon }[] = [
  { key: "sky", label: "Sky", Icon: Eye },
  { key: "wind", label: "Wind", Icon: Wind },
  { key: "air", label: "Air", Icon: Droplets },
  { key: "temp", label: "Feels", Icon: Thermometer },
];

function ClueCards({ clue }: { clue: FsClue | null }) {
  const mine = CLUES.filter((c) => clue && c.key in clue);
  return (
    <div className="grid w-full grid-cols-2 gap-3" aria-label="Your clues">
      {(clue ? mine : CLUES.slice(0, 2)).map(({ key, label, Icon }) => {
        const v = clue?.[key];
        return (
          <div key={key} className="rounded-2xl bg-[#fff7e8] p-3 text-center text-[#2b2233] shadow-lg">
            <Icon size={22} className="mx-auto text-rose-deep" aria-hidden="true" />
            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-[#2b2233]/60">{label}</p>
            <p className="text-2xl font-extrabold capitalize">{v === "?" ? "Foggy…" : (v ?? "…")}</p>
          </div>
        );
      })}
    </div>
  );
}

export function ForecastBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<FsState>) {
  const s = match.state;
  const over = match.status !== "active";
  const [clue, setClue] = useState<FsClue | null>(null);
  const iPicked = Boolean(s.picked[me.id]);
  const theirPick = Boolean(s.picked[partner.id]);
  const day = s.days[s.days.length - 1];

  useEffect(() => {
    if (over || s.phase !== "pick") return;
    let alive = true;
    void supabase.rpc("fs_clue", { p_match: match.id }).then(({ data }) => {
      if (alive && data) setClue(data as FsClue);
    });
    return () => {
      alive = false;
    };
  }, [supabase, match.id, s.round, s.phase, over]);

  const shown = s.phase === "reveal" || over ? day : null;

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4">
      <div className="flex items-center gap-1.5" aria-label={`Day ${Math.min(s.round, s.rounds)} of ${s.rounds}, ${s.score} right so far`}>
        {Array.from({ length: s.rounds }, (_, i) => {
          const d = s.days[i];
          return (
            <span key={i} className={`grid size-9 place-items-center rounded-lg text-xs font-bold ${d ? (d.right === 2 ? "bg-[#6fcf97] text-[#14221f]" : d.right === 1 ? "bg-[#f2c94c] text-[#2b2233]" : "bg-[#c2415a] text-white") : i + 1 === s.round ? "bg-white/25 ring-2 ring-white/60" : "bg-white/10"}`}>
              {d ? d.right : i + 1}
            </span>
          );
        })}
        <span className="ml-2 text-sm text-cream/75">{s.score}/{s.rounds * 2} · need 7</span>
      </div>

      {shown ? (
        <motion.div initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full rounded-2xl bg-[#2b2142] p-4 text-center ring-1 ring-white/10">
          {(() => {
            const w = weatherOf(shown.weather);
            return (
              <>
                <w.Icon size={56} style={{ color: w.tint }} className="mx-auto" aria-hidden="true" />
                <p className="mt-1 text-sm text-cream/70">Tomorrow was</p>
                <p className="text-3xl font-extrabold">{w.label}</p>
              </>
            );
          })()}
          <div className="mt-3 flex justify-center gap-6 text-sm">
            {[me, partner].map((p) => {
              const pick = shown.picks[p.id];
              const ok = pick === shown.weather;
              return (
                <div key={p.id}>
                  <p className="text-cream/70">{p.id === me.id ? "You" : p.displayName}</p>
                  <p className={`font-bold ${ok ? "text-[#6fcf97]" : "text-[#f0a3b5]"}`}>{weatherOf(pick).label} {ok ? "✓" : "✗"}</p>
                </div>
              );
            })}
          </div>
          {!over ? (
            <button type="button" disabled={busy} onClick={() => void act("fs_next", {})} className="mt-4 rounded-full bg-rose px-6 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-60">
              {s.round >= s.rounds ? "See how we did" : "Next day"}
            </button>
          ) : null}
        </motion.div>
      ) : (
        <>
          <p className="text-center text-sm text-cream/80">
            You each see <strong>half</strong> of the signs about tomorrow. Tell {partner.displayName} what yours say, then pick the forecast.
          </p>
          <ClueCards clue={clue} />
          <div className="grid w-full grid-cols-5 gap-2" role="group" aria-label="Pick tomorrow's weather">
            {WEATHERS.map(({ key, label, Icon, tint }) => (
              <button
                key={key}
                type="button"
                disabled={iPicked || busy}
                onClick={() => void act("fs_pick", { p_weather: key })}
                className="grid place-items-center gap-1 rounded-xl bg-[#3a2c55] py-3 text-xs font-bold ring-1 ring-white/10 transition hover:bg-[#4a3870] disabled:cursor-default disabled:opacity-50"
              >
                <Icon size={26} style={{ color: tint }} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <p className="text-sm text-cream/70" aria-live="polite">
            {iPicked ? (theirPick ? "Revealing…" : `Waiting for ${partner.displayName}…`) : theirPick ? `${partner.displayName} has picked.` : "Talk it through, then choose."}
          </p>
        </>
      )}
    </div>
  );
}
