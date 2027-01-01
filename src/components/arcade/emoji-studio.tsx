"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

interface Puzzle { id: string; emojis: string; answer: string; hint: string | null }

const PALETTE = [
  "😀😍😭😡🥶🤯😴🤔", "🐶🐱🐭🦁🐼🐧🦉🐢", "🍕🍔🍣🍦🍫☕🍎🍌", "🚗✈️🚂🚀🏰🗼🏝️🌋",
  "⚽🏀🎮🎸🎬📚💻📱", "❤️⭐🔥💧🌙☀️🌈⚡", "👑🎂🎁🎈🕯️💍🔑🧭", "🧙‍♂️🦸‍♂️🧛‍♂️🧞🧜‍♀️🐉🦄👻",
].map((row) => Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(row), (x) => x.segment));

const MESSAGES: Record<string, string> = {
  bad_emojis: "Add at least one emoji (up to 40 characters).",
  bad_answer: "The answer needs at least 2 letters.",
  bad_hint: "Keep the hint under 60 characters.",
  too_many: "You already wrote 30. That is plenty!",
  duplicate: "You already wrote that one.",
};

/** Write puzzles for your person. They can never see your answers until they guess them in a game. */
export function EmojiStudio({ me, partnerName, reduceMotion }: { me: Person; partnerName: string; reduceMotion: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [list, setList] = useState<Puzzle[] | null>(null);
  const [theirs, setTheirs] = useState(0);
  const [emojis, setEmojis] = useState("");
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data }, { data: counts }] = await Promise.all([
      supabase.from("em_puzzles").select("id, emojis, answer, hint").eq("author", me.id).order("created_at", { ascending: false }),
      supabase.rpc("em_own_counts"),
    ]);
    setList((data as Puzzle[] | null) ?? []);
    if (counts) setTheirs((counts as { theirs: number }).theirs);
  }, [supabase, me.id]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.rpc("em_puzzle_add", { p_emojis: emojis, p_answer: answer, p_hint: hint || null });
    if (error) setMsg(Object.entries(MESSAGES).find(([k]) => error.message.includes(k))?.[1] ?? "That didn't save. Try again.");
    else { setEmojis(""); setAnswer(""); setHint(""); await load(); }
    setBusy(false);
  }

  async function remove(id: string) {
    await supabase.rpc("em_puzzle_del", { p_id: id }).then(() => undefined);
    await load();
  }

  const count = list?.length ?? 0;
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Link href="/play" className="mb-3 inline-flex items-center gap-1.5 text-sm font-bold text-ink-soft hover:text-ink"><ArrowLeft size={16} /> The Arcade</Link>
      <header className="mb-5">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Emoji puzzles</h1>
        <p className="mt-1 text-ink-soft">Write riddles only the two of you would get. {partnerName} will guess yours in Emoji Riddles, and you will guess theirs. Answers stay hidden until the game.</p>
        <p className="mt-2 inline-flex rounded-full bg-petal px-3 py-1 text-sm font-bold text-rose-deep">You wrote {count} · {partnerName} wrote {theirs} · Our own needs 3 each</p>
      </header>

      <form onSubmit={add} className="rounded-3xl border border-linen bg-paper/80 p-4 shadow-soft">
        <label className="block text-sm font-bold" htmlFor="em-emojis">The emojis</label>
        <input id="em-emojis" value={emojis} onChange={(e) => setEmojis(e.target.value)} maxLength={40} placeholder="🍕🌍🛵" className="mt-1 w-full rounded-2xl border border-linen-deep bg-cream px-4 py-3 text-3xl tracking-widest focus:outline-none focus:ring-2 focus:ring-rose" />
        <div className="mt-2 space-y-1" aria-label="Emoji picker">
          {PALETTE.map((row, i) => (
            <div key={i} className="flex flex-wrap gap-1">
              {row.map((g) => (
                <button key={g} type="button" onClick={() => setEmojis((v) => (v.length < 36 ? v + g : v))} className="grid size-9 place-items-center rounded-xl bg-cream text-xl transition hover:bg-petal active:scale-90" aria-label={`Add ${g}`}>{g}</button>
              ))}
            </div>
          ))}
          <p className="text-xs text-ink-faint">Or use your keyboard&apos;s emoji picker (Windows: Win + .   Mac: Ctrl + Cmd + Space).</p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-bold" htmlFor="em-answer">The answer</label>
            <input id="em-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={50} placeholder="pizza delivery" className="mt-1 w-full rounded-2xl border border-linen-deep bg-cream px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-rose" />
          </div>
          <div>
            <label className="block text-sm font-bold" htmlFor="em-hint">A clue for the first hint <span className="font-normal text-ink-faint">(optional)</span></label>
            <input id="em-hint" value={hint} onChange={(e) => setHint(e.target.value)} maxLength={60} placeholder="something we ordered once" className="mt-1 w-full rounded-2xl border border-linen-deep bg-cream px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-rose" />
          </div>
        </div>
        {msg ? <p role="alert" className="mt-3 text-sm font-bold text-danger">{msg}</p> : null}
        <button type="submit" disabled={busy || !emojis.trim() || answer.trim().length < 2} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-rose px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-50">
          <Plus size={16} /> Add puzzle
        </button>
      </form>

      <h2 className="mb-2 mt-6 font-display text-xl font-semibold">Your puzzles</h2>
      {list === null ? <p className="text-sm text-ink-soft">Loading…</p> : count === 0 ? <p className="rounded-2xl border border-dashed border-linen-deep p-4 text-sm text-ink-soft">Nothing yet. Write three to unlock &quot;Our own&quot;.</p> : (
        <ul className="grid gap-2">
          <AnimatePresence initial={false}>
            {list.map((p) => (
              <motion.li key={p.id} layout={!reduceMotion} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24 }} className="flex items-center gap-3 rounded-2xl border border-linen bg-paper/80 px-4 py-3">
                <span className="shrink-0 text-2xl">{p.emojis}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.answer}</p>
                  {p.hint ? <p className="truncate text-xs text-ink-soft">Clue: {p.hint}</p> : null}
                </div>
                <button type="button" onClick={() => void remove(p.id)} aria-label={`Delete ${p.answer}`} className="grid size-9 place-items-center rounded-full text-ink-faint hover:bg-danger-soft hover:text-danger"><Trash2 size={16} /></button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
