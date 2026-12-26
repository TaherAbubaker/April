"use client";

import { Coins, Dices, Footprints, Heart, Shield, Swords } from "lucide-react";
import { useEffect } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { LrPlayer, LrState } from "@/features/arcade/classics";
import { sfx } from "@/features/arcade/sfx";

/** The Long Road. Forty tiles, four regions. Every roll, card and result is decided on the server. */

const LAYOUT = "Sm.lmemcmG.mlme.mcmGmlem.mlcmGmelmcmlm.K";
const COLS = 8;
const REGIONS = ["Greenmere", "Thornwood", "Ashen Fells", "Emberkeep"];
const TILE: Record<string, { ch: string; bg: string; label: string }> = {
  S: { ch: "⌂", bg: "#4a5a3a", label: "Start" },
  m: { ch: "☠", bg: "#6a3a3a", label: "Monster" },
  l: { ch: "✦", bg: "#6a5a2a", label: "Loot" },
  c: { ch: "♨", bg: "#3a5a5a", label: "Camp" },
  e: { ch: "?", bg: "#4a3a6a", label: "Event" },
  ".": { ch: "·", bg: "#3a3a30", label: "Road" },
  G: { ch: "♜", bg: "#8a4a2a", label: "Gate boss" },
  K: { ch: "♛", bg: "#a83a2a", label: "The Keep" },
};
const HEROES = {
  knight: { name: "Knight", note: "14 hearts. +1 in every fight." },
  ranger: { name: "Ranger", note: "11 hearts. +1 step on every roll." },
  mage: { name: "Mage", note: "10 hearts. One free reroll of a lost fight each region." },
  rogue: { name: "Rogue", note: "11 hearts. Always escapes. Finds extra gold." },
} as const;
const CARDS: Record<string, string> = {
  potion: "Potion: +4 hearts",
  sword: "Sword: +2 to your next fight",
  shield: "Shield: blocks the next hit",
  boots: "Boots: +2 steps on your next roll",
  snare: "Snare: halves the other hero's next roll",
};
const EVENTS: Record<number, { title: string; text: string; a: string; b: string }> = {
  0: { title: "Camp", text: "A fire and a quiet hour.", a: "Rest (+4 hearts)", b: "Buy a potion for 4 gold and rest (+2)" },
  1: { title: "Old well", text: "Cold water, deep and dark.", a: "Drink (a gamble)", b: "Walk on" },
  2: { title: "Wandering merchant", text: "He lays out a gleaming blade.", a: "Buy a sword (5 gold)", b: "Pass" },
  3: { title: "Strange lantern", text: "It bobs just ahead of you.", a: "Follow it (+2 steps)", b: "Pocket the coins it drops (+2 gold)" },
  4: { title: "Whispering altar", text: "It asks for nothing and watches.", a: "Pray (a gamble)", b: "Leave quietly (+1 heart)" },
  5: { title: "Crossroads", text: "One way is short, the other safe.", a: "Shortcut (+3 steps, -2 hearts)", b: "Safe road (+1 heart)" },
};

/** Tile position on a snaking grid. */
function cell(i: number) {
  const row = Math.floor(i / COLS);
  const col = i % COLS;
  return { row, col: row % 2 === 0 ? col : COLS - 1 - col };
}

