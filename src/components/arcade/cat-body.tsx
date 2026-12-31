"use client";

import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { CbState, CbView } from "@/features/arcade/classics";

/** Cat Burglar. The Burglar sees the vault; the other player reads Lucky's Manual. Talk it through. */

const SYM: Record<string, string> = { moon: "🌙", key: "🗝️", fish: "🐟", bell: "🔔", leaf: "🍃", star: "⭐", anchor: "⚓", crown: "👑", ring: "💍", pearl: "🫧" };
const WIRE: Record<string, string> = { red: "#e5484d", blue: "#3e7bfa", yellow: "#f2c230", green: "#3fb56a", white: "#f1f1f1" };
const FLASH = [{ n: "Red", c: "#e5484d" }, { n: "Blue", c: "#3e7bfa" }, { n: "Green", c: "#3fb56a" }, { n: "Yellow", c: "#f2c230" }];
const OPS: Record<string, string> = { add17: "add 17", double: "double it", sub9: "take away 9", swap: "swap the two digits" };
const KIND: Record<string, string> = { symbols: "Symbol dial", wires: "Wire box", colors: "Colour lamps", switches: "Light switches", math: "Number safe" };

function Keypad({ value, max, onChange }: { value: string; max: number; onChange: (v: string) => void }) {
  return (
    <div className="mx-auto grid w-48 grid-cols-3 gap-1.5">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
        <button key={d} type="button" onClick={() => value.length < max && onChange(value + d)} className="rounded-lg bg-white/15 py-2 text-lg font-bold">{d}</button>
      ))}
      <button type="button" onClick={() => onChange("")} className="rounded-lg bg-white/10 py-2 text-xs">Clear</button>
      <button type="button" onClick={() => value.length < max && onChange(value + "0")} className="rounded-lg bg-white/15 py-2 text-lg font-bold">0</button>
      <button type="button" onClick={() => onChange(value.slice(0, -1))} className="rounded-lg bg-white/10 py-2 text-xs">Back</button>
    </div>
  );
}

