"use client";

import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { MmCard, MmGood, MmState } from "@/features/arcade/classics";

/** Moonlit Market. One move a turn: take a good, take the moths, swap with the market, or sell a set. */

const LOOK: Record<MmCard, { bg: string; fg: string; sym: string; name: string }> = {
  moonstone: { bg: "#c9b8ff", fg: "#1c1240", sym: "🌕", name: "Moonstone" },
  pearl: { bg: "#f4eef8", fg: "#3a2a4a", sym: "🦪", name: "Pearl" },
  amber: { bg: "#f2a93b", fg: "#3a2200", sym: "🟠", name: "Amber" },
  silk: { bg: "#e58fb8", fg: "#3a0a24", sym: "🧵", name: "Silk" },
  tea: { bg: "#8fc79a", fg: "#0c2a14", sym: "🍵", name: "Tea" },
  herbs: { bg: "#b7d86a", fg: "#1f2a06", sym: "🌿", name: "Herbs" },
  moth: { bg: "#5a5a78", fg: "#f1f1ff", sym: "🦋", name: "Moth" },
};
const GOODS: MmGood[] = ["moonstone", "pearl", "amber", "silk", "tea", "herbs"];
type Mode = "take" | "swap" | "sell";

function Tile({ k, selected, onClick, disabled, small }: { k: MmCard; selected?: boolean; onClick?: () => void; disabled?: boolean; small?: boolean }) {
  const l = LOOK[k];
  const cls = `flex ${small ? "h-14 w-12" : "h-16 w-14"} shrink-0 flex-col items-center justify-center rounded-lg shadow ${selected ? "ring-2 ring-white -translate-y-1" : ""} ${disabled ? "opacity-45" : ""}`;
  const inner = (<><span className="text-lg leading-none" aria-hidden>{l.sym}</span><span className="text-[9px] font-bold leading-tight">{l.name}</span></>);
  return onClick
    ? <button type="button" onClick={onClick} disabled={disabled} aria-pressed={selected} aria-label={l.name} className={cls} style={{ background: l.bg, color: l.fg }}>{inner}</button>
    : <span className={cls} style={{ background: l.bg, color: l.fg }}>{inner}</span>;
}

