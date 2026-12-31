"use client";

import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { BwIng, BwOrder, BwState } from "@/features/arcade/classics";

/** Bakery Wars. You see your own hand, the shared market and the counter. Your partner's hand stays hidden. */

const LOOK: Record<BwIng, { bg: string; fg: string; sym: string; name: string }> = {
  flour: { bg: "#f3ead6", fg: "#4a3a1a", sym: "🌾", name: "Flour" },
  sugar: { bg: "#ffffff", fg: "#4a3a5a", sym: "🧂", name: "Sugar" },
  butter: { bg: "#f8dc6a", fg: "#4a3a00", sym: "🧈", name: "Butter" },
  egg: { bg: "#f6e3c4", fg: "#5a3a1a", sym: "🥚", name: "Egg" },
  cocoa: { bg: "#7a4a32", fg: "#fff1e0", sym: "🍫", name: "Cocoa" },
  berries: { bg: "#c2406a", fg: "#fff0f4", sym: "🍓", name: "Berries" },
  almond: { bg: "#c9a070", fg: "#3a2410", sym: "🌰", name: "Almond" },
  cream: { bg: "#fbf3ff", fg: "#4a2a5a", sym: "🥛", name: "Cream" },
  honey: { bg: "#f2a93b", fg: "#3a2200", sym: "🍯", name: "Honey" },
  vanilla: { bg: "#e9d7a8", fg: "#4a3a1a", sym: "🌼", name: "Vanilla" },
};
const DISH: Record<string, string> = {
  roll: "Dinner roll", cookie: "Cookie", pancakes: "Pancakes", sundae: "Berry sundae", biscotti: "Biscotti", tart: "Berry tart", brownie: "Brownie",
  croissant: "Almond croissant", custard: "Vanilla custard", honeycake: "Honey cake", honeybar: "Honey bar", berrycake: "Berry cake", chococake: "Chocolate cake", cocoapie: "Cocoa pie", trifle: "Trifle",
};

function Card({ k, selected, onClick, price, disabled }: { k: BwIng; selected?: boolean; onClick?: () => void; price?: number; disabled?: boolean }) {
  const l = LOOK[k];
  const inner = (
    <>
      <span className="text-lg leading-none" aria-hidden>{l.sym}</span>
      <span className="text-[10px] font-bold leading-tight">{l.name}</span>
      {price != null ? <span className="text-[10px] opacity-80">{price === 0 ? "free" : `${price} coins`}</span> : null}
    </>
  );
  const cls = `flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-lg shadow ${selected ? "ring-2 ring-white -translate-y-1" : ""} ${disabled ? "opacity-45" : ""}`;
  return onClick ? (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={selected} aria-label={`${l.name}${price != null ? `, costs ${price}` : ""}`} className={cls} style={{ background: l.bg, color: l.fg }}>{inner}</button>
  ) : (
    <span className={cls} style={{ background: l.bg, color: l.fg }}>{inner}</span>
  );
}

function Order({ o, rush, ok, onClick, disabled }: { o: BwOrder | null; rush: boolean; ok?: boolean; onClick?: () => void; disabled?: boolean }) {
  if (!o) return <div className="flex min-h-24 flex-1 items-center justify-center rounded-xl border border-dashed border-white/25 text-xs text-white/40">No order</div>;
  const body = (
    <>
      <span className="flex items-center justify-between text-xs font-bold">
        <span>{DISH[o.k] ?? o.k}</span>
        <span className="rounded bg-black/30 px-1.5">{o.pts}{rush ? " +3" : ""}</span>
      </span>
      {rush ? <span className="text-[10px] font-bold text-amber-300">Lunch Rush!</span> : null}
      <span className="flex flex-wrap gap-0.5">
        {o.need.map((n, i) => <span key={i} className="rounded px-1 text-[10px]" style={{ background: LOOK[n].bg, color: LOOK[n].fg }}>{LOOK[n].name}</span>)}
      </span>
    </>
  );
  const cls = `flex min-h-24 flex-1 flex-col justify-between gap-1 rounded-xl p-2 text-left bg-white/10 ${rush ? "ring-2 ring-amber-300" : ""} ${ok ? "bg-emerald-400/30 ring-2 ring-emerald-300" : ""}`;
  return onClick ? <button type="button" onClick={onClick} disabled={disabled} className={`${cls} disabled:opacity-60`}>{body}</button> : <div className={cls}>{body}</div>;
}

