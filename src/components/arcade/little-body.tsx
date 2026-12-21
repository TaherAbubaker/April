"use client";

import { Check, Sparkles } from "lucide-react";
import { useState } from "react";
import { LittleObject } from "@/components/arcade/little-art";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { LtState } from "@/features/arcade/classics";
import { objectName } from "@/features/arcade/little-things";

/** Little Things: pick a small thing for each theme, in secret, then see what the other picked. */
export function LittleBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<LtState>) {
  const s = match.state;
  const over = match.status !== "active";
  const theme = s.themes[Math.min(s.round, s.themes.length - 1)];

  if (s.phase === "done" || over) {
    return (
      <div className="flex w-full max-w-xl flex-col items-center gap-3 pb-6 text-center">
        <p className="font-display text-2xl font-bold">Six little things</p>
        <p className="text-sm text-cream/80">
          {s.same > 0 ? `You picked the very same thing ${s.same} ${s.same === 1 ? "time" : "times"}.` : "You never once picked the same thing. That is its own kind of match."} All six are on the Little Things shelf in the Museum.
        </p>
      </div>
    );
  }

  if (s.phase === "reveal" && s.reveal) {
    const mine = s.reveal.picks[me.id];
    const theirs = s.reveal.picks[partner.id];
    const last = s.round >= s.rounds - 1;
    const iReady = Boolean(s.ready?.[me.id]);
    return (
      <div className="flex w-full max-w-xl flex-col gap-3 pb-6">
        <p className="text-center font-display text-xl font-bold">{s.reveal.text}</p>
        {s.reveal.same ? (
          <p className={`mx-auto inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-sm font-bold text-ink ${reduceMotion ? "" : "animate-pulse"}`}>
            <Sparkles className="size-4" aria-hidden="true" /> The very same thing!
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          {[
            { who: "You", p: mine },
            { who: partner.displayName, p: theirs },
          ].map(({ who, p }) => (
            <div key={who} className="flex flex-col items-center gap-2 rounded-2xl bg-black/25 p-3 ring-1 ring-white/10">
              <p className="text-xs font-bold uppercase tracking-wider text-sun">{who}</p>
              {p ? <LittleObject obj={p.obj} size={96} /> : null}
              <p className="font-bold">{p ? objectName(p.obj) : ""}</p>
              {p?.why ? <p className="text-center text-sm italic text-cream/85">“{p.why}”</p> : null}
            </div>
          ))}
        </div>
        <button type="button" disabled={busy || iReady} onClick={() => void act("lt_next", {})} className="mx-auto rounded-full bg-sun px-5 py-2 font-bold text-ink disabled:opacity-60">
          {iReady ? `Waiting for ${partner.displayName}…` : last ? "Finish" : "Next round"}
        </button>
      </div>
    );
  }

  // keyed by round so every round starts with a clean slate
  return <PickPhase key={s.round} s={s} theme={theme} me={me} partner={partner} busy={busy} act={act} />;
}

function PickPhase({ s, theme, me, partner, busy, act }: { s: LtState; theme: LtState["themes"][number]; me: BodyProps<LtState>["me"]; partner: BodyProps<LtState>["partner"]; busy: boolean; act: BodyProps<LtState>["act"] }) {
  const [sel, setSel] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const iPicked = Boolean(s.picked?.[me.id]);
  const theyPicked = Boolean(s.picked?.[partner.id]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6">
      <p className="text-center font-display text-2xl font-bold">{theme.text}</p>
      <ul className="grid grid-cols-4 gap-2" aria-label="Pick one little thing">
        {theme.opts.map((o) => {
          const on = (iPicked ? false : sel === o);
          return (
            <li key={o}>
              <button
                type="button"
                disabled={iPicked || busy}
                aria-pressed={on}
                onClick={() => setSel(o)}
                className={`flex w-full flex-col items-center gap-1 rounded-xl p-1.5 text-xs ring-2 transition ${on ? "bg-white/20 ring-sun" : "bg-black/20 ring-transparent hover:bg-white/10"} disabled:opacity-60`}
              >
                <LittleObject obj={o} size={56} />
                <span className="font-bold">{objectName(o)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {iPicked ? (
        <p className="flex items-center justify-center gap-1.5 text-sm text-cream/80">
          <Check className="size-4 text-sun" aria-hidden="true" /> Locked in. Waiting for {partner.displayName}…
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <label className="text-xs text-cream/70" htmlFor="lt-why">
            Say why, if you like (optional)
          </label>
          <input id="lt-why" value={why} maxLength={60} onChange={(e) => setWhy(e.target.value)} placeholder="a few words…" className="rounded-xl bg-black/30 px-3 py-2 text-sm text-cream placeholder:text-cream/40" />
          <button type="button" disabled={!sel || busy} onClick={() => sel && void act("lt_pick", { p_obj: sel, p_why: why })} className="mx-auto rounded-full bg-sun px-5 py-2 font-bold text-ink disabled:opacity-50">
            Lock it in
          </button>
        </div>
      )}
      {!iPicked && theyPicked ? <p className="text-center text-xs text-cream/60">{partner.displayName} has already chosen.</p> : null}
    </div>
  );
}