export function MarketBody({ match, me, partner, busy, act, supabase }: BodyProps<MmState>) {
  const s = match.state;
  const done = match.status !== "active";
  const myTurn = match.turn === me.id && !done;
  const [hand, setHand] = useState<MmGood[]>([]);
  const [pts, setPts] = useState(0);
  const [mode, setMode] = useState<Mode>("take");
  const [give, setGive] = useState<(number | "moth")[]>([]); // hand indices, or "moth" entries
  const [want, setWant] = useState<number[]>([]);
  const [sellGood, setSellGood] = useState<MmGood | null>(null);

  useEffect(() => {
    let on = true;
    void supabase.rpc("mm_view", { p_match: match.id }).then(({ data }) => {
      const d = data as { hand?: MmGood[]; pts?: number } | null;
      if (on && d?.hand) { setHand(d.hand); setPts(d.pts ?? 0); setGive([]); setWant([]); setSellGood(null); }
    });
    return () => { on = false; };
  }, [supabase, match.id, match.seq]);

  const myHerd = s.herd[me.id] ?? 0;
  const moths = s.market.filter((c) => c === "moth").length;
  const nameOf = (id: string) => (id === me.id ? "You" : partner.displayName);
  const last = s.last;
  const lastText = !last ? (myTurn ? "Your move: take a good, take the moths, swap, or sell." : `${partner.displayName} is browsing the stalls.`)
    : last.kind === "take" ? `${nameOf(last.by)} took ${LOOK[last.good!].name}.`
    : last.kind === "moths" ? `${nameOf(last.by)} took ${last.n} moth${last.n === 1 ? "" : "s"}.`
    : last.kind === "swap" ? `${nameOf(last.by)} swapped ${last.n} cards.`
    : last.kind === "sell" ? `${nameOf(last.by)} sold ${last.n} ${LOOK[last.good!].name}${last.bonus ? " and earned a bonus!" : "."}`
    : `${nameOf(last.by)} won the night. A new night begins.`;

  const giveGoods = give.filter((g): g is number => g !== "moth");
  const giveMoths = give.filter((g) => g === "moth").length;
  const swapReady = give.length >= 2 && give.length === want.length;
  const sellable = sellGood ? hand.filter((g) => g === sellGood).length : 0;
  const sellMin = sellGood && ["moonstone", "pearl", "amber"].includes(sellGood) ? 2 : 1;

  const doSwap = () => {
    const goods = giveGoods.map((i) => hand[i]);
    void act("mm_swap", { p_give: [...goods, ...Array(giveMoths).fill("moth")], p_slots: want });
    setGive([]); setWant([]);
  };

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
      <div className="grid grid-cols-2 gap-2 text-center text-sm">
        {[me.id, partner.id].map((id) => (
          <div key={id} className={`rounded-xl bg-black/30 p-2 ${match.turn === id && !done ? "ring-2 ring-amber-300" : ""}`}>
            <p className="text-xs text-cream/70">{nameOf(id)} · {"🌙".repeat(s.seals[id] ?? 0) || "no seals"}</p>
            <p className="text-[11px] text-cream/70">{s.hand_n[id] ?? 0} goods in hand · {s.herd[id] ?? 0} 🦋 herd</p>
          </div>
        ))}
      </div>
      <p className="text-center text-xs text-cream/60">Night {Math.min(s.round, 3)} · {s.deck_n} cards left · scores stay secret until the night ends{pts ? ` (you hold ${pts})` : ""}</p>
      <p className="text-center text-sm" aria-live="polite">{lastText}</p>

      {s.results.length ? (
        <ul className="text-center text-xs text-cream/70">
          {s.results.map((r, i) => <li key={i}>Night {i + 1}: {nameOf(r.winner)} won ({r.pts[me.id]} to {r.pts[partner.id]})</li>)}
        </ul>
      ) : null}

      {done ? (
        <div className="rounded-2xl bg-white/10 p-4 text-center">
          <h2 className="font-display text-2xl font-bold">{(s.seals[me.id] ?? 0) > (s.seals[partner.id] ?? 0) ? "The market is yours." : `${partner.displayName} owns the market.`}</h2>
          <p className="mt-1 text-sm text-cream/85">{s.seals[me.id] ?? 0} seals to {s.seals[partner.id] ?? 0}.</p>
        </div>
      ) : null}

      <section aria-label="Prices">
        <p className="mb-1 text-xs text-cream/70">Prices (next tokens to be sold) · bonus tokens left: 3 cards {s.bonus_n["3"]}, 4 cards {s.bonus_n["4"]}, 5+ cards {s.bonus_n["5"]}</p>
        <div className="grid grid-cols-6 gap-1 text-center text-[10px]">
          {GOODS.map((g) => (
            <div key={g} className="rounded-lg bg-black/30 p-1" style={{ color: LOOK[g].bg }}>
              <div>{LOOK[g].sym}</div>
              <div className="font-bold">{s.tokens[g].length ? s.tokens[g].slice(0, 3).join(" ") : "sold out"}</div>
              <div className="opacity-70">{s.tokens[g].length} left</div>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Market">
        <p className="mb-1 text-xs text-cream/70">The market{mode === "swap" && myTurn ? " · tap cards to take" : ""}</p>
        <div className="flex justify-center gap-1.5">
          {s.market.map((c, i) => c ? (
            <Tile key={i} k={c} selected={want.includes(i)}
              disabled={!myTurn || busy || (mode === "swap" && c === "moth") || (mode === "sell")}
              onClick={myTurn ? () => {
                if (mode === "take") { if (c !== "moth") void act("mm_take", { p_slot: i }); }
                else if (mode === "swap") setWant(want.includes(i) ? want.filter((x) => x !== i) : [...want, i]);
              } : undefined} />
          ) : <span key={i} className="flex h-16 w-14 items-center justify-center rounded-lg border border-dashed border-white/25 text-xs text-white/40">empty</span>)}
        </div>
      </section>

      <section aria-label="Your hand">
        <p className="mb-1 text-xs text-cream/70">Your hand ({hand.length}/7) and {myHerd} moth{myHerd === 1 ? "" : "s"} in your herd</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          {hand.map((g, i) => (
            <Tile key={i} k={g} small selected={mode === "swap" ? give.includes(i) : mode === "sell" ? sellGood === g : false}
              onClick={myTurn ? () => {
                if (mode === "swap") setGive(give.includes(i) ? give.filter((x) => x !== i) : [...give, i]);
                else if (mode === "sell") setSellGood(g);
                else { setMode("sell"); setSellGood(g); }
              } : undefined} />
          ))}
        </div>
      </section>

      {myTurn ? (
        <section className="space-y-2 rounded-2xl bg-white/10 p-3" aria-label="Your move">
          <div className="flex gap-1.5 text-sm">
            {(["take", "swap", "sell"] as Mode[]).map((m) => (
              <button key={m} type="button" onClick={() => { setMode(m); setGive([]); setWant([]); setSellGood(null); }} className={`flex-1 rounded-lg px-2 py-1.5 font-bold ${mode === m ? "bg-amber-300 text-black" : "bg-white/15"}`}>
                {m === "take" ? "Take" : m === "swap" ? "Swap" : "Sell"}
              </button>
            ))}
          </div>
          {mode === "take" ? (
            <div className="space-y-2">
              <p className="text-xs">Tap a good in the market to take it (the hand holds 7), or take every moth at once.</p>
              <button type="button" disabled={busy || moths === 0} onClick={() => void act("mm_moths", {})} className="w-full rounded-xl bg-white/20 px-3 py-2 font-bold disabled:opacity-40">Take all {moths} moth{moths === 1 ? "" : "s"}</button>
            </div>
          ) : null}
          {mode === "swap" ? (
            <div className="space-y-2">
              <p className="text-xs">Pick two or more cards to give (from your hand, or moths from your herd) and the same number of market goods to take. You cannot take a good you give.</p>
              <div className="flex items-center gap-2 text-xs">
                <button type="button" disabled={giveMoths >= myHerd} onClick={() => setGive([...give, "moth"])} className="rounded-lg bg-white/15 px-2 py-1 disabled:opacity-40">+ moth ({giveMoths}/{myHerd})</button>
                <span>Giving {give.length}, taking {want.length}</span>
              </div>
              <button type="button" disabled={busy || !swapReady} onClick={doSwap} className="w-full rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">Swap</button>
            </div>
          ) : null}
          {mode === "sell" ? (
            <div className="space-y-2">
              <p className="text-xs">Tap a good in your hand, then sell. Three or more earns a bonus token; moonstone, pearls and amber need at least two.</p>
              <button type="button" disabled={busy || !sellGood || sellable < sellMin} onClick={() => sellGood && void act("mm_sell", { p_good: sellGood, p_n: sellable })} className="w-full rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">
                {sellGood ? `Sell ${sellable} ${LOOK[sellGood].name}` : "Sell"}
              </button>
            </div>
          ) : null}
        </section>
      ) : !done ? <p className="text-center text-xs text-cream/70">{partner.displayName} is thinking…</p> : null}
    </div>
  );
}
