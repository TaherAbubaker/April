"use client";

import { Eye, Lock, MessageCircle, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { OsState, OsView } from "@/features/arcade/classics";
import { FACE_H, FACE_W, faceOf } from "@/features/arcade/story-faces";

export function SuspectFace({ look, size = 64, label }: { look: string; size?: number; label?: string }) {
  const f = faceOf(look);
  return (
    <svg viewBox={`0 0 ${FACE_W} ${FACE_H}`} width={size} height={(size * FACE_H) / FACE_W} shapeRendering="crispEdges" role="img" aria-label={label ?? look}>
      {f.rows.flatMap((row, y) => [...row].map((ch, x) => (ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={f.palette[ch]} />)))}
    </svg>
  );
}

/** A small painted scene for each case. */
function SceneArt({ story }: { story: number }) {
  return (
    <svg viewBox="0 0 48 20" className="h-24 w-full" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" role="img" aria-label="The scene">
      <rect width="48" height="20" fill="#2a2342" />
      <rect y="14" width="48" height="6" fill="#4a3556" />
      {story === 1 ? (
        <>
          <rect x="12" y="11" width="24" height="3" fill="#8a6a50" />
          <rect x="14" y="14" width="2" height="6" fill="#6a4a38" />
          <rect x="32" y="14" width="2" height="6" fill="#6a4a38" />
          <rect x="20" y="9" width="8" height="2" fill="#efe6d6" strokeWidth="0" />
          <rect x="21" y="7" width="6" height="2" fill="#e0627a" />
          <rect x="23" y="4" width="1" height="3" fill="#f6d24a" />
          <rect x="25" y="4" width="1" height="3" fill="#f6d24a" />
          <rect x="5" y="3" width="2" height="2" fill="#e0627a" />
          <rect x="41" y="4" width="2" height="2" fill="#4fa3e0" />
        </>
      ) : null}
      {story === 2 ? (
        <>
          <rect x="16" y="3" width="16" height="14" fill="#6a3a5a" />
          <rect x="18" y="5" width="12" height="5" fill="#f2c36b" />
          <rect x="19" y="6" width="10" height="3" fill="#2a2342" />
          <rect x="22" y="12" width="4" height="2" fill="#4fa3e0" />
          <rect x="23" y="15" width="2" height="2" fill="#f6d24a" />
          <rect x="6" y="4" width="2" height="2" fill="#f6d24a" />
          <rect x="40" y="6" width="2" height="2" fill="#e0627a" />
        </>
      ) : null}
      {story === 3 ? (
        <>
          <rect x="19" y="11" width="10" height="7" fill="#b0573a" />
          <rect x="18" y="10" width="12" height="2" fill="#c46a3a" />
          <rect x="23" y="4" width="2" height="6" fill="#3f8a4f" />
          <rect x="17" y="6" width="6" height="2" fill="#3f8a4f" />
          <rect x="25" y="6" width="6" height="2" fill="#3f8a4f" />
          <rect x="20" y="3" width="3" height="2" fill="#5fae6a" />
          <rect x="26" y="3" width="3" height="2" fill="#5fae6a" />
          <rect x="35" y="14" width="5" height="4" fill="#4fa3e0" />
          <rect x="6" y="15" width="3" height="3" fill="#4fa3e0" />
        </>
      ) : null}
    </svg>
  );
}

export function StoryBody({ match, me, partner, busy, act, supabase }: BodyProps<OsState>) {
  const s = match.state;
  const over = match.status !== "active";
  const [view, setView] = useState<OsView | null>(null);
  const [sel, setSel] = useState<{ c: number | null; m: number | null }>({ c: null, m: null });

  useEffect(() => {
    let alive = true;
    void supabase.rpc("os_view", { p_match: match.id }).then(({ data }) => {
      if (alive && data) setView(data as OsView);
    });
    return () => {
      alive = false;
    };
  }, [supabase, match.id]);

  const iLocked = Boolean(s.locked[me.id]);
  const theyLocked = Boolean(s.locked[partner.id]);
  const left = s.max - s.attempt;
  const ready = sel.c !== null && sel.m !== null;
  const last = s.last;

  const lock = () => {
    if (sel.c === null || sel.m === null) return;
    void act("os_accuse", { p_culprit: sel.c, p_motive: sel.m });
  };

  const verdict = (h: OsState["history"][number]) => (h.cok && h.mok ? "Solved" : h.cok ? "Right suspect, wrong reason" : h.mok ? "Right reason, wrong suspect" : "Neither");

  return (
    <div className="flex w-full max-w-md flex-col gap-3 pb-6">
      <div className="overflow-hidden rounded-2xl bg-black/25 ring-1 ring-white/10">
        <SceneArt story={s.story} />
        <div className="p-3">
          <p className="font-display text-xl font-bold">{s.title}</p>
          <p className="mt-1 text-sm text-cream/85">{s.intro}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {s.evidence.map((e) => (
              <li key={e} className="rounded-lg bg-white/10 px-2.5 py-1.5">
                <span className="mr-1 font-bold text-sun">Clue:</span>
                {e}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {view && !over ? (
        <section className="rounded-2xl border border-sun/40 bg-[#3a2d52] p-3" aria-label="Only you can see this">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sun">
            <Eye className="size-3.5" aria-hidden="true" /> Your side of the story · only you can see this
          </p>
          <p className="mt-1.5 text-sm font-bold">{view.where}.</p>
          <p className="mt-1 text-sm text-cream/90">{view.saw[0]}</p>
          <ul className="mt-1 space-y-0.5 text-sm">
            <li>
              <span className="font-bold">{view.saw[1].split(": ")[0]}:</span> {view.saw[1].split(": ").slice(1).join(": ")}
            </li>
            <li>
              <span className="font-bold">{view.saw[2].split(": ")[0]}:</span> {view.saw[2].split(": ").slice(1).join(": ")}
            </li>
          </ul>
          <p className="mt-2 text-sm italic text-cream/75">
            Your hunch: &ldquo;{view.think}&rdquo; <span className="not-italic text-xs opacity-70">(just a feeling, it might be wrong)</span>
          </p>
          <p className="mt-2 text-xs font-bold uppercase tracking-wider text-cream/60">The reason: you only half heard</p>
          <ul className="mt-1 space-y-1 text-sm">
            {view.heard.map((h) => (
              <li key={h.idx} className="rounded-lg bg-black/20 px-2.5 py-1.5">
                <span className="font-bold">{s.motives[h.idx].name}?</span> {h.line}
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-start gap-1.5 text-xs text-cream/70">
            <MessageCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Tell {partner.displayName} what you saw in your own words. Use the chat button. Don&apos;t paste it.
          </p>
        </section>
      ) : null}

      {over && s.reveal ? (
        <div className={`rounded-2xl p-4 ${s.ok ? "bg-[#245a3c]" : "bg-[#6a2a30]"}`} role="status">
          <div className="flex items-center gap-3">
            <SuspectFace look={s.suspects[s.reveal.culprit].look} size={72} label={s.suspects[s.reveal.culprit].name} />
            <div>
              <p className="font-display text-lg font-bold">{s.ok ? "Case closed!" : "The case went cold"}</p>
              <p className="text-xs opacity-80">{s.ok ? `Solved in ${s.attempt} ${s.attempt === 1 ? "try" : "tries"}.` : "Three tries used. Here's what happened."}</p>
            </div>
          </div>
          <p className="mt-2 text-sm">{s.reveal.text}</p>
        </div>
      ) : null}

      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-wider text-cream/60">{over ? "The suspects" : "Who did it?"}</p>
        <ul className="grid grid-cols-2 gap-2">
          {s.suspects.map((p, i) => {
            const picked = sel.c === i;
            const guilty = over && s.reveal?.culprit === i;
            return (
              <li key={p.name}>
                <button
                  type="button"
                  disabled={over || iLocked || busy}
                  aria-pressed={picked}
                  onClick={() => setSel({ ...sel, c: i })}
                  className={`flex h-full w-full flex-col items-center rounded-xl p-2 text-center ring-2 transition ${guilty ? "bg-[#6a2a30] ring-[#e2574c]" : picked ? "bg-[#4a3a6a] ring-sun" : "bg-black/20 ring-transparent hover:bg-black/30"} disabled:opacity-80`}
                >
                  <SuspectFace look={p.look} size={56} label={p.name} />
                  <span className="mt-1 text-sm font-bold">{p.name}</span>
                  <span className="text-[0.7rem] leading-tight text-cream/70">{p.blurb}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-wider text-cream/60">{over ? "The reasons" : "Why did they do it?"}</p>
        <ul className="grid grid-cols-2 gap-2">
          {s.motives.map((mo, i) => {
            const picked = sel.m === i;
            const real = over && s.reveal?.motive === i;
            return (
              <li key={mo.name}>
                <button
                  type="button"
                  disabled={over || iLocked || busy}
                  aria-pressed={picked}
                  onClick={() => setSel({ ...sel, m: i })}
                  className={`h-full w-full rounded-xl p-2 text-left ring-2 transition ${real ? "bg-[#6a2a30] ring-[#e2574c]" : picked ? "bg-[#4a3a6a] ring-sun" : "bg-black/20 ring-transparent hover:bg-black/30"} disabled:opacity-80`}
                >
                  <span className="block text-sm font-bold">{mo.name}</span>
                  <span className="text-[0.7rem] leading-tight text-cream/70">{mo.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {!over ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-black/25 p-3">
          {last.kind === "disagree" && last.picks && !iLocked ? (
            <p className="text-center text-sm text-sun">
              You didn&apos;t pick the same. {me.displayName}: {pickText(s, last.picks[me.id])}. {partner.displayName}: {pickText(s, last.picks[partner.id])}. Talk it over!
            </p>
          ) : null}
          {last.kind === "wrong" ? <p className="text-center text-sm text-sun">Not quite. {verdict(s.history[s.history.length - 1])}. {left} {left === 1 ? "try" : "tries"} left.</p> : null}
          {iLocked ? (
            <>
              <p className="text-sm">{theyLocked ? "Checking…" : `Locked in. Waiting for ${partner.displayName}…`}</p>
              <button type="button" onClick={() => void act("os_unlock", {})} disabled={busy} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
                <Undo2 className="size-4" aria-hidden="true" /> Change my mind
              </button>
            </>
          ) : (
            <button type="button" disabled={!ready || busy} onClick={lock} className="inline-flex items-center gap-1.5 rounded-full bg-rose px-6 py-2.5 font-bold text-white hover:bg-rose-deep disabled:opacity-50">
              <Lock className="size-4" aria-hidden="true" /> Lock in our answer
            </button>
          )}
          <p className="text-xs text-cream/60">
            {theyLocked && !iLocked ? `${partner.displayName} has locked in. ` : ""}You both have to pick the same. {left} {left === 1 ? "try" : "tries"} left.
          </p>
        </div>
      ) : null}

      {s.history.length > 0 ? (
        <ul className="space-y-1 text-xs text-cream/80" aria-label="Your tries">
          {s.history.map((h, i) => (
            <li key={i} className="rounded-lg bg-black/20 px-2.5 py-1.5">
              Try {i + 1}: {s.suspects[h.c].name}, {s.motives[h.m].name}. {verdict(h)}.
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function pickText(s: OsState, p?: { c: number; m: number }): string {
  return p ? `${s.suspects[p.c].name}, ${s.motives[p.m].name}` : "?";
}
