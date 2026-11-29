"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, KeyRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { GridCanvas } from "@/components/arcade/grid-canvas";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { LmState, LmView } from "@/features/arcade/classics";

const MESSAGES: Record<string, string> = {
  trap: "Ouch! A trap.",
  key: "You found the key!",
  door: "The door is locked. Find the key first.",
  level: "Next level. Swap places!",
  lost: "Out of hearts.",
  won: "You made it out together!",
};

function paintMap(ctx: CanvasRenderingContext2D, cell: number, v: LmView, pos: number) {
  const w = v.w;
  const px = pos % w;
  const py = Math.floor(pos / w);
  const nav = v.role === "nav";
  for (let i = 0; i < w * w; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    const ch = nav ? v.grid[i] : v.seen[i];
    const lit = Math.abs(x - px) <= 2 && Math.abs(y - py) <= 2;
    let fill = "#0d0a18";
    if (ch === "#") fill = nav ? "#2a2046" : lit ? "#3b2f63" : "#1f1836";
    else if (ch === "." || ch === "K" || ch === "E") fill = nav ? "#7a6a9a" : lit ? "#e8c98a" : "#6b5a78";
    ctx.fillStyle = fill;
    ctx.fillRect(x * cell, y * cell, cell, cell);
    if (ch === "#" && cell >= 6) {
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(x * cell, y * cell, cell, Math.max(1, cell >> 3));
    }
  }
  const mark = (idx: number, color: string, shape: "key" | "door" | "trap" | "scorch") => {
    const x = (idx % w) * cell;
    const y = Math.floor(idx / w) * cell;
    const m = Math.max(1, Math.floor(cell / 4));
    ctx.fillStyle = color;
    if (shape === "key") {
      ctx.fillRect(x + m, y + m, cell - 2 * m, cell - 2 * m);
    } else if (shape === "door") {
      ctx.fillRect(x, y, cell, cell);
      ctx.fillStyle = "#3b2418";
      ctx.fillRect(x + m, y + m, cell - 2 * m, cell - m);
    } else if (shape === "trap") {
      ctx.fillRect(x + m, y + m, cell - 2 * m, cell - 2 * m);
      ctx.fillStyle = "#2b2233";
      ctx.fillRect(x + m + 1, y + Math.floor(cell / 2), Math.max(1, cell - 2 * m - 2), 1);
    } else {
      ctx.fillRect(x + m, y + m, cell - 2 * m, cell - 2 * m);
    }
  };
  for (const b of v.burnt) mark(b, "#4a2a2a", "scorch");
  if (nav) {
    for (const t of v.traps) mark(t, "#e0524d", "trap");
    if (v.key !== null) mark(v.key, "#f2c94c", "key");
  } else {
    for (let i = 0; i < w * w; i++) if (v.seen[i] === "K") mark(i, "#f2c94c", "key");
  }
  const exit = nav ? v.exit : v.seen.indexOf("E");
  if (exit >= 0) mark(exit, "#c98a4a", "door");
  // the walker, with a little lantern glow
  ctx.fillStyle = "rgba(255,230,150,0.28)";
  ctx.fillRect((px - 1) * cell, (py - 1) * cell, cell * 3, cell * 3);
  ctx.fillStyle = "#fff3dc";
  ctx.fillRect(px * cell + 1, py * cell + 1, cell - 2, cell - 2);
  ctx.fillStyle = "#f2994a";
  ctx.fillRect(px * cell + Math.floor(cell / 3), py * cell + Math.floor(cell / 3), Math.ceil(cell / 3), Math.ceil(cell / 3));
}

