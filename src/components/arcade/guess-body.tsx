"use client";

import { motion } from "framer-motion";
import { Check, Send, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { Face } from "@/components/arcade/face";
import type { GpLog, GpState } from "@/features/arcade/classics";
import { CHARACTERS, GROUPS, QUESTIONS, questionText } from "@/features/guess/characters";

const flipKey = (id: string) => `april-gp-flips-${id}`;

export function GuessBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<GpState>) {
  const s = match.state;
  const over = match.status !== "active";
  const iPicked = Boolean(s.picked?.[me.id]);
  const [mine, setMine] = useState<number | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const [guessing, setGuessing] = useState(false);
  const [text, setText] = useState("");
  const [open, setOpen] = useState<string | null>("Hair colour");

  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(flipKey(match.id));
    } catch {
      /* private mode: flips just don't persist */
    }
    if (raw) {
      const saved = raw;
      void Promise.resolve().then(() => setFlipped(new Set(JSON.parse(saved) as number[])));
    }
  }, [match.id]);
  const toggleFlip = (i: number) =>
    setFlipped((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      try {
        window.localStorage.setItem(flipKey(match.id), JSON.stringify([...next]));
      } catch {
        /* ignore */
      }
      return next;
    });

  useEffect(() => {
    if (!iPicked) return;
    let live = true;
    void supabase.rpc("gp_mine", { p_match: match.id }).then(({ data }) => live && typeof data === "number" && setMine(data));
    return () => {
      live = false;
    };
  }, [supabase, match.id, iPicked]);

  const myTurn = match.status === "active" && match.turn === me.id;
  const pendingForMe = s.phase === "play" && s.pending && myTurn;
  const canAct = s.phase === "play" && myTurn && !s.pending && !busy;
  const asked = new Set(s.log.filter((l): l is Extract<GpLog, { kind: "trait" }> => l.kind === "trait" && l.by === me.id).map((l) => l.trait));
  const pendingQ = pendingForMe ? s.log[s.log.length - 1] : null;
  const who = (id: string) => (id === me.id ? "You" : partner.displayName);

  /* ---------- choosing your person ---------- */
  if (match.status === "active" && s.phase === "pick") {
    return (
      <div className="flex w-full max-w-3xl flex-col items-center gap-3">
        <p className="text-sm text-cream/75">{iPicked ? `Locked in. Waiting for ${partner.displayName} to pick…` : "Pick the person they will have to guess. Keep it secret!"}</p>
        <div className="grid w-full grid-cols-4 gap-2 sm:grid-cols-6">
          {CHARACTERS.map((c) => {
            const sel = (iPicked ? mine : chosen) === c.id;
            return (
              <button key={c.id} type="button" disabled={iPicked} onClick={() => setChosen(c.id)} aria-label={c.name} aria-pressed={sel} className={`rounded-xl p-1 text-center ring-2 transition ${sel ? "bg-white/20 ring-sun" : "bg-white/5 ring-transparent hover:bg-white/10"}`}>
                <Face c={c} className="aspect-square w-full rounded-lg" />
                <span className="block pt-1 text-xs font-bold">{c.name}</span>
              </button>
            );
          })}
        </div>
        {!iPicked ? (
          <button type="button" disabled={chosen === null || busy} onClick={() => chosen !== null && void act("gp_pick", { p_person: chosen })} className="rounded-full bg-rose px-6 py-2.5 text-sm font-bold text-white hover:bg-rose-deep disabled:opacity-50">
            {chosen === null ? "Tap someone" : `That's my person: ${CHARACTERS[chosen].name}`}
          </button>
        ) : null}
      </div>
    );
  }

  /* ---------- the game ---------- */
  const guessThem = (id: number) => {
    setGuessing(false);
    void act("gp_guess", { p_person: id });
  };

  return (
    <div className="flex w-full max-w-5xl flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex-1">
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
          {CHARACTERS.map((c) => {
            const out = flipped.has(c.id) && !over;
            const real = s.reveal?.[partner.id] === c.id;
            const mineReveal = s.reveal?.[me.id] === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={over || busy}
                aria-label={`${c.name}${out ? ", crossed out" : ""}`}
                onClick={() => (guessing && canAct ? guessThem(c.id) : toggleFlip(c.id))}
                className={`relative rounded-xl p-1 text-center ring-2 transition ${guessing && canAct ? "bg-sun/20 ring-sun hover:bg-sun/40" : real || mineReveal ? "bg-white/20 ring-sun" : "bg-white/5 ring-transparent hover:bg-white/10"}`}
              >
                <motion.div animate={reduceMotion ? undefined : { opacity: out ? 0.25 : 1, scale: out ? 0.92 : 1 }} className={out ? "grayscale" : ""}>
                  <Face c={c} className="aspect-square w-full rounded-lg" />
                </motion.div>
                <span className="block pt-1 text-xs font-bold">{c.name}</span>
                {out ? <X className="absolute left-1/2 top-[38%] size-8 -translate-x-1/2 -translate-y-1/2 text-rose" aria-hidden="true" /> : null}
                {over && (real || mineReveal) ? <span className="absolute -top-1 left-1/2 -translate-x-1/2 rounded-full bg-sun px-2 text-[10px] font-bold text-[#241b36]">{real ? partner.displayName : "You"}</span> : null}
              </button>
            );
          })}
        </div>
        <p className="pt-2 text-center text-xs text-cream/60">{guessing ? "Tap the person you think it is." : "Tap a face to cross them out (only you see this)."}</p>
      </div>

      <div className="order-first flex w-full flex-col gap-3 lg:order-none lg:w-80">
        {mine !== null ? (
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2 ring-1 ring-white/10">
            <Face c={CHARACTERS[mine]} className="size-14 rounded-lg" />
            <p className="text-sm">
              <span className="text-cream/70">Your person is</span>
              <br />
              <span className="font-bold">{CHARACTERS[mine].name}</span>
            </p>
          </div>
        ) : null}

        <ul className="max-h-44 space-y-1 overflow-y-auto rounded-xl bg-white/5 p-2 text-sm ring-1 ring-white/10" aria-label="Questions so far">
          {s.log.length === 0 ? <li className="text-cream/60">No questions yet.</li> : null}
          {s.log.map((l, i) => (
            <li key={i} className="flex items-start justify-between gap-2">
              <span>
                <b>{who(l.by)}:</b>{" "}
                {l.kind === "trait" ? questionText(l.trait) : l.kind === "custom" ? l.text : `I think it's ${CHARACTERS[l.person].name}!`}
              </span>
              <span className={`shrink-0 font-bold ${(l.kind === "guess" ? l.right : l.yes) ? "text-[#8fd18f]" : "text-rose"}`}>
                {l.kind === "guess" ? (l.right ? "Right!" : "Wrong") : l.yes === null ? "…" : l.yes ? "Yes" : "No"}
              </span>
            </li>
          ))}
        </ul>

        {pendingQ && pendingQ.kind === "custom" ? (
          <div className="rounded-xl bg-sun/15 p-3 text-center ring-1 ring-sun/50">
            <p className="text-sm font-bold">{partner.displayName} asks: {pendingQ.text}</p>
            <p className="text-xs text-cream/70">Answer about your person, truthfully!</p>
            <div className="mt-2 flex justify-center gap-2">
              <button type="button" disabled={busy} onClick={() => void act("gp_answer", { p_yes: true })} className="inline-flex items-center gap-1 rounded-full bg-[#4f8f58] px-5 py-2 text-sm font-bold hover:brightness-110"><Check className="size-4" aria-hidden="true" /> Yes</button>
              <button type="button" disabled={busy} onClick={() => void act("gp_answer", { p_yes: false })} className="inline-flex items-center gap-1 rounded-full bg-[#a8474f] px-5 py-2 text-sm font-bold hover:brightness-110"><X className="size-4" aria-hidden="true" /> No</button>
            </div>
          </div>
        ) : null}

        {s.pending && !myTurn && match.status === "active" ? <p className="text-center text-sm text-cream/75">Waiting for {partner.displayName} to answer…</p> : null}

        {canAct ? (
          <div className="space-y-2 rounded-xl bg-white/5 p-2 ring-1 ring-white/10">
            <p className="px-1 text-sm font-bold">Your turn: ask one question, or make your guess</p>
            {GROUPS.map((g) => (
              <div key={g}>
                <button type="button" onClick={() => setOpen(open === g ? null : g)} aria-expanded={open === g} className="w-full rounded-lg bg-white/10 px-3 py-1.5 text-left text-sm font-bold hover:bg-white/15">
                  {g}
                </button>
                {open === g ? (
                  <div className="flex flex-wrap gap-1.5 pt-1.5">
                    {QUESTIONS.filter((q) => q.group === g).map((q) => (
                      <button key={q.key} type="button" disabled={asked.has(q.key)} onClick={() => void act("gp_ask", { p_trait: q.key })} className="rounded-full bg-rose/80 px-3 py-1 text-xs font-bold hover:bg-rose disabled:bg-white/10 disabled:text-cream/40 disabled:line-through">
                        {q.text.replace("Do they have ", "").replace("Do they wear ", "").replace("Is their hair ", "").replace("?", "")}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const t = text.trim();
                if (t.length < 3) return;
                setText("");
                void act("gp_ask_custom", { p_text: t });
              }}
            >
              <input value={text} maxLength={140} onChange={(e) => setText(e.target.value)} placeholder="Ask your own yes/no question…" aria-label="Your own question" className="min-w-0 flex-1 rounded-full bg-white/10 px-3 py-2 text-sm outline-none placeholder:text-cream/40 focus:bg-white/15" />
              <button type="submit" disabled={text.trim().length < 3} aria-label="Ask" className="grid size-9 shrink-0 place-items-center rounded-full bg-rose disabled:opacity-40"><Send className="size-4" aria-hidden="true" /></button>
            </form>
            <button type="button" onClick={() => setGuessing((g) => !g)} className={`w-full rounded-full px-4 py-2 text-sm font-bold ${guessing ? "bg-white/15" : "bg-sun text-[#241b36] hover:brightness-110"}`}>
              {guessing ? "Never mind" : "I know who it is!"}
            </button>
            {guessing ? <p className="text-center text-xs text-sun">A wrong guess loses the game.</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
