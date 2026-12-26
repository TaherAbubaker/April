"use client";

import { Cloud, Lamp } from "lucide-react";
import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { StCard, StColor, StKnown, StState } from "@/features/arcade/classics";

/** Starlight. You see your partner's stars, never your own. Clues are the only way to learn yours. */

const COLORS: StColor[] = ["sun", "moon", "rose", "sea", "leaf"];
const HUE: Record<StColor, { bg: string; fg: string; sym: string; name: string }> = {
  sun: { bg: "#f4c542", fg: "#3a2a00", sym: "☀", name: "Sun" },
  moon: { bg: "#c9d4e8", fg: "#1a2238", sym: "☾", name: "Moon" },
  rose: { bg: "#f06292", fg: "#3a0a1a", sym: "✿", name: "Rose" },
  sea: { bg: "#4fc3f7", fg: "#06283a", sym: "≈", name: "Sea" },
  leaf: { bg: "#81c784", fg: "#0a2a10", sym: "❦", name: "Leaf" },
};

function Star({ card, selected, glow }: { card: StCard; selected?: boolean; glow?: boolean }) {
  const h = HUE[card.c];
  return (
    <span
      className={`flex h-16 w-11 flex-col items-center justify-center rounded-lg text-lg font-bold shadow ${selected ? "ring-2 ring-white" : ""} ${glow ? "outline outline-2 outline-white" : ""}`}
      style={{ background: h.bg, color: h.fg }}
      aria-label={`${h.name} ${card.n}`}
    >
      <span className="text-base leading-none">{h.sym}</span>
      <span>{card.n}</span>
    </span>
  );
}

function Hidden({ k, selected }: { k: StKnown; selected?: boolean }) {
  const h = k.c ? HUE[k.c] : null;
  return (
    <span
      className={`flex h-16 w-11 flex-col items-center justify-center rounded-lg text-lg font-bold ${selected ? "ring-2 ring-white" : ""}`}
      style={h ? { background: h.bg, color: h.fg } : { background: "#26315f", color: "#cfd6f5" }}
      aria-label={`Your star: ${k.c ? HUE[k.c].name : "colour unknown"}, ${k.n ?? "number unknown"}`}
    >
      <span className="text-base leading-none">{h ? h.sym : "?"}</span>
      <span>{k.n ?? "?"}</span>
      {!k.c && k.nc.length ? <span className="text-[8px] font-normal opacity-70">not {k.nc.map((c) => HUE[c].sym).join("")}</span> : null}
      {!k.n && k.nn.length ? <span className="text-[8px] font-normal opacity-70">not {k.nn.join("")}</span> : null}
    </span>
  );
}

