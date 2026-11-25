"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, BookHeart, Moon, SkipForward } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cardPrompt, DECK_BY_KEY, DECKS, GOODNIGHTS, STAMPS, type DeckKey, type StampKey } from "@/features/lamplight/cards";
import { lampErrorText, type JarCard, type LampRound, type LampState } from "@/features/lamplight/types";
import type { Person } from "@/features/room/types";
import { createClient } from "@/lib/supabase/client";

interface Props {
  me: Person;
  partner: Person;
  reduceMotion: boolean;
}

const POLL_MS = 2000;

/** The lamp is the only light. It dims a little with every card you read. */
function glow(cards: number) {
  return Math.max(0.35, 1 - cards * 0.1);
}

export function LampTable({ me, partner, reduceMotion }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [nightId, setNightId] = useState<string | null>(null);
  const [state, setState] = useState<LampState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [partnerWriting, setPartnerWriting] = useState(false);
  const [jar, setJar] = useState<JarCard[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [goodnight] = useState(() => GOODNIGHTS[Math.floor(Math.random() * GOODNIGHTS.length)]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const writingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roundRef = useRef<string | null>(null);

  const names: Record<string, string> = { [me.id]: me.displayName, [partner.id]: partner.displayName };

  // Lighting the lamp starts a night, or joins the one that's already going.
  useEffect(() => {
    let alive = true;
    void supabase.rpc("lamp_start").then(({ data, error: e }) => {
      if (!alive) return;
      if (e || typeof data !== "string") setError(lampErrorText(e?.message ?? ""));
      else setNightId(data);
    });
    return () => {
      alive = false;
    };
  }, [supabase]);

  const refresh = useCallback(async () => {
    if (!nightId) return;
    const { data } = await supabase.rpc("lamp_state", { p_night: nightId });
    if (data) {
      const s = data as LampState;
      // a new card means a fresh page for writing
      if (s.round?.id !== roundRef.current) {
        roundRef.current = s.round?.id ?? null;
        setBody("");
        setChoice(null);
        setPartnerWriting(false);
      }
      setState(s);
    }
  }, [supabase, nightId]);

  useEffect(() => {
    if (!nightId) return;
    const first = setTimeout(() => void refresh(), 0);
    const poll = setInterval(() => document.visibilityState === "visible" && void refresh(), POLL_MS);
    const channel = supabase
      .channel(`april-lamp:${nightId}`)
      .on("broadcast", { event: "kick" }, () => void refresh())
      .on("broadcast", { event: "writing" }, ({ payload }) => {
        if (payload?.by !== me.id) {
          setPartnerWriting(true);
          if (writingTimer.current) clearTimeout(writingTimer.current);
          writingTimer.current = setTimeout(() => setPartnerWriting(false), 4000);
        }
      })
      .subscribe();
    channelRef.current = channel;
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      if (writingTimer.current) clearTimeout(writingTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, nightId, refresh, me.id]);

  const kick = useCallback(() => void channelRef.current?.send({ type: "broadcast", event: "kick", payload: { by: me.id } }), [me.id]);

  const act = useCallback(
    async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
      setBusy(true);
      setError(null);
      const { error: e } = await fn();
      setBusy(false);
      if (e) setError(lampErrorText(e.message));
      else {
        await refresh();
        kick();
      }
    },
    [refresh, kick],
  );

  const deal = (deck: DeckKey) => act(async () => {
    setPicking(false);
    return supabase.rpc("lamp_deal", { p_night: nightId, p_deck: deck });
  });

  const typing = () => void channelRef.current?.send({ type: "broadcast", event: "writing", payload: { by: me.id } });

  const round = state?.round ?? null;
  const cards = state?.night.cards ?? 0;
  const closed = state?.night.status === "closed";
  const needsDeck = !closed && (!round || round.status !== "open") && (picking || !round || round.status === "skipped");

  const openJar = async () => {
    const { data } = await supabase.rpc("lamp_jar");
    setJar((data as JarCard[] | null) ?? []);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#1c1530] text-cream">
      {/* the lamp: a warm pool of light that dims as the night goes on */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-[2000ms]"
        style={{ opacity: glow(cards), backgroundImage: "radial-gradient(ellipse at 50% 18%, rgba(255,205,120,0.38) 0%, rgba(255,170,100,0.12) 38%, transparent 70%)" }}
      />
      <LampArt dim={glow(cards)} />

      <header className="relative z-10 flex items-center gap-2 px-3 pt-3 sm:px-5">
        <Link href="/play" className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20">
          <ArrowLeft size={15} aria-hidden="true" /> <span className="hidden sm:inline">Arcade</span><span className="sr-only sm:hidden">Back to the Arcade</span>
        </Link>
        <p className="ml-1 hidden font-display text-lg font-semibold sm:block">Lamplight</p>
        <span className="flex-1" />
        <button type="button" onClick={() => void openJar()} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20">
          <BookHeart size={15} aria-hidden="true" /> The jar
        </button>
        {!closed && state ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(() => supabase.rpc("lamp_end", { p_night: nightId }))}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20 disabled:opacity-60"
          >
            <Moon size={15} aria-hidden="true" /> Goodnight
          </button>
        ) : null}
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-8 pt-4">
        {error ? (
          <p role="alert" className="mb-3 rounded-full bg-rose-deep/80 px-4 py-1.5 text-sm font-bold">
            {error}
          </p>
        ) : null}

        {!state ? (
          <p className="text-cream/70">Lighting the lamp…</p>
        ) : closed ? (
          <GoodnightCard text={goodnight} state={state} meId={me.id} names={names} />
        ) : needsDeck ? (
          <DeckPicker cards={cards} partnerName={partner.displayName} onPick={(d) => void deal(d)} onCancel={round && round.status === "revealed" ? () => setPicking(false) : undefined} reduceMotion={reduceMotion} />
        ) : round ? (
          <Card
            key={round.id}
            round={round}
            meId={me.id}
            names={names}
            partnerName={partner.displayName}
            body={body}
            choice={choice}
            setBody={(v) => {
              setBody(v);
              typing();
            }}
            setChoice={setChoice}
            partnerWriting={partnerWriting}
            busy={busy}
            reduceMotion={reduceMotion}
            onSeal={() => void act(() => supabase.rpc("lamp_seal", { p_round: round.id, p_body: body, p_choice: choice }))}
            onSkip={() => void act(() => supabase.rpc("lamp_skip", { p_round: round.id }))}
            onStamp={(s) => void act(() => supabase.rpc("lamp_stamp", { p_round: round.id, p_stamp: s }))}
            onKeep={() => void act(() => supabase.rpc("lamp_keep", { p_round: round.id, p_keep: !round.kept }))}
            onNext={() => setPicking(true)}
          />
        ) : null}
      </main>

      <AnimatePresence>
        {jar ? (
          <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 flex flex-col bg-[#1c1530]/95" role="dialog" aria-label="The jar">
            <div className="flex items-center justify-between px-4 pt-4">
              <p className="font-display text-2xl font-semibold">The jar</p>
              <button type="button" onClick={() => setJar(null)} className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-4">
              {jar.length === 0 ? (
                <p className="mx-auto mt-10 max-w-sm text-center text-cream/70">Nothing in the jar yet. When a card is worth keeping, press “Keep it” and it will wait here for you.</p>
              ) : (
                <ul className="mx-auto grid max-w-2xl gap-3">
                  {jar.map((c) => {
                    const p = cardPrompt(c.deck, c.idx);
                    return (
                      <li key={c.id} className="rounded-xl bg-white/10 p-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-cream/60">{DECK_BY_KEY[c.deck].name}</p>
                        <p className="mt-1 font-display text-lg font-semibold">{p.q}</p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {[me.id, partner.id].map((id) => {
                            const a = c.answers[id];
                            const picked = p.options && a?.choice != null ? p.options[a.choice] : null;
                            return (
                              <div key={id} className="rounded-lg bg-black/20 px-3 py-2 text-sm">
                                <p className="text-xs font-bold text-sun">{id === me.id ? "You" : partner.displayName}</p>
                                {picked ? <p className="font-bold">{picked}</p> : null}
                                {a?.body ? <p>{a.body}</p> : null}
                                {c.stamps[id] ? <p className="mt-1 text-xs text-cream/70">{STAMPS.find((s) => s.key === c.stamps[id])?.label}</p> : null}
                              </div>
                            );
                          })}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function LampArt({ dim }: { dim: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 32" shapeRendering="crispEdges" className="pointer-events-none absolute right-10 top-16 z-0 hidden h-40 w-28 opacity-90 sm:block">
      <rect x="11" y="12" width="2" height="16" fill="#6b5a4a" />
      <rect x="8" y="28" width="8" height="2" fill="#4a3c33" />
      <polygon points="5,12 19,12 16,4 8,4" fill={dim > 0.6 ? "#f2c36b" : "#c79a56"} />
      <rect x="8" y="4" width="8" height="1" fill="#fff0c4" opacity={dim} />
    </svg>
  );
}

function DeckPicker({ cards, partnerName, onPick, onCancel, reduceMotion }: { cards: number; partnerName: string; onPick(d: DeckKey): void; onCancel?: () => void; reduceMotion: boolean }) {
  return (
    <div className="w-full max-w-2xl text-center">
      <p className="font-display text-2xl font-semibold">{cards === 0 ? "Light the lamp, pick a deck." : "Another card?"}</p>
      <p className="mt-1 text-sm text-cream/70">You answer in secret. Nothing shows until you and {partnerName} have both sealed.</p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {DECKS.map((d, i) => (
          <motion.li key={d.key} initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <button
              type="button"
              onClick={() => onPick(d.key)}
              className="group flex h-full w-full flex-col items-center gap-2 rounded-2xl p-4 text-center ring-2 ring-white/10 transition hover:-translate-y-1 hover:ring-sun"
              style={{ background: d.back[0], color: d.back[1] }}
            >
              <span className="font-display text-xl font-semibold">{d.name}</span>
              <span className="text-sm opacity-90">{d.blurb}</span>
            </button>
          </motion.li>
        ))}
      </ul>
      {onCancel ? (
        <button type="button" onClick={onCancel} className="mt-5 text-sm font-bold text-cream/70 underline-offset-2 hover:underline">
          Back to the card
        </button>
      ) : null}
    </div>
  );
}

function Card({
  round,
  meId,
  names,
  partnerName,
  body,
  choice,
  setBody,
  setChoice,
  partnerWriting,
  busy,
  reduceMotion,
  onSeal,
  onSkip,
  onStamp,
  onKeep,
  onNext,
}: {
  round: LampRound;
  meId: string;
  names: Record<string, string>;
  partnerName: string;
  body: string;
  choice: number | null;
  setBody(v: string): void;
  setChoice(v: number): void;
  partnerWriting: boolean;
  busy: boolean;
  reduceMotion: boolean;
  onSeal(): void;
  onSkip(): void;
  onStamp(s: StampKey): void;
  onKeep(): void;
  onNext(): void;
}) {
  const deck = DECK_BY_KEY[round.deck];
  const prompt = cardPrompt(round.deck, round.idx);
  const either = round.deck === "either";
  const revealed = round.status === "revealed";
  const partnerId = Object.keys(names).find((id) => id !== meId) ?? "";
  const canSeal = either ? choice !== null : body.trim().length > 0;
  const theirPick = prompt.options && round.theirs.choice != null ? prompt.options[round.theirs.choice] : null;
  const myPick = prompt.options && round.mine.choice != null ? prompt.options[round.mine.choice] : null;

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 40, rotate: -2 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ type: "spring", stiffness: 140, damping: 18 }}
      className="w-full max-w-xl rounded-3xl p-5 shadow-lift ring-1 ring-white/10 sm:p-7"
      style={{ background: "#fff4e3", color: "#2b2142" }}
      aria-label="Lamplight card"
    >
      <p className="text-center text-xs font-bold uppercase tracking-wider" style={{ color: deck.back[0] === "#3b2f63" ? "#8b6fc0" : deck.back[0] }}>
        {deck.name} · card {round.n}
      </p>
      <h2 className="mt-2 text-center font-display text-2xl font-semibold leading-snug sm:text-3xl">{prompt.q}</h2>

      {!revealed ? (
        <div className="mt-5">
          {round.mine.sealed ? (
            <div className="rounded-xl bg-[#2b2142]/10 px-4 py-4 text-center" role="status">
              <p className="font-bold">Sealed. 🔒</p>
              <p className="mt-0.5 text-sm opacity-75">{round.theirs.sealed ? "It's flipping over…" : `Waiting for ${partnerName}…`}</p>
            </div>
          ) : (
            <>
              {prompt.options ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {prompt.options.map((o, i) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setChoice(i)}
                      aria-pressed={choice === i}
                      className={`rounded-xl px-4 py-3 text-left text-base font-bold ring-2 transition ${choice === i ? "bg-[#2b2142] text-cream ring-[#2b2142]" : "bg-white/70 ring-[#2b2142]/15 hover:ring-[#2b2142]/50"}`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              ) : null}
              <label className="mt-3 block text-sm font-bold" htmlFor="lamp-answer">
                {either ? "Defend your pick (optional)" : "Your answer"}
              </label>
              <textarea
                id="lamp-answer"
                value={body}
                onChange={(e) => setBody(e.target.value.slice(0, 400))}
                rows={either ? 2 : 4}
                placeholder={either ? "Why?" : "Write it however it comes out…"}
                className="mt-1 w-full resize-none rounded-xl bg-white px-3 py-2.5 text-base text-[#2b2142] ring-2 ring-[#2b2142]/15 focus:outline-none focus:ring-[#2b2142]/60"
              />
              <div className="mt-3 flex items-center gap-2">
                <button type="button" disabled={busy || !canSeal} onClick={onSeal} className="rounded-full bg-[#2b2142] px-5 py-2.5 text-sm font-bold text-cream hover:bg-[#3b2f63] disabled:cursor-not-allowed disabled:opacity-50">
                  Seal my answer
                </button>
                <button type="button" disabled={busy} onClick={onSkip} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-bold opacity-70 hover:opacity-100">
                  <SkipForward size={15} aria-hidden="true" /> Skip this card
                </button>
              </div>
            </>
          )}
          <p className="mt-3 min-h-5 text-center text-sm opacity-70" aria-live="polite">
            {round.theirs.sealed ? `${partnerName} has sealed theirs.` : partnerWriting ? `${partnerName} is writing…` : ""}
          </p>
          {round.mine.sealed ? (
            <div className="text-center">
              <button type="button" disabled={busy} onClick={onSkip} className="text-sm font-bold opacity-60 underline-offset-2 hover:underline">
                Skip this card instead
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <motion.div initial={reduceMotion ? false : { rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 0.5 }} className="mt-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { id: meId, pick: myPick, text: round.mine.body },
              { id: partnerId, pick: theirPick, text: round.theirs.body },
            ].map((a) => (
              <div key={a.id} className="rounded-xl bg-white px-4 py-3 ring-1 ring-[#2b2142]/10">
                <p className="text-xs font-bold uppercase tracking-wide opacity-60">{a.id === meId ? "You" : names[a.id]}</p>
                {a.pick ? <p className="mt-1 text-lg font-bold">{a.pick}</p> : null}
                {a.text ? <p className="mt-1 whitespace-pre-wrap break-words text-base">{a.text}</p> : null}
                {!a.pick && !a.text ? <p className="mt-1 text-sm italic opacity-60">(no words)</p> : null}
                {round.stamps[a.id] ? <p className="mt-2 inline-block rounded-full bg-[#2b2142]/10 px-2.5 py-0.5 text-xs font-bold">{STAMPS.find((s) => s.key === round.stamps[a.id])?.label}</p> : null}
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-sm font-bold opacity-70">How did that land?</p>
          <div className="mt-1.5 flex flex-wrap justify-center gap-2">
            {STAMPS.map((s) => (
              <button
                key={s.key}
                type="button"
                disabled={busy}
                aria-pressed={round.stamps[meId] === s.key}
                onClick={() => onStamp(s.key)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-bold ring-2 transition ${round.stamps[meId] === s.key ? "bg-[#2b2142] text-cream ring-[#2b2142]" : "bg-white/70 ring-[#2b2142]/20 hover:ring-[#2b2142]/60"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button type="button" disabled={busy} onClick={onKeep} aria-pressed={round.kept} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-bold ring-2 ${round.kept ? "bg-rose text-white ring-rose" : "ring-[#2b2142]/30 hover:ring-[#2b2142]"}`}>
              <BookHeart size={15} aria-hidden="true" /> {round.kept ? "In the jar" : "Keep it"}
            </button>
            <button type="button" onClick={onNext} className="rounded-full bg-[#2b2142] px-5 py-2.5 text-sm font-bold text-cream hover:bg-[#3b2f63]">
              Next card
            </button>
          </div>
        </motion.div>
      )}
    </motion.section>
  );
}

function GoodnightCard({ text, state, meId, names }: { text: string; state: LampState; meId: string; names: Record<string, string> }) {
  const mine = state.night.xp[meId];
  const partnerId = Object.keys(names).find((id) => id !== meId) ?? "";
  return (
    <div className="w-full max-w-md rounded-3xl bg-[#2b2142] p-7 text-center ring-1 ring-white/15">
      <Moon className="mx-auto text-sun" size={28} aria-hidden="true" />
      <p className="mt-3 font-display text-2xl font-semibold">{text}</p>
      <p className="mt-2 text-sm text-cream/70">{state.night.cards} {state.night.cards === 1 ? "card" : "cards"} read together tonight.</p>
      {mine && mine.got > 0 ? <p className="mt-2 text-sm font-bold text-sun">+{mine.got} XP for your Home ({mine.night}/{mine.cap} tonight)</p> : null}
      {state.night.xp[partnerId] && !mine ? null : null}
      <Link href="/play" className="mt-5 inline-block rounded-full bg-rose px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-deep">
        Back to the Arcade
      </Link>
    </div>
  );
}