export function CatBody({ match, me, partner, busy, act, supabase }: BodyProps<CbState>) {
  const s = match.state;
  const done = match.status !== "active";
  const [view, setView] = useState<CbView | null>(null);
  const [code, setCode] = useState("");
  const [seq, setSeq] = useState<number[]>([]);
  const [flips, setFlips] = useState<number[]>([]);
  const [wire, setWire] = useState<number | null>(null);

  useEffect(() => {
    let on = true;
    void supabase.rpc("cb_view", { p_match: match.id }).then(({ data }) => {
      if (on) { setView((data as CbView | null) ?? null); setCode(""); setSeq([]); setFlips([]); setWire(null); }
    });
    return () => { on = false; };
  }, [supabase, match.id, match.seq]);

  // the guard's clock: ask the server to apply elapsed time now and then
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => { void supabase.rpc("cb_check", { p_match: match.id }).then(() => undefined); }, 20000);
    return () => clearInterval(t);
  }, [supabase, match.id, done]);

  const kind = s.kinds[s.lock];
  const iAmBurglar = s.burglar === me.id;
  const last = s.last;
  const lastText = !last ? "The vault is quiet. Talk it through before you try anything."
    : last.kind === "ok" ? `Click! Lock ${last.lock + 1} is open. Lucky purrs. The roles swap.`
    : "Bzzzt. Wrong. The alert goes up.";

  const submit = (answer: number[]) => void act("cb_try", { p_answer: answer });

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
      <div className="rounded-2xl bg-black/30 p-3 text-center">
        <p className="text-xs text-cream/70">{s.names[s.lock]} · lock {Math.min(s.lock + 1, 5)} of 5 · {KIND[kind]}</p>
        <div className="mt-2 flex justify-center gap-1" aria-label={`Alert ${s.alert} of ${s.max}`}>
          {Array.from({ length: s.max }, (_, i) => <span key={i} className={`h-3 w-5 rounded-sm ${i < s.alert ? (i > 6 ? "bg-red-500" : "bg-amber-400") : "bg-white/15"}`} />)}
        </div>
        <p className="mt-1 text-[11px] text-cream/60">The guard is on his way back. Time and wrong tries raise the alert; opening a lock lowers it.</p>
      </div>

      <p className="text-center text-sm" aria-live="polite">{lastText}</p>

      {done ? (
        <div className="rounded-2xl bg-white/10 p-4 text-center">
          <h2 className="font-display text-2xl font-bold">{s.ending === "clean" ? "The vaults are empty!" : "The guard is home."}</h2>
          <p className="mt-1 text-sm text-cream/85">{s.ending === "clean" ? `Five locks open. Lucky carries off the loot.` : `You opened ${s.cracked} of 5. Lucky is already out the window. Try again?`}</p>
        </div>
      ) : !view ? <p className="text-center text-sm text-cream/70">Opening the door…</p> : view.role === "manual" ? (
        <section className="space-y-2 rounded-2xl bg-white/10 p-3" aria-label="Lucky's Manual">
          <p className="text-xs font-bold">Lucky&apos;s Manual · {KIND[kind]}</p>
          <p className="text-xs text-cream/70">{iAmBurglar ? "" : `${partner.displayName} is at the vault. They can't see this page. Tell them what to do.`}</p>
          {kind === "symbols" ? (
            <div><p className="text-xs">Each symbol on the dial is a digit. They type the digits in the order of the symbols.</p>
              <ul className="mt-1 grid grid-cols-3 gap-1">{Object.entries(view.data.table ?? {}).map(([k, v]) => <li key={k} className="rounded bg-black/30 p-1 text-center text-sm">{SYM[k]} = <b>{v}</b></li>)}</ul></div>
          ) : null}
          {kind === "wires" ? (
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>If there is more than one <b>{view.data.a}</b> wire, cut the <b>last {view.data.a}</b> wire.</li>
              <li>Otherwise, if the last wire is <b>{view.data.b}</b>, cut the <b>first</b> wire.</li>
              <li>Otherwise, if there are no <b>{view.data.a}</b> wires, cut the <b>third</b> wire.</li>
              <li>Otherwise, cut the <b>last</b> wire.</li>
            </ol>
          ) : null}
          {kind === "colors" ? (
            <div><p className="text-xs">The vault flashes four lamps. For each flash, they press a different button:</p>
              <ul className="mt-1 grid grid-cols-2 gap-1">{(view.data.map ?? []).map((p, i) => <li key={i} className="rounded bg-black/30 p-1 text-center text-sm">{FLASH[i].n} lamp → press <b style={{ color: FLASH[p].c }}>{FLASH[p].n}</b></li>)}</ul></div>
          ) : null}
          {kind === "switches" ? (
            <div><p className="text-xs">Some lamps are lit. Every lamp must go dark. Each switch flips these lamps (lamps 1 to 4, left to right). Flipping a lamp that is dark lights it. Tell them which switches to throw.</p>
              <ul className="mt-1 space-y-1">{(view.data.masks ?? []).map((m, i) => (
                <li key={i} className="flex items-center gap-2 rounded bg-black/30 p-1 text-sm">Switch {i + 1} flips lamp{[0, 1, 2, 3].filter((b) => (m >> b) & 1).length > 1 ? "s" : ""} <b>{[0, 1, 2, 3].filter((b) => (m >> b) & 1).map((b) => b + 1).join(", ")}</b></li>
              ))}</ul></div>
          ) : null}
          {kind === "math" ? (
            <div><p className="text-xs">The safe shows a number and a symbol. They type the number you get after doing what the symbol says:</p>
              <ul className="mt-1 grid grid-cols-2 gap-1">{Object.entries(view.data.table ?? {}).map(([k, v]) => <li key={k} className="rounded bg-black/30 p-1 text-center text-sm">{SYM[k]} → {OPS[String(v)]}</li>)}</ul></div>
          ) : null}
        </section>
      ) : (
        <section className="space-y-3 rounded-2xl bg-white/10 p-3" aria-label="The vault">
          <p className="text-xs text-cream/70">You are at the vault. {partner.displayName} has the Manual. Describe what you see.</p>
          {kind === "symbols" ? (
            <>
              <p className="text-center text-4xl tracking-widest">{(view.data.symbols ?? []).map((x, i) => <span key={i}>{SYM[x]}</span>)}</p>
              <p className="text-center font-mono text-2xl tracking-[0.5em]">{code.padEnd(3, "·")}</p>
              <Keypad value={code} max={3} onChange={setCode} />
              <button type="button" disabled={busy || code.length !== 3} onClick={() => submit([...code].map(Number))} className="w-full rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">Open</button>
            </>
          ) : null}
          {kind === "wires" ? (
            <>
              <div className="flex justify-center gap-2">{(view.data.wires ?? []).map((c, i) => (
                <button key={i} type="button" aria-label={`Wire ${i + 1}, ${c}`} aria-pressed={wire === i} onClick={() => setWire(i)} className={`flex h-24 w-10 items-end justify-center rounded-md pb-1 text-xs font-bold text-black ${wire === i ? "ring-2 ring-white" : ""}`} style={{ background: WIRE[c] }}>{i + 1}</button>
              ))}</div>
              <button type="button" disabled={busy || wire == null} onClick={() => wire != null && submit([wire])} className="w-full rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">Cut wire {wire != null ? wire + 1 : ""}</button>
            </>
          ) : null}
          {kind === "colors" ? (
            <>
              <p className="text-xs">The lamps flash, in order:</p>
              <div className="flex justify-center gap-2">{(view.data.seq ?? []).map((f, i) => <span key={i} className="h-10 w-10 rounded-full" style={{ background: FLASH[f].c }} aria-label={FLASH[f].n} />)}</div>
              <div className="flex justify-center gap-1.5">{[0, 1, 2, 3].map((c) => <span key={c} className={`h-5 w-5 rounded-full ${seq[c] == null ? "bg-white/15" : ""}`} style={seq[c] != null ? { background: FLASH[seq[c]].c } : undefined} />)}</div>
              <div className="flex justify-center gap-2">{FLASH.map((f, i) => (
                <button key={i} type="button" onClick={() => seq.length < 4 && setSeq([...seq, i])} className="rounded-lg px-3 py-2 text-sm font-bold text-black" style={{ background: f.c }}>{f.n}</button>
              ))}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setSeq([])} className="rounded-xl bg-white/15 px-3 py-2 text-sm">Clear</button>
                <button type="button" disabled={busy || seq.length !== 4} onClick={() => submit(seq)} className="flex-1 rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">Press</button>
              </div>
            </>
          ) : null}
          {kind === "switches" ? (
            <>
              <p className="text-xs">Make every lamp go dark.</p>
              <div className="flex justify-center gap-3">{(view.data.lamps ?? []).map((l, i) => <span key={i} className={`h-8 w-8 rounded-full ${l ? "bg-yellow-300 shadow-[0_0_14px_#fde047]" : "bg-slate-700"}`} aria-label={`Lamp ${i + 1} ${l ? "lit" : "dark"}`} />)}</div>
              <div className="flex justify-center gap-2">{[0, 1, 2, 3].map((i) => (
                <button key={i} type="button" aria-pressed={flips.includes(i)} onClick={() => setFlips(flips.includes(i) ? flips.filter((x) => x !== i) : [...flips, i].sort())} className={`h-14 w-12 rounded-lg text-sm font-bold ${flips.includes(i) ? "bg-emerald-400 text-black" : "bg-white/15"}`}>{i + 1}<br />{flips.includes(i) ? "ON" : "off"}</button>
              ))}</div>
              <button type="button" disabled={busy} onClick={() => submit(flips)} className="w-full rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">Throw the switches</button>
            </>
          ) : null}
          {kind === "math" ? (
            <>
              <p className="text-center text-4xl">{SYM[view.data.sym ?? ""]} <b className="font-mono">{view.data.n}</b></p>
              <p className="text-center font-mono text-2xl tracking-[0.4em]">{code.padEnd(3, "·")}</p>
              <Keypad value={code} max={3} onChange={setCode} />
              <button type="button" disabled={busy || code.length === 0} onClick={() => submit([Number(code)])} className="w-full rounded-xl bg-emerald-400 px-3 py-2 font-bold text-black disabled:opacity-40">Open</button>
            </>
          ) : null}
        </section>
      )}
    </div>
  );
}