export function StarlightBody({ match, me, partner, busy, act, supabase }: BodyProps<StState>) {
  const s = match.state;
  const done = match.status !== "active";
  const myTurn = match.turn === me.id && !done;
  const [theirs, setTheirs] = useState<StCard[]>([]);
  const [pick, setPick] = useState<number | null>(null);
  const [clue, setClue] = useState<{ kind: "color" | "number"; value: string } | null>(null);

  useEffect(() => {
    let on = true;
    void supabase.rpc("st_view", { p_match: match.id }).then(({ data }) => {
      if (on && Array.isArray(data)) setTheirs(data as StCard[]);
    });
    return () => { on = false; };
  }, [supabase, match.id, match.seq]);

  const myKnown = s.known[me.id] ?? [];
  const matched = clue ? theirs.map((c) => (clue.kind === "color" ? c.c === clue.value : String(c.n) === clue.value)) : [];
  const clueOk = clue ? matched.some(Boolean) : false;
  const last = s.last;
  const nameOf = (id: string) => (id === me.id ? "You" : partner.displayName);
  const lastText = !last ? "Give the first clue, or play a star you are sure of."
    : last.kind === "clue" ? `${nameOf(last.by)} told ${last.by === me.id ? partner.displayName : "you"}: ${typeof last.what === "number" ? `${last.what}s` : HUE[last.what as StColor].name} (${last.slots?.length} star${last.slots?.length === 1 ? "" : "s"}).`
    : last.kind === "play" ? `${nameOf(last.by)} played ${HUE[last.card!.c].name} ${last.card!.n}: ${last.ok ? "it shines!" : "a storm!"}`
    : `${nameOf(last.by)} discarded ${HUE[last.card!.c].name} ${last.card!.n}.`;
  const discardCount = (c: StColor) => s.discard.filter((x) => x.c === c).length;

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
      <div className="flex items-center justify-between text-xs text-cream/80">
        <span className="flex items-center gap-0.5" aria-label={`${s.tokens} of 8 lanterns lit`}>
          {Array.from({ length: 8 }, (_, i) => <Lamp key={i} size={14} className={i < s.tokens ? "text-amber-300" : "text-white/25"} />)}
        </span>
        <span className="flex items-center gap-0.5" aria-label={`${s.storms} of 3 storms`}>
          {Array.from({ length: 3 }, (_, i) => <Cloud key={i} size={16} className={i < s.storms ? "fill-slate-400 text-slate-300" : "text-white/25"} />)}
        </span>
        <span>Sky {s.score}/25 · {s.deck_n} left{s.final != null ? " · last round" : ""}</span>
      </div>

      <div className="grid grid-cols-5 gap-1.5 rounded-2xl bg-black/30 p-2" aria-label="Constellations">
        {COLORS.map((c) => (
          <div key={c} className="text-center">
            {s.piles[c] ? <div className="mx-auto w-fit"><Star card={{ c, n: s.piles[c] }} /></div> : (
              <div className="mx-auto flex h-16 w-11 items-center justify-center rounded-lg border border-dashed border-white/30 text-xl text-white/40" aria-label={`${HUE[c].name}: none yet`}>{HUE[c].sym}</div>
            )}
            <p className="mt-0.5 text-[10px] text-cream/60">{discardCount(c)} lost</p>
          </div>
        ))}
      </div>

      <p className="text-center text-sm" aria-live="polite">{lastText}</p>

      {done ? (
        <div className="rounded-2xl bg-white/10 p-4 text-center">
          <h2 className="font-display text-2xl font-bold">{s.score} of 25</h2>
          <p className="mt-1 text-sm text-cream/85">
            {s.ending === "perfect" ? "A perfect sky. Every constellation burns." : s.ending === "storms" ? "The third storm broke the sky." : "The last star is placed."}{" "}
            {s.score >= 20 ? "Breathtaking." : s.score >= 15 ? "A fine night of stargazing." : "The sky will still be there tomorrow."}
          </p>
        </div>
      ) : null}

      <section aria-label={`${partner.displayName}'s stars`}>
        <p className="mb-1 text-xs text-cream/70">{partner.displayName}&apos;s stars (they cannot see these)</p>
        <ul className="flex justify-center gap-2">
          {theirs.map((c, i) => <li key={i}><Star card={c} glow={Boolean(matched[i])} /></li>)}
        </ul>
      </section>

      {myTurn ? (
        <section className="space-y-2 rounded-2xl bg-white/10 p-3" aria-label="Give a clue">
          <p className="text-xs font-bold">Give a clue ({s.tokens} light left)</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {COLORS.map((c) => (
              <button key={c} type="button" disabled={busy || s.tokens < 1} onClick={() => setClue({ kind: "color", value: c })}
                aria-pressed={clue?.value === c}
                className={`h-9 min-w-9 rounded-lg px-2 text-sm font-bold disabled:opacity-40 ${clue?.value === c ? "ring-2 ring-white" : ""}`} style={{ background: HUE[c].bg, color: HUE[c].fg }}>{HUE[c].sym} {HUE[c].name}</button>
            ))}
          </div>
          <div className="flex justify-center gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" disabled={busy || s.tokens < 1} onClick={() => setClue({ kind: "number", value: String(n) })}
                aria-pressed={clue?.value === String(n) && clue.kind === "number"}
                className={`h-9 w-9 rounded-lg bg-white/20 font-bold disabled:opacity-40 ${clue?.value === String(n) && clue.kind === "number" ? "ring-2 ring-white" : ""}`}>{n}</button>
            ))}
          </div>
          <button type="button" disabled={busy || !clue || !clueOk} onClick={() => { if (clue) { void act("st_clue", { p_kind: clue.kind, p_value: clue.value }); setClue(null); } }}
            className="w-full rounded-xl bg-amber-400 px-3 py-2 font-bold text-black disabled:opacity-40">
            {clue ? (clueOk ? "Give this clue" : "That would point at nothing") : "Choose a colour or a number"}
          </button>
        </section>
      ) : !done ? <p className="text-center text-sm text-cream/75">{partner.displayName} is thinking…</p> : null}

      <section aria-label="Your stars">
        <p className="mb-1 text-xs text-cream/70">Your stars (you cannot see these). Tap one to play or discard it.</p>
        <ul className="flex justify-center gap-2">
          {myKnown.map((k, i) => (
            <li key={i}>
              <button type="button" disabled={!myTurn || busy} onClick={() => setPick(pick === i ? null : i)} aria-pressed={pick === i}><Hidden k={k} selected={pick === i} /></button>
            </li>
          ))}
        </ul>
        {myTurn && pick !== null ? (
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={busy} onClick={() => { void act("st_play", { p_slot: pick }); setPick(null); }} className="flex-1 rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-50">Play it</button>
            <button type="button" disabled={busy || s.tokens >= 8} onClick={() => { void act("st_discard", { p_slot: pick }); setPick(null); }} className="flex-1 rounded-xl bg-white/20 px-3 py-2 font-bold disabled:opacity-40">{s.tokens >= 8 ? "Lanterns full" : "Discard (+1 light)"}</button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
