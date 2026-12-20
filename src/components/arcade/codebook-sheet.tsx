"use client";

import { BookOpen, Check, Pencil, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { LampShape } from "@/components/arcade/harbor-art";
import type { createClient } from "@/lib/supabase/client";
import type { HlCode, HlNight } from "@/features/arcade/classics";
import { MOD_NAMES, beatOf, isAgreed, lampOf, languageAge, lighthouseOf, meaningLabel, sortCodes } from "@/features/arcade/harbor";

/** Every signal the two of you have ever used, and what it turned out to mean. */
export function CodebookSheet({ supabase, onClose, canName = true }: { supabase: ReturnType<typeof createClient>; onClose: () => void; canName?: boolean }) {
  const [codes, setCodes] = useState<HlCode[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState<"signals" | "nights">("signals");
  const [nights, setNights] = useState<HlNight[] | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("hl_codes").select("signal, meaning, hits, misses, name, first_at");
    setCodes(sortCodes((data ?? []) as HlCode[]));
  }, [supabase]);

  useEffect(() => {
    let live = true;
    void supabase.from("hl_codes").select("signal, meaning, hits, misses, name, first_at").then(({ data }) => {
      if (live) setCodes(sortCodes((data ?? []) as HlCode[]));
    });
    return () => {
      live = false;
    };
  }, [supabase]);

  useEffect(() => {
    let live = true;
    void supabase.from("hl_nights").select("night, ok, correct, ships, mod, best_streak, dawn, finished_at, beat").order("finished_at", { ascending: false }).then(({ data }) => {
      if (live) setNights((data ?? []) as unknown as HlNight[]);
    });
    return () => {
      live = false;
    };
  }, [supabase]);

  const ships = (nights ?? []).reduce((n, x) => n + x.correct, 0);
  const rank = lighthouseOf(ships);
  const firstAt = codes && codes.length ? codes.map((c) => c.first_at).sort()[0] : null;
  const agreedCount = (codes ?? []).filter(isAgreed).length;
  // eslint-disable-next-line react-hooks/purity
  const age = languageAge(firstAt, Date.now());

  const save = async (c: HlCode) => {
    await supabase.rpc("hl_name_code", { p_signal: c.signal, p_meaning: c.meaning, p_name: draft });
    setEditing(null);
    await load();
  };

  return (
    <div className="absolute inset-0 z-20 flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true" aria-label="Our Codebook">
      <div className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-[#f3e6c8] text-[#3b2c30] shadow-lift sm:rounded-2xl">
        <header className="flex items-center gap-2 border-b border-[#3b2c30]/20 px-4 py-3">
          <BookOpen className="size-5" aria-hidden="true" />
          <h2 className="flex-1 font-display text-lg font-bold">Our Codebook</h2>
          <button type="button" onClick={onClose} aria-label="Close the Codebook" className="grid size-9 place-items-center rounded-full hover:bg-black/10">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <div className="border-b border-[#3b2c30]/15 px-4 py-2 text-xs">
          <p className="font-bold">
            {rank.rank.name} · {ships} {ships === 1 ? "ship" : "ships"} guided home
            {rank.next ? <span className="font-normal opacity-70"> · {rank.toNext} more for {rank.next.name}</span> : null}
          </p>
          <p className="opacity-70">
            Your language is {age === 0 ? "new today" : `${age} ${age === 1 ? "day" : "days"} old`} and has {agreedCount} agreed {agreedCount === 1 ? "word" : "words"}.
          </p>
          <div className="mt-2 flex gap-2" role="tablist">
            {(["signals", "nights"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1 font-bold ${tab === k ? "bg-[#3b2c30] text-[#f3e6c8]" : "bg-black/10 hover:bg-black/15"}`}>
                {k === "signals" ? "Signals" : "Nights"}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {tab === "nights" ? (
            <ul className="flex flex-col gap-2">
              {nights === null ? <li className="p-4 text-center text-sm">Turning the pages…</li> : null}
              {nights?.length === 0 ? <li className="p-4 text-center text-sm">No nights written down yet. The first dawn goes here.</li> : null}
              {nights?.map((n) => {
                const beat = beatOf((n as HlNight & { beat?: number | null }).beat ?? null);
                return (
                  <li key={`${n.night}-${n.finished_at}`} className="rounded-xl border-2 border-[#3b2c30]/40 bg-[#fff7e0] px-3 py-2 text-sm">
                    <p className="flex items-center gap-2 font-bold">
                      Night {n.night} <span className={`rounded px-1.5 text-[0.65rem] uppercase tracking-wider ${n.ok ? "bg-[#6fcf97]/40" : "bg-[#e2574c]/30"}`}>{n.ok ? "cleared" : "the fog won"}</span>
                      <span className="ml-auto text-xs font-normal opacity-70">{n.correct} of {n.ships} home</span>
                    </p>
                    <p className="text-xs opacity-70">{beat ? `${beat.title}. ${beat.dawn}` : MOD_NAMES[n.mod]}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span>Best run: {n.best_streak}</span>
                      {n.dawn.saved ? (
                        <span className="inline-flex items-center gap-1">Saved the night: {n.dawn.saved.signal.split("").map((l, i) => <LampShape key={i} lamp={lampOf(l)} size={14} />)} {meaningLabel(n.dawn.saved.meaning)}</span>
                      ) : null}
                      {n.dawn.confused ? (
                        <span className="inline-flex items-center gap-1">Mixed up: {n.dawn.confused.signal.split("").map((l, i) => <LampShape key={i} lamp={lampOf(l)} size={14} />)}</span>
                      ) : null}
                      {n.dawn.passenger ? <span>{n.dawn.passenger.ok ? `Keepsake: ${n.dawn.passenger.gift}` : `${n.dawn.passenger.name} did not make it`}</span> : null}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {tab === "signals" && codes === null ? <p className="p-4 text-center text-sm">Opening the book…</p> : null}
          {tab === "signals" && codes?.length === 0 ? <p className="p-4 text-center text-sm">Nothing written yet. The first signal that works goes on this page.</p> : null}
          <ul className={`flex flex-col gap-2 ${tab === "signals" ? "" : "hidden"}`}>
            {codes?.map((c) => {
              const key = `${c.signal}|${c.meaning}`;
              const agreed = isAgreed(c);
              return (
                <li key={key} className={`rounded-xl border-2 px-3 py-2 ${agreed ? "border-[#3b2c30]/70 bg-[#fff7e0]" : "border-dashed border-[#3b2c30]/30 bg-transparent"}`}>
                  <div className="flex items-center gap-2">
                    <span className="flex shrink-0 gap-0.5" aria-label={`signal ${c.signal.split("").map((l) => lampOf(l).name).join(", ")}`}>
                      {c.signal.split("").map((l, i) => (
                        <LampShape key={i} lamp={lampOf(l)} size={22} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{c.name ? c.name : meaningLabel(c.meaning)}</span>
                      {c.name ? <span className="block truncate text-xs opacity-70">{meaningLabel(c.meaning)}</span> : null}
                    </span>
                    {agreed ? <span className="rounded border border-[#3b2c30]/60 px-1.5 text-[0.65rem] font-bold uppercase tracking-wider">Agreed</span> : <span className="text-xs italic opacity-60">maybe</span>}
                    {canName ? (
                      <button type="button" aria-label="Name this entry" onClick={() => { setEditing(key); setDraft(c.name ?? ""); }} className="grid size-8 place-items-center rounded-full hover:bg-black/10">
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs opacity-70">Worked {c.hits} {c.hits === 1 ? "time" : "times"}{c.misses ? `, missed ${c.misses}` : ", never misread"}</p>
                  {editing === key ? (
                    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(c); }}>
                      <input value={draft} onChange={(e) => setDraft(e.target.value.slice(0, 24))} aria-label="A name for this entry" placeholder="Give it a name" className="min-w-0 flex-1 rounded-lg border border-[#3b2c30]/30 bg-white/70 px-2 py-1 text-sm" />
                      <button type="submit" aria-label="Save the name" className="grid size-8 place-items-center rounded-lg bg-[#3b2c30] text-[#f3e6c8]"><Check className="size-4" aria-hidden="true" /></button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