export function BakeryBody({ match, me, partner, busy, act, supabase }: BodyProps<BwState>) {
  const s = match.state;
  const done = match.status !== "active";
  const myTurn = match.turn === me.id && !done;
  const [hand, setHand] = useState<BwIng[]>([]);
  const [pick, setPick] = useState<number[]>([]);

  useEffect(() => {
    let on = true;
    void supabase.rpc("bw_view", { p_match: match.id }).then(({ data }) => {
      if (on && Array.isArray(data)) { setHand(data as BwIng[]); setPick([]); }
    });
    return () => { on = false; };
  }, [supabase, match.id, match.seq]);

  const coins = hand.reduce((n, c) => n + (s.ing[c]?.coin ?? 0), 0);
  const free = coins - s.spent;
  const picked = pick.map((i) => hand[i]).sort();
  const fits = (o: BwOrder | null) => Boolean(o) && o!.need.length === picked.length && [...o!.need].sort().every((n, i) => n === picked[i]);
  const slot = [0, 1, 2].find((i) => fits(s.orders[i]));
  const nameOf = (id: string) => (id === me.id ? "You" : partner.displayName);
  const last = s.last;
  const lastText = !last ? (myTurn ? "Your turn. Buy ingredients with your coins, or pick the exact cards for an order." : `${partner.displayName} opens the bakery.`)
    : last.kind === "buy" ? `${nameOf(last.by)} bought ${LOOK[last.card!].name}.`
    : last.kind === "bake" ? `${nameOf(last.by)} baked ${DISH[last.order!] ?? last.order} for ${last.pts} points${last.rush ? " (Lunch Rush!)" : ""}.`
    : `${nameOf(last.by)} ended their turn.`;
  const toggle = (i: number) => setPick((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  const mine = s.score[me.id] ?? 0;
  const theirs = s.score[partner.id] ?? 0;

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
      <div className="grid grid-cols-2 gap-2 text-center text-sm">
        {[me.id, partner.id].map((id) => (
          <div key={id} className={`rounded-xl bg-black/30 p-2 ${match.turn === id && !done ? "ring-2 ring-amber-300" : ""}`}>
            <p className="text-xs text-cream/70">{nameOf(id)}</p>
            <p className="font-display text-2xl font-bold">{s.score[id] ?? 0}<span className="text-xs font-normal text-cream/60"> / {s.target}</span></p>
            <p className="text-[10px] text-cream/60">{s.baked[id] ?? 0} baked · {s.left[id] ?? 0} turns left · deck {s.deck_n[id] ?? 0}</p>
          </div>
        ))}
      </div>
      {s.closing && !done ? <p className="text-center text-xs text-amber-200">Someone reached {s.target}. This round is the last.</p> : null}

      <p className="text-center text-sm" aria-live="polite">{lastText}</p>

      {done ? (
        <div className="rounded-2xl bg-white/10 p-4 text-center">
          <h2 className="font-display text-2xl font-bold">{mine} – {theirs}</h2>
          <p className="mt-1 text-sm text-cream/85">{mine === theirs ? "Both bakeries sold out evenly." : mine > theirs ? "Your bakery wins the town." : `${partner.displayName}'s bakery wins the town.`}</p>
        </div>
      ) : null}

      <section aria-label="Customer orders">
        <p className="mb-1 text-xs text-cream/70">Orders at the counter. First to bake one takes it.</p>
        <div className="flex gap-2">
          {s.orders.map((o, i) => (
            <Order key={i} o={o} rush={s.rush === i} ok={myTurn && slot === i} disabled={!myTurn || busy} onClick={myTurn && o ? () => { if (slot === i) { void act("bw_bake", { p_slot: i, p_cards: pick }); setPick([]); } } : undefined} />
          ))}
        </div>
      </section>

      <section aria-label="Market">
        <p className="mb-1 text-xs text-cream/70">Market ({s.market_n} more to come). {myTurn ? `You have ${free} coin${free === 1 ? "" : "s"} to spend.` : ""}</p>
        <div className="flex justify-center gap-1.5">
          {s.market.map((c, i) => c
            ? <Card key={i} k={c} price={s.ing[c].cost} disabled={!myTurn || busy || s.ing[c].cost > free} onClick={myTurn ? () => void act("bw_buy", { p_slot: i }) : undefined} />
            : <span key={i} className="flex h-16 w-14 items-center justify-center rounded-lg border border-dashed border-white/25 text-xs text-white/40">empty</span>)}
        </div>
      </section>

      <section aria-label="Your hand">
        <p className="mb-1 text-xs text-cream/70">Your hand: {coins} coins. {myTurn ? "Tap cards to pick a recipe." : ""}</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          {hand.map((c, i) => <Card key={i} k={c} selected={pick.includes(i)} onClick={myTurn ? () => toggle(i) : undefined} />)}
        </div>
      </section>

      {myTurn ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy || slot == null} onClick={() => { if (slot != null) { void act("bw_bake", { p_slot: slot, p_cards: pick }); setPick([]); } }} className="flex-1 rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">
            {slot != null ? `Bake ${DISH[s.orders[slot]!.k] ?? ""}` : "Bake an order"}
          </button>
          <button type="button" disabled={busy} onClick={() => void act("bw_end", {})} className="flex-1 rounded-xl bg-white/20 px-3 py-2 font-bold disabled:opacity-50">End turn</button>
        </div>
      ) : !done ? <p className="text-center text-xs text-cream/70">{partner.displayName} is baking…</p> : null}
    </div>
  );
}
