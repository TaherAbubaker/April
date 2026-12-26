"use client";

import { Heart, Smile, Sparkles, Swords, Brain } from "lucide-react";
import { useEffect } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { OdState } from "@/features/arcade/classics";
import encounters from "@/features/arcade/oddments/encounters.json";
import { OD_ENDINGS } from "@/features/arcade/oddments/endings";
import { sfx } from "@/features/arcade/sfx";

/** The Land of Oddments. Secret picks, a server roll, and a story that answers back. */

type Enc = (typeof encounters)[number];
const BY_ID = new Map<string, Enc>(encounters.map((e) => [e.id, e]));
const REALMS = ["Custard Hills", "Sockwood", "Teacup Sea", "Moth Moon", "Kettle Keep"];
const PICKS = [
  { key: "brave", label: "Brave", note: "Stand firm", Icon: Swords },
  { key: "clever", label: "Clever", note: "Think it through", Icon: Brain },
  { key: "silly", label: "Silly", note: "Make them laugh", Icon: Smile },
] as const;
const TIER_WORD = { great: "Great!", ok: "Not bad", oops: "Oops" } as const;

export function OddmentsBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<OdState>) {
  const s = match.state;
  const done = match.status !== "active";
  const last = s.last;
  useEffect(() => {
    if (!last) return;
    const mine = last.tiers[me.id];
    (mine === "oops" ? sfx.miss : sfx.sparkle)();
  }, [last, me.id]);

  const enc = BY_ID.get(s.order[Math.min(s.round, 10) - 1]);
  const prev = last ? BY_ID.get(last.enc) : null;
  const myPick = null as string | null;
  const iVoted = s.voted[me.id];
  const theyVoted = s.voted[partner.id];
  const ending = s.ending ? OD_ENDINGS[s.ending] : null;
  const winnerName = match.winner ? (match.winner === me.id ? me.displayName : partner.displayName) : null;
  const realm = enc ? REALMS[enc.realm] : "";
  void myPick;

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pb-6" data-noshot>
      <div className="flex items-center justify-between text-xs text-cream/70">
        <span>{done ? "The end" : `${realm} · meeting ${Math.min(s.round, 10)} of 10`}</span>
        {s.mode === "coop" ? (
          <span className="flex items-center gap-1" aria-label={`${s.hearts} hearts`}>
            {Array.from({ length: 6 }, (_, i) => <Heart key={i} size={14} className={i < s.hearts ? "fill-rose-400 text-rose-400" : "text-white/30"} />)}
            <Sparkles size={14} className="ml-2 text-amber-300" /> {s.trinket_count}
          </span>
        ) : (
          <span>Glee: you {s.glee[me.id]} · {partner.displayName} {s.glee[partner.id]} · Trinkets {s.tr[me.id]}–{s.tr[partner.id]}</span>
        )}
      </div>

      {prev && last && !done ? (
        <div className={`rounded-2xl bg-white/10 p-3 text-sm ${reduceMotion ? "" : "animate-[fadeIn_.4s_ease]"}`} aria-live="polite">
          <p className="font-bold">{prev.title}</p>
          <p className="mt-1 text-xs text-cream/70">It loved <b>{last.loves}</b> and hated <b>{last.hates}</b>.</p>
          {[me.id, partner.id].map((u) => (
            <p key={u} className="mt-1">
              <b>{u === me.id ? "You" : partner.displayName}</b> went {last.picks[u]} and rolled {last.rolls[u]}: {TIER_WORD[last.tiers[u]]}{" · "}
              <span className="text-cream/80">{prev[last.tiers[u]]}</span>
            </p>
          ))}
        </div>
      ) : null}

      {done ? (
        <div className="rounded-2xl bg-white/10 p-4 text-center">
          <h2 className="font-display text-xl font-bold">{ending?.title ?? "The end"}</h2>
          <p className="mt-1 text-sm text-cream/80">{ending?.text}</p>
          {s.mode === "rival" ? (
            <p className="mt-2 text-sm font-bold">{winnerName ? `${winnerName} wins ${s.score?.[match.winner as string]} to ${s.score?.[match.winner === me.id ? partner.id : me.id]}.` : "A perfect tie."}</p>
          ) : (
            <p className="mt-2 text-sm">{s.trinket_count} of 5 trinkets · {s.hearts} hearts left</p>
          )}
        </div>
      ) : enc ? (
        <div className="rounded-2xl bg-white/10 p-4">
          <p className="text-xs uppercase tracking-wide text-cream/60">{realm}</p>
          <h2 className="font-display text-xl font-bold">{enc.title}</h2>
          <p className="mt-1 text-sm">{enc.text}</p>
          <p className="mt-2 text-sm italic text-amber-200">{enc.hint}</p>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {PICKS.map(({ key, label, note, Icon }) => (
              <li key={key}>
                <button
                  type="button"
                  disabled={busy || iVoted}
                  onClick={() => void act("od_pick", { p_pick: key })}
                  className="flex w-full flex-col items-center gap-1 rounded-xl bg-white/20 px-2 py-3 text-center font-bold disabled:opacity-40"
                >
                  <Icon size={20} />
                  {label}
                  <span className="text-[10px] font-normal text-cream/70">{note}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-xs text-cream/70">
            {iVoted ? `Picked. ${theyVoted ? "Revealing…" : `Waiting for ${partner.displayName}…`}` : theyVoted ? `${partner.displayName} has picked. Your turn.` : "Picks stay secret until you have both chosen."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
