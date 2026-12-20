"use client";

import { BookOpen, Flag, Heart, Sparkles, Lightbulb, MessageCircleQuestion, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CodebookSheet } from "@/components/arcade/codebook-sheet";
import { LampShape, ShipSprite } from "@/components/arcade/harbor-art";
import type { BodyProps } from "@/components/arcade/sea-body";
import { useServerClock } from "@/components/arcade/use-server-clock";
import type { HlState, HlView } from "@/features/arcade/classics";
import { DOCK_NAMES, KIND_NAMES, MOD_NAMES, STEP_MS, beatOf, lampOf, meaningLabel, lampsFor, litFlash, nightNotes, revealText } from "@/features/arcade/harbor";
import { setQuiet } from "@/features/arcade/quiet";
import { buzz, sfx } from "@/features/arcade/sfx";

const SEA = "linear-gradient(180deg, #243a5e 0%, #2f5a85 46%, #1d4468 46.5%, #16324f 100%)";

export function HarborBody({ match, me, partner, busy, act, supabase, reduceMotion }: BodyProps<HlState>) {
  const s = match.state;
  const over = match.status !== "active";
  const iWatch = s.watcher === me.id;
  const roleName = iWatch ? "Watcher" : "Pilot";
  const serverNow = useServerClock(supabase);
  const [clock, setClock] = useState(0);
  const [view, setView] = useState<HlView | null>(null);
  const [book, setBook] = useState(false);
  const [queued, setQueued] = useState<{ ship: number; seq: string }>({ ship: -1, seq: "" });
  const [lev, setLev] = useState<{ ship: number; buoy: boolean; bell: boolean }>({ ship: -1, buoy: false, bell: false });
  const [playing, setPlaying] = useState<{ key: string; lit: number }>({ key: "", lit: -1 });
  const ticking = useRef(0);
  const lastLit = useRef(-1);
  const playStart = useRef<{ key: string; at: number; seq: string } | null>(null);

  const sea = s.phase === "sea" && !over;
  const silent = s.mod === "silent" && !over;
  const mod = s.mod ?? "none";
  const beat = beatOf(s.beat);
  const queue = queued.ship === s.ship ? queued.seq : "";
  const levers = lev.ship === s.ship ? lev : { ship: s.ship, buoy: false, bell: false };
  const lamps = lampsFor(s.palette);

  // The game is played in silence apart from the huddle, so the chat button steps aside while ships are at sea.
  // On a Silent Night it steps aside for the huddle too.
  useEffect(() => {
    setQuiet(sea || silent);
    return () => setQuiet(false);
  }, [sea, silent]);

  // A steady clock lined up with the server's.
  useEffect(() => {
    const t = setInterval(() => setClock(serverNow()), 100);
    return () => clearInterval(t);
  }, [serverNow]);

  // The Watcher's telescope.
  const shipKey = `${s.ship}:${s.phase}`;
  useEffect(() => {
    if (!iWatch || s.phase !== "sea") return;
    let alive = true;
    void supabase.rpc("hl_view", { p_match: match.id }).then(({ data }) => {
      if (alive && data) setView(data as HlView);
    });
    return () => {
      alive = false;
    };
  }, [supabase, match.id, iWatch, shipKey, s.phase]);

  // Move the night along: ships that run out of time, reveals that are over. Either screen may do it.
  useEffect(() => {
    if (!sea) return;
    const t = setInterval(() => {
      const n = serverNow();
      const due = s.reveal === null ? n >= s.deadline + 150 : n >= s.reveal_until + 150;
      if (due && Date.now() - ticking.current > 900) {
        ticking.current = Date.now();
        void supabase.rpc("hl_tick", { p_match: match.id }).then(() => undefined);
      }
    }, 300);
    return () => clearInterval(t);
  }, [sea, s.reveal, s.deadline, s.reveal_until, serverNow, supabase, match.id]);

  // Show the lamp flashing, starting when this screen first sees the signal (so no flash is ever missed).
  const sigKey = s.signal ? `${s.ship}:${s.signal.n}` : "";
  const sigSeq = s.signal?.seq ?? "";
  useEffect(() => {
    if (!sigKey) {
      playStart.current = null;
      return;
    }
    playStart.current = { key: sigKey, at: Date.now(), seq: sigSeq };
    lastLit.current = -1;
    const t = setInterval(() => {
      const p = playStart.current;
      if (!p) return;
      const lit = litFlash(Date.now() - p.at, p.seq.length);
      setPlaying({ key: p.key, lit });
      if (lit !== lastLit.current) {
        lastLit.current = lit;
        if (lit >= 0) sfx.lamp(lampOf(p.seq[lit]).freq);
      }
      if (Date.now() - p.at > p.seq.length * STEP_MS + 200) clearInterval(t);
    }, 50);
    return () => clearInterval(t);
  }, [sigKey, sigSeq]);

  // A little sound and buzz when a ship is settled.
  const revealKey = s.reveal ? `${s.reveal.ship}:${s.reveal.ok}` : "";
  useEffect(() => {
    if (!s.reveal) return;
    if (s.reveal.ok) sfx.horn();
    else {
      sfx.fog();
      if (!reduceMotion) buzz(80);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey]);

  const lampBusy = s.signal !== null && clock > 0 && clock < s.lamp_until;
  const secsLeft = Math.max(0, Math.ceil((s.deadline - clock) / 1000));
  const total = s.secs * 1000;
  const progress = clock === 0 || s.ship < 0 ? 0 : Math.min(1, Math.max(0, (clock - s.ship_at) / total));
  const inView = clock >= s.ship_at && s.reveal === null;
  const lit = playing.key === sigKey && sigKey !== "" ? playing.lit : -1;

  const addFlash = (l: string) => {
    if (!iWatch || !inView || queue.length >= 3) return;
    setQueued({ ship: s.ship, seq: queue + l });
  };
  const send = async () => {
    if (!queue || !inView) return;
    await act("hl_signal", { p_seq: queue });
    setQueued({ ship: s.ship, seq: "" });
  };
  const pick = (kind: number) => {
    if (iWatch || !inView || lampBusy || busy) return;
    void act("hl_act", { p_ship: s.ship, p_kind: kind, p_buoy: levers.buoy, p_bell: levers.bell });
  };

  const stats = (
    <div className="flex w-full items-center justify-between text-sm text-cream/85">
      <span className="font-bold">
        Night {s.night} · ship {Math.min(s.ship + 1, s.ships)} of {s.ships}
      </span>
      <span>
        Docked {s.correct}{mod === "trust" ? ` · ♥ ${s.hearts ?? 0}` : ""}
      </span>
      <button type="button" onClick={() => setBook(true)} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/20">
        <BookOpen className="size-3.5" aria-hidden="true" /> Codebook
      </button>
    </div>
  );

  let content: React.ReactNode;

  if (over) {
    const ok = Boolean(s.ok);
    content = (
      <div className="flex w-full flex-col gap-3">
        <div className="rounded-2xl bg-black/25 p-4 text-center">
          <p className="font-display text-2xl font-bold">{ok ? `Night ${s.night} cleared` : `Night ${s.night}: the fog won`}</p>
          <p className="mt-1 text-sm text-cream/80">
            {s.correct} of {s.ships} ships docked correctly.{s.brevity ? " And short signals: a Brevity badge for you." : ""}
          </p>
          {!ok ? <p className="mt-1 text-xs text-cream/60">Six of eight clears a night. The next try is the same night.</p> : null}
        </div>
        {s.dawn ? (
          <div className="rounded-2xl bg-[#f3e6c8] p-3 text-sm text-[#3b2c30]" aria-label="Dawn">
            <p className="font-display text-base font-bold">Dawn</p>
            {beat ? <p className="text-xs italic opacity-80">{beat.dawn}</p> : null}
            <ul className="mt-1 space-y-1 text-xs">
              <li>
                {s.dawn.home} of {s.dawn.ships} ships home · longest run {s.dawn.best_streak}
                {s.dawn.hearts !== null && s.dawn.hearts !== undefined ? ` · ${s.dawn.hearts} of 3 hearts left` : ""}
              </li>
              {s.dawn.saved ? (
                <li className="flex items-center gap-1">
                  The signal that saved the night: {s.dawn.saved.signal.split("").map((ch, i) => <LampShape key={i} lamp={lampOf(ch)} size={14} />)} ({meaningLabel(s.dawn.saved.meaning)}, {s.dawn.saved.n} {s.dawn.saved.n === 1 ? "time" : "times"})
                </li>
              ) : null}
              {s.dawn.confused ? (
                <li className="flex items-center gap-1">
                  The one that got mixed up: {s.dawn.confused.signal.split("").map((ch, i) => <LampShape key={i} lamp={lampOf(ch)} size={14} />)} (it meant {meaningLabel(s.dawn.confused.meaning)})
                </li>
              ) : null}
              {s.dawn.passenger ? (
                <li className="flex items-center gap-1 font-bold">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  {s.dawn.passenger.ok ? `${s.dawn.passenger.name} sent a keepsake to your Scrapbook: ${s.dawn.passenger.gift}.` : `${s.dawn.passenger.name} did not make it home this time.`}
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
        <ul className="flex flex-col gap-1.5">
          {s.log.map((l) => (
            <li key={l.i} className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-1.5 text-sm">
              <span className={`size-2.5 shrink-0 rounded-full ${l.ok ? "bg-[#6fcf97]" : "bg-[#e2574c]"}`} aria-label={l.ok ? "docked" : "missed"} />
              <span className="flex shrink-0 gap-0.5">{l.signal ? l.signal.split("").map((ch, i) => <LampShape key={i} lamp={lampOf(ch)} size={16} />) : <span className="text-xs opacity-60">no signal</span>}</span>
              <span className="truncate">{l.meaning === "ghost" ? "Ghost ship" : KIND_NAMES[Number(l.meaning.slice(1, 2))]}{l.meaning.includes(":oil") ? ", low on oil" : l.meaning.includes(":water") ? ", taking water" : ""}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setBook(true)} className="mx-auto inline-flex items-center gap-2 rounded-full bg-sun px-5 py-2.5 text-sm font-bold text-ink hover:brightness-105">
          <BookOpen className="size-4" aria-hidden="true" /> Open our Codebook
        </button>
      </div>
    );
  } else if (s.phase === "huddle") {
    const iReady = Boolean(s.ready[me.id]);
    const theyReady = Boolean(s.ready[partner.id]);
    content = (
      <div className="flex w-full flex-col gap-3">
        <div className="rounded-2xl bg-black/25 p-4">
          <p className="font-display text-xl font-bold">Night {s.night}{mod !== "none" ? <span className="ml-2 rounded-full bg-sun px-2 py-0.5 align-middle text-[0.65rem] font-bold uppercase tracking-wider text-ink">{beat ? beat.title : MOD_NAMES[mod]}</span> : null}</p>
          {beat ? <p className="mt-1 text-sm italic text-cream/85">{beat.open}</p> : null}
          <p className="mt-1 text-sm text-cream/85">
            You are the <strong>{roleName}</strong>. {iWatch ? "You see the sea and work the lamp. You can't talk once the ships come." : "You run the harbour. You only see the lamp. You can't talk once the ships come."}
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-cream/80">
            {nightNotes({ ...s, mod }).map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-cream/60">{silent ? "No chat tonight. Open the Codebook, remember, and trust each other." : "Talk it over now. Agree what the lamp will say. The chat button is here for the huddle only."}</p>
        </div>
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-cream/60">Tonight&apos;s boats</p>
          <ul className="grid grid-cols-3 gap-2">
            {Array.from({ length: s.kinds }, (_, k) => (
              <li key={k} className="flex flex-col items-center rounded-xl bg-black/20 p-2">
                <ShipSprite kind={k} size={64} label={KIND_NAMES[k]} />
                <span className="mt-1 text-center text-[0.7rem] leading-tight">{KIND_NAMES[k]}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center justify-center gap-2" aria-label="Lamps">
          {lamps.map((l) => (
            <span key={l.letter} className="flex flex-col items-center text-[0.7rem]">
              <LampShape lamp={l} size={30} />
              {l.name}
            </span>
          ))}
        </div>
        <div className="flex flex-col items-center gap-2">
          <button type="button" disabled={iReady || busy} onClick={() => void act("hl_ready", {})} className="rounded-full bg-rose px-6 py-2.5 font-bold text-white hover:bg-rose-deep disabled:opacity-60">
            {iReady ? (theyReady ? "Starting…" : `Waiting for ${partner.displayName}…`) : "Ready for the fog"}
          </button>
          <button type="button" onClick={() => setBook(true)} className="inline-flex items-center gap-1 text-xs font-bold text-cream/75 underline-offset-2 hover:underline">
            <BookOpen className="size-3.5" aria-hidden="true" /> Open our Codebook
          </button>
        </div>
      </div>
    );
  } else {
    // at sea
    const shipKind = view?.kind;
    const reveal = s.reveal;
    const bar = (
      <div className="h-2 w-full overflow-hidden rounded-full bg-black/30" role="progressbar" aria-label="Time before the ship reaches the harbour" aria-valuemin={0} aria-valuemax={s.secs} aria-valuenow={secsLeft}>
        <div className="h-full rounded-full" style={{ width: `${(1 - progress) * 100}%`, background: progress > 0.75 ? "#e2574c" : "#f2c36b", transition: "width 120ms linear" }} />
      </div>
    );
    content = (
      <div className="flex w-full flex-col gap-3">
        {bar}
        {iWatch ? (
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl ring-2 ring-white/10" style={{ background: SEA }} aria-label="Your telescope">
            <div className="absolute inset-0" style={{ background: "#cfd8e8", opacity: 0.08 + 0.45 * progress }} />
            {inView && shipKind !== undefined ? (
              <div className="absolute bottom-[14%]" style={{ left: `${6 + 58 * progress}%`, transition: "left 120ms linear" }}>
                <ShipSprite kind={shipKind} size={110} ghost={Boolean(view?.ghost)} trouble={view?.trouble ?? 0} label={view?.ghost ? "a ghost ship" : KIND_NAMES[shipKind]} />
              </div>
            ) : null}
            {clock > 0 && clock < s.ship_at ? <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm font-bold text-cream/80">Something in the fog…</p> : null}
            <p className="absolute left-3 top-2 text-xs font-bold text-cream/70">The sea</p>
            {inView && view?.passenger ? (
              <p className="absolute right-3 top-2 inline-flex items-center gap-1 rounded-full bg-sun px-2 py-0.5 text-xs font-bold text-ink">
                <Sparkles className="size-3" aria-hidden="true" /> {view.passenger.name} is aboard
              </p>
            ) : null}
          </div>
        ) : (
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl ring-2 ring-white/10" style={{ background: "linear-gradient(180deg, #1a2744 0%, #243a5e 100%)" }} aria-label="The lamp across the bay">
            <div className="absolute inset-0 grid place-items-center">
              <div className="flex gap-3">
                {Array.from({ length: Math.max(1, s.signal?.seq.length ?? 3) }, (_, i) => {
                  const ch = s.signal?.seq[i];
                  const l = ch ? lampOf(ch) : null;
                  return <span key={i}>{l ? <LampShape lamp={l} size={lit === i ? 64 : 46} lit={lit === i || (lit === -1 && !lampBusy)} /> : <span className="block size-11 rounded-full bg-white/10" />}</span>;
                })}
              </div>
            </div>
            <p className="absolute left-3 top-2 text-xs font-bold text-cream/70">The Watcher&apos;s lamp</p>
            {!s.signal ? <p className="absolute inset-x-0 bottom-3 text-center text-xs text-cream/70">{s.again ? "You asked them to send it again…" : "Waiting for a signal…"}</p> : null}
            {lampBusy ? <p className="absolute inset-x-0 bottom-3 text-center text-xs text-cream/70">The lamp is flashing…</p> : null}
          </div>
        )}

        {reveal ? (
          <div className={`rounded-2xl p-3 text-center ${reveal.ok ? "bg-[#245a3c]" : "bg-[#6a2a30]"}`} role="status">
            <div className="flex items-center justify-center gap-3">
              <ShipSprite kind={reveal.kind} size={64} ghost={reveal.ghost} trouble={reveal.trouble} label={KIND_NAMES[reveal.kind]} />
              <div className="text-left">
                <p className="text-sm font-bold">{revealText(reveal)}</p>
                {reveal.passenger ? <p className="text-xs font-bold text-sun">{reveal.ok ? `${reveal.passenger.name} waves from the deck.` : `${reveal.passenger.name} was on board…`}</p> : null}
                <p className="mt-1 flex items-center gap-1 text-xs opacity-80">
                  {reveal.signal ? (
                    <>
                      Signal: {reveal.signal.split("").map((ch, i) => <LampShape key={i} lamp={lampOf(ch)} size={16} />)}
                    </>
                  ) : (
                    "No signal was sent."
                  )}
                </p>
              </div>
            </div>
          </div>
        ) : iWatch ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-black/25 p-3">
            {s.again ? <p className="flex items-center gap-1 text-sm font-bold text-sun"><MessageCircleQuestion className="size-4" aria-hidden="true" /> {partner.displayName} asks for it again</p> : null}
            <div className="flex items-center justify-center gap-2" aria-label="Flashes to send">
              {[0, 1, 2].map((i) => {
                const ch = queue[i];
                return ch ? <LampShape key={i} lamp={lampOf(ch)} size={40} /> : <span key={i} className="block size-10 rounded-full border-2 border-dashed border-white/25" />;
              })}
            </div>
            <div className="flex items-center justify-center gap-2">
              {lamps.map((l) => (
                <button key={l.letter} type="button" disabled={!inView || queue.length >= 3} onClick={() => addFlash(l.letter)} aria-label={`Add a ${l.name} flash`} className="grid size-14 place-items-center rounded-2xl bg-white/10 hover:bg-white/20 disabled:opacity-40">
                  <LampShape lamp={l} size={34} />
                </button>
              ))}
            </div>
            <div className="flex justify-center gap-2">
              <button type="button" disabled={!queue} onClick={() => setQueued({ ship: s.ship, seq: "" })} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20 disabled:opacity-40">
                <Trash2 className="size-4" aria-hidden="true" /> Clear
              </button>
              <button type="button" disabled={!queue || !inView || busy} onClick={() => void send()} className="inline-flex items-center gap-1 rounded-full bg-sun px-5 py-2 text-sm font-bold text-ink hover:brightness-105 disabled:opacity-40">
                <Send className="size-4" aria-hidden="true" /> Flash it
              </button>
            </div>
            {s.signal ? (
              <p className="flex items-center justify-center gap-1 text-xs text-cream/70">
                Last sent: {s.signal.seq.split("").map((ch, i) => <LampShape key={i} lamp={lampOf(ch)} size={14} />)}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-2xl bg-black/25 p-3">
            <p className="text-xs font-bold uppercase tracking-wider text-cream/60">The harbour</p>
            <ul className="grid grid-cols-3 gap-2">
              {s.dock_order.map((k) => (
                <li key={k}>
                  <button type="button" disabled={!inView || lampBusy || busy} onClick={() => pick(k)} aria-label={`Send the ship to the ${DOCK_NAMES[k]}`} className="flex w-full flex-col items-center rounded-xl bg-[#2c4a6e] p-2 ring-1 ring-white/10 hover:bg-[#35567c] disabled:opacity-50">
                    <ShipSprite kind={k} size={64} label={KIND_NAMES[k]} />
                    <span className="mt-1 text-[0.65rem] leading-tight">{DOCK_NAMES[k]}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {s.trouble ? (
                <>
                  <button type="button" aria-pressed={levers.buoy} onClick={() => setLev({ ship: s.ship, buoy: !levers.buoy, bell: levers.bell })} className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold ${levers.buoy ? "bg-[#f2c36b] text-ink" : "bg-white/10 hover:bg-white/20"}`}>
                    <Lightbulb className="size-4" aria-hidden="true" /> Buoy
                  </button>
                  <button type="button" aria-pressed={levers.bell} onClick={() => setLev({ ship: s.ship, buoy: levers.buoy, bell: !levers.bell })} className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold ${levers.bell ? "bg-[#4fa3e0] text-ink" : "bg-white/10 hover:bg-white/20"}`}>
                    Bell
                  </button>
                </>
              ) : null}
              {s.ghosts ? (
                <button type="button" disabled={!inView || lampBusy || busy} onClick={() => pick(-1)} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold hover:bg-white/20 disabled:opacity-50">
                  <Flag className="size-4" aria-hidden="true" /> Wave off
                </button>
              ) : null}
              <button type="button" disabled={!inView || busy || (mod === "trust" ? (s.hearts ?? 0) <= 0 : (s.again_used ?? 0) >= 2)} onClick={() => void act("hl_again", {})} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold hover:bg-white/20 disabled:opacity-50">
                {mod === "trust" ? <Heart className="size-4" aria-hidden="true" /> : <MessageCircleQuestion className="size-4" aria-hidden="true" />} {mod === "trust" ? `Again? (${s.hearts ?? 0} left)` : "Again? (−2s)"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      {s.phase !== "huddle" || over ? stats : null}
      {content}
      {book ? <CodebookSheet supabase={supabase} onClose={() => setBook(false)} /> : null}
    </div>
  );
}