export function LanternBody({ match, me, partner, supabase, refresh }: BodyProps<LmState>) {
  const s = match.state;
  const over = match.status !== "active";
  const isWalker = s.walker === me.id;
  const [view, setView] = useState<LmView | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const moving = useRef(false);
  const key = `${s.level}:${s.pos}:${s.hearts}:${s.has_key}`;

  useEffect(() => {
    let alive = true;
    void supabase.rpc("lm_view", { p_match: match.id }).then(({ data }) => {
      if (alive && data) setView(data as LmView);
    });
    return () => {
      alive = false;
    };
  }, [supabase, match.id, key, s.walker]);

  const kind = s.last?.kind;
  useEffect(() => {
    const m = kind ? MESSAGES[kind] : undefined;
    if (!m) return;
    const show = setTimeout(() => setToast(m), 0);
    const hide = setTimeout(() => setToast(null), 2200);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [kind, s.moves, s.level]);

  const move = useCallback(
    async (dir: "u" | "d" | "l" | "r") => {
      if (moving.current || over || !isWalker) return;
      moving.current = true;
      await supabase.rpc("lm_move", { p_match: match.id, p_dir: dir });
      await refresh?.();
      moving.current = false;
    },
    [supabase, match.id, refresh, over, isWalker],
  );

  useEffect(() => {
    if (!isWalker || over) return;
    const keys: Record<string, "u" | "d" | "l" | "r"> = { ArrowUp: "u", w: "u", ArrowDown: "d", s: "d", ArrowLeft: "l", a: "l", ArrowRight: "r", d: "r" };
    const onKey = (e: KeyboardEvent) => {
      const d = keys[e.key];
      if (!d || (e.target instanceof HTMLInputElement)) return;
      e.preventDefault();
      void move(d);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isWalker, over, move]);

  const role = isWalker ? "Walker" : "Navigator";
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between text-sm font-bold">
        <span className="flex items-center gap-1" aria-label={`${s.hearts} hearts`}>
          {Array.from({ length: 5 }, (_, i) => (
            <Heart key={i} className={`size-5 ${i < s.hearts ? "fill-rose-deep text-rose-deep" : "text-white/25"}`} />
          ))}
        </span>
        <span className={`flex items-center gap-1 ${s.has_key ? "text-sun" : "text-cream/50"}`}>
          <KeyRound className="size-4" /> {s.has_key ? "Got the key" : "No key yet"}
        </span>
        <span className="text-cream/75">Level {s.level}/{s.levels}</span>
      </div>
      <p className="text-center text-sm text-cream/80">
        {isWalker ? `You're the Walker. You only see what your lantern lights. ${partner.displayName} sees the whole map, so talk.` : `You're the Navigator. You see everything, ${me.displayName}, but ${partner.displayName} does the walking. Red squares are traps. Guide them to the key, then the door.`}
      </p>
      {view ? (
        <GridCanvas cols={view.w} rows={view.w} maxCell={26} heightShare={0.55} label={`The maze, as the ${role}`} draw={(ctx, cell) => paintMap(ctx, cell, view, s.pos)} />
      ) : (
        <div className="grid h-48 place-items-center text-cream/60">Lighting the lantern…</div>
      )}
      {toast ? <p role="status" className="rounded-full bg-white/15 px-4 py-1 text-sm font-bold">{toast}</p> : <p className="h-7" />}
      {isWalker && !over ? (
        <div className="grid grid-cols-3 gap-1.5" aria-label="Move">
          <span />
          <Pad label="Up" onGo={() => void move("u")}><ArrowUp className="size-6" /></Pad>
          <span />
          <Pad label="Left" onGo={() => void move("l")}><ArrowLeft className="size-6" /></Pad>
          <Pad label="Down" onGo={() => void move("d")}><ArrowDown className="size-6" /></Pad>
          <Pad label="Right" onGo={() => void move("r")}><ArrowRight className="size-6" /></Pad>
        </div>
      ) : null}
    </div>
  );
}

function Pad({ label, onGo, children }: { label: string; onGo: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onPointerDown={onGo} className="grid size-14 place-items-center rounded-2xl bg-white/15 active:bg-white/30">
      {children}
    </button>
  );
}