export function LongRoadBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<LrState>) {
  const s = match.state;
  const mine = s.players[me.id];
  const theirs = s.players[partner.id];
  const myTurn = match.turn === me.id && match.status === "active";
  const done = match.status !== "active";

  useEffect(() => {
    if (!s.last) return;
    if (s.last.kind === "fight") (s.last.win ? sfx.sparkle : sfx.miss)();
  }, [s.last]);

  if (s.phase === "class") {
    return (
      <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
        <h2 className="text-center font-display text-2xl font-bold">The Long Road</h2>
        <p className="text-center text-sm text-cream/80">
          {s.mode === "coop" ? "Walk to the Keep together. The Ember Wyrm needs three hits between you before dusk." : "A race to the Keep. First to land two hits on the Ember Wyrm wins."}
        </p>
        <p className="text-center text-sm font-bold">Choose your hero. Each of you takes a different one.</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(HEROES) as (keyof typeof HEROES)[]).map((k) => {
            const taken = theirs?.cls === k;
            const isMine = mine?.cls === k;
            return (
              <li key={k}>
                <button
                  type="button"
                  disabled={busy || taken}
                  onClick={() => void act("lr_class", { p_cls: k })}
                  className={`w-full rounded-2xl p-3 text-left ring-1 ${isMine ? "bg-white/25 ring-white" : "bg-white/10 ring-white/20"} disabled:opacity-40`}
                >
                  <span className="font-bold">{HEROES[k].name}</span>
                  <span className="block text-xs text-cream/75">{HEROES[k].note}</span>
                  {taken ? <span className="text-xs">{partner.displayName} chose this</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        {mine?.cls ? <p className="text-center text-xs text-cream/70">Waiting for {partner.displayName}…</p> : null}
      </div>
    );
  }

  const region = Math.floor(mine.pos / 10);
  const pend = s.pending;
  const winnerName = match.winner ? (match.winner === me.id ? me.displayName : partner.displayName) : null;

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
      <div className="flex items-center justify-between text-xs text-cream/70">
        <span>{REGIONS[Math.min(3, Math.max(region, Math.floor(theirs.pos / 10)))]}</span>
        <span>{s.mode === "coop" ? `Turn ${s.turn_n + 1} of 100 · Wyrm ${s.boss_hp}/3 hits left` : `Wyrm hits: you ${mine.wyrm}/2 · ${partner.displayName} ${theirs.wyrm}/2`}</span>
      </div>

      <div className="grid gap-1 rounded-2xl bg-black/30 p-2" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }} role="img" aria-label="The road">
        {Array.from({ length: 40 }, (_, i) => {
          const { row, col } = cell(i);
          const t = TILE[LAYOUT[i]];
          const here = [mine.pos === i ? "you" : null, theirs.pos === i ? "them" : null].filter(Boolean);
          return (
            <div
              key={i}
              title={t.label}
              style={{ gridRow: row + 1, gridColumn: col + 1, background: t.bg }}
              className={`relative flex aspect-square items-center justify-center rounded-md text-sm text-white/80 ${Math.floor(i / 10) % 2 ? "opacity-90" : ""}`}
            >
              {t.ch}
              {here.length ? (
                <span className="absolute inset-0 flex items-end justify-center gap-0.5 pb-0.5">
                  {here.includes("you") ? <i className="h-2.5 w-2.5 rounded-full bg-rose-300 ring-1 ring-white" /> : null}
                  {here.includes("them") ? <i className="h-2.5 w-2.5 rounded-full bg-sky-300 ring-1 ring-white" /> : null}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Hero p={mine} name={`${me.displayName} (you)`} dot="bg-rose-300" active={match.turn === me.id} />
        <Hero p={theirs} name={partner.displayName} dot="bg-sky-300" active={match.turn === partner.id} />
      </div>

      {s.last && !reduceMotion ? (
        <div className="flex items-center justify-center gap-2 text-sm" aria-live="polite">
          <Dices size={18} /> <span>{s.last.by === me.id ? "You" : partner.displayName} rolled a <b>{s.last.roll}</b>{s.last.reroll ? " (rerolled)" : ""}</span>
        </div>
      ) : null}

      {done ? (
        <p className="rounded-2xl bg-white/10 p-3 text-center font-bold">
          {s.mode === "coop" ? (s.ok ? "The Ember Wyrm falls. You made it together." : "Dusk fell on the road. You can try again.") : `${winnerName ?? "Nobody"} slays the Ember Wyrm.`}
        </p>
      ) : (
        <div className="rounded-2xl bg-white/10 p-3">
          {!myTurn ? (
            <p className="text-center text-sm">{partner.displayName} is on the road…</p>
          ) : s.phase === "roll" ? (
            <button type="button" disabled={busy} onClick={() => void act("lr_roll", {})} className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 font-bold text-black disabled:opacity-50">
              <Footprints size={18} /> {TILE[LAYOUT[mine.pos]].label === "Gate boss" || LAYOUT[mine.pos] === "K" ? "Face the boss" : "Roll and walk"}
            </button>
          ) : pend?.kind === "fight" ? (
            <div className="space-y-2">
              <p className="text-center font-bold"><Swords className="mr-1 inline" size={16} />{pend.name}</p>
              <p className="text-center text-xs text-cream/75">Roll {Math.max(1, pend.need - (mine.cls === "knight" ? 1 : 0) - mine.sword)}+ to win (a 6 always wins, a 1 always loses). It hits for {pend.dmg}.</p>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => void act("lr_fight", {})} className="flex-1 rounded-xl bg-rose-400 px-3 py-2 font-bold text-black disabled:opacity-50">Fight</button>
                {!pend.boss ? <button type="button" disabled={busy} onClick={() => void act("lr_flee", {})} className="flex-1 rounded-xl bg-white/20 px-3 py-2 font-bold disabled:opacity-50">Flee</button> : null}
              </div>
            </div>
          ) : pend?.kind === "event" ? (
            <div className="space-y-2">
              <p className="text-center font-bold">{EVENTS[pend.id].title}</p>
              <p className="text-center text-xs text-cream/75">{EVENTS[pend.id].text}</p>
              <div className="grid gap-2">
                <button type="button" disabled={busy} onClick={() => void act("lr_choose", { p_idx: 0 })} className="rounded-xl bg-white/20 px-3 py-2 text-sm font-bold disabled:opacity-50">{EVENTS[pend.id].a}</button>
                <button type="button" disabled={busy} onClick={() => void act("lr_choose", { p_idx: 1 })} className="rounded-xl bg-white/20 px-3 py-2 text-sm font-bold disabled:opacity-50">{EVENTS[pend.id].b}</button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {!done && mine.cards.length ? (
        <ul className="flex flex-wrap gap-2" aria-label="Your cards">
          {mine.cards.map((c, i) => (
            <li key={`${c}${i}`} className="rounded-xl bg-white/10 p-2 text-xs">
              <b className="block capitalize">{c}</b>
              <span className="block text-cream/70">{CARDS[c]}</span>
              <span className="mt-1 flex gap-1">
                <button type="button" disabled={busy || !myTurn} onClick={() => void act("lr_use", { p_card: c })} className="rounded-lg bg-amber-300 px-2 py-1 font-bold text-black disabled:opacity-40">Use</button>
                {s.mode === "coop" ? <button type="button" disabled={busy} onClick={() => void act("lr_give", { p_card: c })} className="rounded-lg bg-white/20 px-2 py-1 font-bold">Give</button> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <ul className="space-y-0.5 text-xs text-cream/70" aria-label="Recent events">
        {[...s.log].reverse().map((l, i) => <li key={i} className={i === 0 ? "font-bold text-cream" : ""}>{l}</li>)}
      </ul>
    </div>
  );
}

function Hero({ p, name, dot, active }: { p: LrPlayer; name: string; dot: string; active: boolean }) {
  return (
    <div className={`rounded-2xl bg-white/10 p-2 text-xs ${active ? "ring-2 ring-amber-300" : ""}`}>
      <p className="flex items-center gap-1 font-bold"><i className={`h-2.5 w-2.5 rounded-full ${dot}`} />{name} · {p.cls ? HEROES[p.cls].name : "…"}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className="flex items-center gap-1"><Heart size={12} className="text-rose-300" />{p.hp}/{p.max}</span>
        <span className="flex items-center gap-1"><Coins size={12} className="text-amber-300" />{p.gold}</span>
        <span>Gates {p.gates}/3</span>
        {p.shield ? <span className="flex items-center gap-1"><Shield size={12} />shield</span> : null}
        {p.sword ? <span>sword +{p.sword}</span> : null}
        {p.boots ? <span>boots</span> : null}
        {p.snare ? <span>snared</span> : null}
      </p>
    </div>
  );
}
