"use client";

import { BookOpen, Check, Pencil, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { LampShape } from "@/components/arcade/harbor-art";
import type { createClient } from "@/lib/supabase/client";
import type { HlCode } from "@/features/arcade/classics";
import { isAgreed, lampOf, meaningLabel, sortCodes } from "@/features/arcade/harbor";

/** Every signal the two of you have ever used, and what it turned out to mean. */
export function CodebookSheet({ supabase, onClose, canName = true }: { supabase: ReturnType<typeof createClient>; onClose: () => void; canName?: boolean }) {
  const [codes, setCodes] = useState<HlCode[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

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
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {codes === null ? <p className="p-4 text-center text-sm">Opening the book…</p> : null}
          {codes?.length === 0 ? <p className="p-4 text-center text-sm">Nothing written yet. The first signal that works goes on this page.</p> : null}
          <ul className="flex flex-col gap-2">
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
