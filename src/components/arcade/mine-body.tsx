"use client";

import { Bomb, Flag, Heart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { MsState } from "@/features/arcade/classics";
import { buzz, sfx } from "@/features/arcade/sfx";

const NUM_COLORS = ["", "#2f5fd0", "#2f9a52", "#d8362f", "#6a2fb0", "#8a2a2a", "#1f8a8a", "#222222", "#777777"];

export function MineBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<MsState>) {
  const s = match.state;
  const active = match.status === "active";
  const coop = s.mode === "coop";
  const myTurn = active && (coop || match.turn === me.id);
  const [flagMode, setFlagMode] = useState(false);
  const longPress = useRef<{ timer: ReturnType<typeof setTimeout> | null; fired: boolean }>({ timer: null, fired: false });

  // sounds when something happens (not on first load)
  const seq = useRef<number | null>(null);
  useEffect(() => {
    if (seq.current !== null && match.seq !== seq.current) {
      if (s.last?.kind === "boom") { sfx.hit(); buzz(80); }
      else if (s.last?.kind === "open") sfx.pop();
    }
    seq.current = match.seq;
  }, [match.seq, s.last?.kind]);

  const flags = [...s.flags].filter((c) => c === "F").length;
  const who = (id?: string) => (id === me.id ? "You" : partner.displayName);
  const last = s.last;
  const note =
    last?.kind === "boom" ? `${who(last.by)} hit a mine!${coop && active ? ` ${s.lives} ${s.lives === 1 ? "life" : "lives"} left.` : ""}` :
    last?.kind === "open" ? `${who(last.by)} opened ${last.opened === 1 ? "a square" : `${last.opened} squares`}.` :
    coop ? "Open squares together. Three lives." : "Take turns. Hit a mine and you lose. Open the last safe square and you win.";

  const reveal = (i: number) => {
    if (!myTurn || busy || s.cells[i] !== "." || s.flags[i] === "F") return;
    void act("ms_reveal", { p_cell: i });
  };
  const flag = (i: number) => {
    if (!active || busy || s.cells[i] !== ".") return;
    void act("ms_flag", { p_cell: i });
  };
  const tap = (i: number) => (flagMode ? flag(i) : reveal(i));

  const lc = last?.cell ?? 0;
  const dist = (i: number) => Math.max(Math.abs((i % s.w) - (lc % s.w)), Math.abs(Math.floor(i / s.w) - Math.floor(lc / s.w)));
  const ripple = last?.kind === "open" && !reduceMotion;

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3 select-none">
      <div className="flex w-full items-center justify-between rounded-full bg-black/30 px-4 py-1.5 text-sm font-bold">
        <span className="flex items-center gap-1.5"><Bomb className="size-4 text-rose" aria-hidden="true" /> {Math.max(0, s.mines - flags)}</span>
        {coop ? <span className="flex gap-0.5" aria-label={`${s.lives} lives`}>{[0, 1, 2].map((n) => <Heart key={n} className={`size-5 ${n < (s.lives ?? 0) ? "fill-rose text-rose" : "text-white/25"}`} aria-hidden="true" />)}</span> : <span className="text-cream/80">{myTurn ? "Your click" : `${partner.displayName}'s click`}</span>}
        <button type="button" onClick={() => setFlagMode((f) => !f)} aria-pressed={flagMode} className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs ${flagMode ? "bg-sun text-black" : "bg-white/10"}`}>
          <Flag className="size-3.5" aria-hidden="true" /> Flag
        </button>
      </div>
      <div className="grid w-full gap-[3px] rounded-2xl bg-[#232c38] p-2 ring-1 ring-white/10" style={{ gridTemplateColumns: `repeat(${s.w}, minmax(0, 1fr))` }} role="grid" aria-label="Minefield">
        {[...s.cells].map((ch, i) => {
          const open = /[0-8]/.test(ch);
          const mine = ch === "*" || ch === "x";
          const flagged = s.flags[i] === "F";
          if (open || mine) {
            return (
              <div
                key={i}
                role="gridcell"
                className={`ms-pop grid aspect-square place-items-center rounded-md text-[clamp(0.8rem,3.6vw,1.25rem)] font-extrabold ${ch === "*" ? "ms-boom bg-rose" : ch === "x" ? "bg-[#4a3a40]" : "bg-[#efe6d6]"}`}
                style={{ color: NUM_COLORS[Number(ch)] || undefined, animation: ripple && open ? `ms-pop 260ms ${Math.min(dist(i), 8) * 45}ms both` : ch === "*" && !reduceMotion ? "ms-boom 450ms both" : undefined }}
              >
                {mine ? <Bomb className="size-[60%]" aria-label="mine" /> : ch !== "0" ? ch : ""}
              </div>
            );
          }
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              aria-label={flagged ? "flagged square" : "hidden square"}
              disabled={!active}
              onClick={() => { if (longPress.current.fired) { longPress.current.fired = false; return; } tap(i); }}
              onContextMenu={(e) => { e.preventDefault(); flag(i); }}
              onPointerDown={() => { longPress.current.fired = false; longPress.current.timer = setTimeout(() => { longPress.current.fired = true; flag(i); buzz(20); }, 420); }}
              onPointerUp={() => { if (longPress.current.timer) clearTimeout(longPress.current.timer); }}
              onPointerLeave={() => { if (longPress.current.timer) clearTimeout(longPress.current.timer); }}
              className={`grid aspect-square place-items-center rounded-md bg-gradient-to-b from-[#8696ad] to-[#5f6f87] shadow-[inset_0_-3px_0_rgba(0,0,0,0.25)] transition active:translate-y-px ${myTurn || flagMode ? "hover:brightness-110" : "opacity-90"}`}
            >
              {flagged ? <Flag className="size-[55%] fill-rose text-rose" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
      <p className="text-center text-sm text-cream/80" aria-live="polite">{note}</p>
      <p className="text-center text-xs text-cream/55">Tap to open. Long-press, right-click or the Flag button to flag a square you think is a mine.</p>
    </div>
  );
}
