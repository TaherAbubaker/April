"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Ghost, Magnet, RotateCcw, Shield, Snowflake, Zap, type LucideIcon } from "lucide-react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { PlState } from "@/features/arcade/classics";
import { BOMB_REACH, H, MAX_SPEED, ORB_R, POCKETS, POCKET_R, R, W, aimGuide, cueSpotOk, simulate, type Balls, type ShotResult } from "@/features/arcade/pool";
import { FREEZE_FACTOR, PERKS, POWERS, aprilNote, fxNow, isPower, simOptsFrom, type Power } from "@/features/arcade/pool-mode";
import { IDENTITY, paintBall, roll, startOrientation, toView, type Mat3 } from "@/features/arcade/pool-ball";
import { sfx } from "@/features/arcade/sfx";

const M = 38; // rail
const VW = W + 2 * M;
const VH = H + 2 * M;
const COLORS = ["#fff7ea", "#f2c824", "#2f5fd0", "#d8362f", "#6a2fb0", "#f08a24", "#2f9a52", "#8a2a2a", "#161616"];
const colorOf = (n: number) => COLORS[n <= 8 ? n : n - 8];
const PULL = 230; // pixels of pull (in table units) for full power

interface Anim { frames: ShotResult["frames"]; hits: ShotResult["hits"]; start: number; next: number; final: Balls; orbs: { id: number; x: number; y: number }[]; bomb: number }
const ICONS: Record<Power, LucideIcon> = { ghost: Ghost, magnet: Magnet, longaim: Crosshair, shield: Shield, second: RotateCcw, bouncer: Zap, freeze: Snowflake };

/** The white ball's path with a couple of cushion bounces, for the Long aim power-up. */
function bouncePath(x: number, y: number, dx: number, dy: number, length: number): [number, number][] {
  const pts: [number, number][] = [[x, y]];
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  let ux = dx / len, uy = dy / len, left = length;
  for (let b = 0; b < 4 && left > 1; b++) {
    let t = left;
    if (ux > 0) t = Math.min(t, (W - R - x) / ux); else if (ux < 0) t = Math.min(t, (R - x) / ux);
    if (uy > 0) t = Math.min(t, (H - R - y) / uy); else if (uy < 0) t = Math.min(t, (R - y) / uy);
    t = Math.max(0, t);
    x += ux * t; y += uy * t; left -= t;
    pts.push([x, y]);
    if (x <= R + 0.01 || x >= W - R - 0.01) ux = -ux;
    if (y <= R + 0.01 || y >= H - R - 0.01) uy = -uy;
  }
  return pts;
}

export function PoolBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<PlState>) {
  const s = match.state;
  const myTurn = match.status === "active" && match.turn === me.id;
  const canvas = useRef<HTMLCanvasElement>(null);
  const april = s.mode === "april";
  const [armed, setArmed] = useState<Power | null>(null);
  const [spin, setSpin] = useState<[number, number]>([0, 0]);
  const myHeld = (s.held?.[me.id] ?? []).filter(isPower);
  const armedNow = armed && myHeld.includes(armed) ? armed : null;
  const frozen = s.slow === me.id;
  const eagle = Boolean(s.perks?.includes("eagle"));

  // everything the draw loop and handlers need, kept current after each render
  const live = useRef({ s, myTurn, busy, me, reduceMotion, finished: match.status !== "active", armed: armedNow, spin });
  useEffect(() => { live.current = { s, myTurn, busy, me, reduceMotion, finished: match.status !== "active", armed: armedNow, spin }; });
  const gone = useRef(new Set<number>()); // orbs already rolled over, hidden at once while the table catches up
  const boom = useRef<{ x: number; y: number; t0: number } | null>(null);
  const played = useRef(s.last?.seq ?? 0);
  const anim = useRef<Anim | null>(null);
  const aim = useRef<{ x: number; y: number } | null>(null);
  const cue = useRef<[number, number] | null>(null); // where I placed the white ball (in hand)
  const hover = useRef<[number, number] | null>(null);
  const actRef = useRef(act);
  useEffect(() => { actRef.current = act; });

  // a shot by my partner: replay it from where it started
  useEffect(() => {
    const l = s.last;
    if (!l || l.kind !== "shot" || !l.seq || l.seq <= played.current) return;
    played.current = l.seq;
    if (l.by === me.id || !l.from || l.vx === undefined || l.vy === undefined) return;
    const r = simulate(l.from, l.vx, l.vy, simOptsFrom(l.fx));
    anim.current = { frames: r.frames, hits: r.hits, start: performance.now(), next: 0, final: s.balls, orbs: l.fx?.orbs ?? [], bomb: l.fx?.bomb ?? 0 };
  }, [s.last, s.balls, me.id]);
  useEffect(() => { cue.current = null; }, [s.shots]);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    let raf = 0;
    const fit = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      ctx.setTransform((r.width * dpr) / VW, 0, 0, (r.height * dpr) / VH, M * ((r.width * dpr) / VW), M * ((r.height * dpr) / VH));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);

    const toTable = (e: PointerEvent): [number, number] => {
      const r = cv.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * VW - M, ((e.clientY - r.top) / r.height) * VH - M];
    };
    const cueNow = (): [number, number] | null => {
      const L = live.current;
      if (cue.current) return cue.current;
      const b = L.s.balls["0"];
      return b ?? null;
    };
    const tableBalls = (): Balls => {
      const L = live.current;
      const b: Balls = { ...L.s.balls };
      if (L.s.inhand && cue.current) b["0"] = cue.current;
      return b;
    };
    const canAct = () => { const L = live.current; return L.myTurn && !L.busy && !anim.current && !L.finished; };

    const shoot = (dx: number, dy: number, power: number) => {
      const L = live.current;
      const start = tableBalls();
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const top = L.s.slow === L.me.id ? MAX_SPEED * FREEZE_FACTOR : MAX_SPEED;
      const vx = Math.round((dx / len) * power * top * 100) / 100;
      const vy = Math.round((dy / len) * power * top * 100) / 100;
      const placed = L.s.inhand ? start["0"] : null;
      const fx = fxNow(L.s, L.me.id, L.armed, L.spin[0], L.spin[1]);
      const r = simulate(start, vx, vy, simOptsFrom(fx));
      played.current = (L.s.shots ?? 0) + 1;
      anim.current = { frames: r.frames, hits: r.hits, start: performance.now(), next: 0, final: r.final, orbs: fx.orbs, bomb: fx.bomb };
      void actRef.current("pl_shoot", { p_vx: vx, p_vy: vy, p_balls: r.final, p_first: r.first, p_cue: placed, p_use: fx.use, p_sx: fx.sx, p_sy: fx.sy, p_got: r.got, p_burst: r.burst });
      setArmed(null);
    };

    const down = (e: PointerEvent) => {
      if (!canAct()) return;
      const [x, y] = toTable(e);
      const L = live.current;
      if (L.s.inhand && !aim.current) {
        const c = cue.current;
        const nearCue = c && (x - c[0]) ** 2 + (y - c[1]) ** 2 < 36 * 36;
        if (!nearCue) {
          const others = { ...L.s.balls };
          if (cueSpotOk(others, x, y)) { cue.current = [Math.round(x * 10) / 10, Math.round(y * 10) / 10]; sfx.pop(); }
          return;
        }
      }
      if (L.s.inhand && !cue.current) return;
      aim.current = { x, y };
      cv.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const [x, y] = toTable(e);
      hover.current = [x, y];
      if (aim.current) aim.current = { x, y };
    };
    const up = () => {
      const a = aim.current;
      aim.current = null;
      if (!a || !canAct()) return;
      const c = cueNow();
      if (!c) return;
      const dx = c[0] - a.x, dy = c[1] - a.y;
      const power = Math.min(1, Math.sqrt(dx * dx + dy * dy) / PULL);
      if (power < 0.06) return;
      shoot(dx, dy, power);
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", () => { aim.current = null; });

    // each ball rolls as it moves: it keeps an orientation, and is painted as a little shaded sphere
    const orient = new Map<number, Mat3>();
    const prev = new Map<number, [number, number]>();
    const SZ = 44;
    const sprite = document.createElement("canvas");
    sprite.width = SZ;
    sprite.height = SZ;
    const sctx = sprite.getContext("2d");
    const img = sctx?.createImageData(SZ, SZ);
    const turn = (balls: Balls) => {
      for (const key of Object.keys(balls)) {
        const id = Number(key);
        const [x, y] = balls[key];
        const p = prev.get(id);
        let m = orient.get(id) ?? (id === 0 ? IDENTITY : startOrientation(id));
        if (p) {
          const dx = x - p[0], dy = y - p[1];
          if (dx * dx + dy * dy < 40 * 40) m = roll(m, dx, dy, R); // a jump (ball in hand, a reset) is not a roll
        }
        orient.set(id, m);
        prev.set(id, [x, y]);
      }
      for (const id of [...prev.keys()]) if (!(String(id) in balls)) { prev.delete(id); }
    };
    const ball = (id: number, x: number, y: number) => {
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.beginPath(); ctx.ellipse(x + 2.5, y + 3.5, R * 1.02, R * 0.92, 0, 0, 7); ctx.fill();
      const m = orient.get(id) ?? (id === 0 ? IDENTITY : startOrientation(id));
      if (sctx && img) {
        paintBall(img, SZ, m, id, id > 8 ? colorOf(id) : colorOf(id));
        sctx.putImageData(img, 0, 0);
        ctx.drawImage(sprite, x - R, y - R, 2 * R, 2 * R);
      }
      if (id > 0) {
        // the number rides on the white disc: show whichever end of the ball's axis is facing us
        for (const dir of [1, -1]) {
          const v = toView(m, 0, 0, dir);
          if (v[2] < 0.35) continue;
          ctx.save();
          ctx.translate(x + v[0] * R * 0.92, y + v[1] * R * 0.92);
          ctx.scale(v[2], 1);
          ctx.fillStyle = "#161616";
          ctx.font = "bold 8px ui-monospace, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(id), 0, 0.5);
          ctx.restore();
        }
      }
    };
    const prevSpeed = new Map<string, [number, number]>();
    let lastNow = 0;
    let rolling = false;
    let bombPos: [number, number] | null = null;

    const frame = (now: number) => {
      const L = live.current;
      // animation: advance, play the sounds that are due, snap to the true table at the end
      let balls: Balls = L.s.balls;
      const A = anim.current;
      if (A) {
        const t = (now - A.start) / 1000;
        const idx = Math.max(0, Math.min(A.frames.length - 1, Math.floor(t * 60)));
        balls = A.frames[idx].balls;
        while (A.next < A.hits.length && A.hits[A.next].t <= t) {
          const h = A.hits[A.next++];
          if (h.kind === "clack") sfx.clack(h.v);
          else if (h.kind === "rail") sfx.rail(h.v);
          else if (h.kind === "pocket") sfx.pocket();
          else if (h.kind === "orb") { sfx.orb(); if (h.ball) gone.current.add(h.ball); }
          else if (h.kind === "boom") { sfx.boom(); if (bombPos) boom.current = { x: bombPos[0], y: bombPos[1], t0: now }; }
          else sfx.strike(h.v);
        }
        if (idx >= A.frames.length - 1) anim.current = null;
      } else if (L.s.inhand && cue.current) {
        balls = { ...L.s.balls, "0": cue.current };
      }
      turn(balls);
      if (A || rolling) {
        // the rumble follows the fastest ball
        let fast = 0;
        const dt = Math.max(0.001, (now - lastNow) / 1000);
        if (A) for (const key of Object.keys(balls)) { const p0 = prevSpeed.get(key); if (p0) fast = Math.max(fast, Math.hypot(balls[key][0] - p0[0], balls[key][1] - p0[1]) / dt); }
        sfx.roll(A ? Math.min(1, fast / 900) : 0);
        rolling = !!A;
      }
      prevSpeed.clear();
      for (const key of Object.keys(balls)) prevSpeed.set(key, [balls[key][0], balls[key][1]]);
      lastNow = now;
      // table
      ctx.save();
      ctx.fillStyle = "#6b4a2a"; ctx.fillRect(-M, -M, VW, VH);
      ctx.fillStyle = "#4a3320"; ctx.fillRect(-M + 6, -M + 6, VW - 12, VH - 12);
      ctx.fillStyle = "#2f7a55"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(200, 0); ctx.lineTo(200, H); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.beginPath(); ctx.arc(560, 200, 3, 0, 7); ctx.fill();
      for (const [px, py] of POCKETS) { ctx.fillStyle = "#0b0b0b"; ctx.beginPath(); ctx.arc(px, py, POCKET_R, 0, 7); ctx.fill(); }
      // "?" orbs: roll the white ball over one to win a power-up
      const bombId = A ? A.bomb : (L.s.mode === "april" ? (L.s.bomb ?? 0) : 0);
      bombPos = bombId && balls[String(bombId)] ? [balls[String(bombId)][0], balls[String(bombId)][1]] : bombPos;
      if (L.s.mode === "april") {
        const pulse = L.reduceMotion ? 0 : Math.sin(now / 260);
        for (const o of A ? A.orbs : (L.s.orbs ?? [])) {
          if (gone.current.has(o.id)) continue;
          const rr = ORB_R + pulse * 1.4;
          const g = ctx.createRadialGradient(o.x - 3, o.y - 3, 1, o.x, o.y, rr + 4);
          g.addColorStop(0, "#fff3c4"); g.addColorStop(0.55, "#f6c94a"); g.addColorStop(1, "#d9822b");
          ctx.fillStyle = "rgba(255,230,140,0.22)"; ctx.beginPath(); ctx.arc(o.x, o.y, rr + 7, 0, 7); ctx.fill();
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, o.y, rr, 0, 7); ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = "#6a3b10"; ctx.font = "bold 13px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("?", o.x, o.y + 1);
        }
      }
      // balls
      const ids = Object.keys(balls).map(Number).sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
      for (const id of ids) ball(id, balls[String(id)][0], balls[String(id)][1]);
      // the bomb ball wears a lit fuse
      if (bombId && balls[String(bombId)]) {
        const [bx, by] = balls[String(bombId)];
        const flick = L.reduceMotion ? 0.5 : (Math.sin(now / 70) + 1) / 2;
        ctx.strokeStyle = "#e2574c"; ctx.lineWidth = 2; ctx.globalAlpha = 0.45 + 0.4 * flick;
        ctx.beginPath(); ctx.arc(bx, by, R + 3 + flick * 2, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.strokeStyle = "#caa86a"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx + 3, by - R + 1); ctx.quadraticCurveTo(bx + 8, by - R - 6, bx + 5, by - R - 10); ctx.stroke();
        ctx.fillStyle = flick > 0.5 ? "#ffd24a" : "#ff8a3a"; ctx.beginPath(); ctx.arc(bx + 5, by - R - 11, 2.4 + flick, 0, 7); ctx.fill();
      }
      const B = boom.current;
      if (B) {
        const k = (now - B.t0) / 550;
        if (k >= 1) boom.current = null;
        else {
          ctx.strokeStyle = `rgba(255,170,70,${1 - k})`; ctx.lineWidth = 6 * (1 - k) + 1; ctx.beginPath(); ctx.arc(B.x, B.y, BOMB_REACH * k, 0, 7); ctx.stroke();
          ctx.fillStyle = `rgba(255,230,160,${0.6 * (1 - k)})`; ctx.beginPath(); ctx.arc(B.x, B.y, BOMB_REACH * 0.4 * k, 0, 7); ctx.fill();
        }
      }
      // aiming
      const mineToShoot = L.myTurn && !L.busy && !anim.current && !L.finished;
      if (mineToShoot) {
        const c = cue.current ?? L.s.balls["0"];
        if (L.s.inhand && !cue.current && hover.current && cueSpotOk(L.s.balls, hover.current[0], hover.current[1])) {
          ctx.globalAlpha = 0.4; ball(0, hover.current[0], hover.current[1]); ctx.globalAlpha = 1;
        }
        if (c && aim.current && (!L.s.inhand || cue.current)) {
          const dx = c[0] - aim.current.x, dy = c[1] - aim.current.y;
          const len = Math.sqrt(dx * dx + dy * dy);
          const power = Math.min(1, len / PULL);
          if (len > 4) {
            const g = aimGuide({ ...L.s.balls, "0": c }, dx, dy);
            ctx.setLineDash([6, 6]); ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(g.x, g.y); ctx.stroke();
            ctx.setLineDash([]);
            if (L.armed === "longaim" || (L.s.mode === "april" && L.s.perks?.includes("eagle"))) {
              const path = bouncePath(c[0], c[1], dx, dy, 900);
              ctx.setLineDash([3, 7]); ctx.strokeStyle = "rgba(255,245,190,0.55)"; ctx.lineWidth = 2;
              ctx.beginPath(); path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.setLineDash([]);
            }
            ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.beginPath(); ctx.arc(g.x, g.y, R, 0, 7); ctx.stroke();
            if (g.ball !== null) { ctx.strokeStyle = "rgba(255,230,140,0.9)"; ctx.beginPath(); ctx.moveTo(g.x + g.tx * R, g.y + g.ty * R); ctx.lineTo(g.x + g.tx * (R + 50), g.y + g.ty * (R + 50)); ctx.stroke(); }
            // the cue stick, pulled back
            const ux = dx / len, uy = dy / len;
            const back = 16 + power * 70;
            ctx.strokeStyle = "#e8c98a"; ctx.lineWidth = 6; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(c[0] - ux * back, c[1] - uy * back); ctx.lineTo(c[0] - ux * (back + 230), c[1] - uy * (back + 230)); ctx.stroke();
            // power
            ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(W - 14, 20, 8, H - 40);
            ctx.fillStyle = L.s.slow === L.me.id ? "#8fc9ff" : power > 0.8 ? "#e2574c" : power > 0.45 ? "#f2c36b" : "#8fd3c0"; ctx.fillRect(W - 14, 20 + (H - 40) * (1 - power), 8, (H - 40) * power);
          }
        }
      }
      ctx.restore();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      sfx.roll(0);
      ro.disconnect();
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
    };
  }, []);

  const groups = s.groups ?? {};
  const label = (id: string) => (groups[id] ? (groups[id] === "solid" ? "Solids" : "Stripes") : "Open table");
  const tray = (id: string) => (s.potted?.[id] ?? []).slice().sort((a, b) => a - b);
  const last = s.last;
  const note = last?.kind === "shot" && last.foul ? `Foul: ${({ scratch: "the white ball dropped", no_hit: "no ball was hit", wrong_ball: "wrong ball hit first", eight_early: "the 8-ball went in too early" } as Record<string, string>)[last.reason ?? ""] ?? "foul"}. ${last.by === me.id ? partner.displayName : me.displayName} gets ball in hand.` : null;

  const aNote = aprilNote(s, (id) => (id === me.id ? me.displayName : partner.displayName));
  const pickMode = (mode: "normal" | "april") => { sfx.pop(); void act("pl_set_mode", { p_mode: mode }); };
  const dial = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointermove" && e.buttons === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    if (d < 0.18) { x = 0; y = 0; }
    setSpin([Math.round(x * 20) / 20, Math.round(-y * 20) / 20]);
  };
  const canPick = match.status === "active" && (s.shots ?? 0) === 0;

  return (
    <div className="flex w-full max-w-3xl flex-col items-center gap-2 select-none">
      {canPick ? (
        <div className="grid w-full gap-2 sm:grid-cols-2" role="group" aria-label="Game mode">
          {([["normal", "Normal", "Classic 8-ball, just the table."], ["april", "April's", "Mystery orbs, power-ups, streaks and a bomb ball. Your achievements add perks."]] as const).map(([m, title, blurb]) => (
            <button key={m} type="button" disabled={busy} onClick={() => pickMode(m)} aria-pressed={(s.mode ?? "normal") === m}
              className={`rounded-2xl px-4 py-3 text-left ring-1 transition ${(s.mode ?? "normal") === m ? "bg-white/20 ring-sun" : "bg-black/25 ring-white/10 hover:bg-white/10"}`}>
              <span className="block font-bold">{title}{(s.mode ?? "normal") === m ? " ✓" : ""}</span>
              <span className="block text-xs text-cream/70">{blurb}</span>
            </button>
          ))}
          <p className="text-center text-xs text-cream/60 sm:col-span-2">Either of you can pick. It locks at the first shot.{april && s.perks?.length ? ` Perks: ${s.perks.map((k) => PERKS[k]?.name ?? k).join(", ")}.` : ""}</p>
        </div>
      ) : null}
      <div className="grid w-full grid-cols-2 gap-2 text-sm">
        {[me, partner].map((p) => (
          <div key={p.id} className={`rounded-2xl px-3 py-2 ring-1 ${match.turn === p.id ? "bg-white/15 ring-sun" : "bg-black/25 ring-white/10"}`}>
            <p className="flex items-center justify-between font-bold"><span>{p.displayName}{april && (s.streak?.[p.id] ?? 0) >= 2 ? <span className="ml-2 text-xs font-bold text-sun" title="Balls in a row">🔥 {s.streak?.[p.id]}</span> : null}</span><span className="text-xs font-normal text-cream/70">{label(p.id)}</span></p>
            {april ? (
              <p className="mt-1 flex min-h-5 flex-wrap items-center gap-1 text-[11px] text-cream/80" aria-label="Power-ups held">
                {(s.held?.[p.id] ?? []).filter(isPower).map((k, i) => { const Icon = ICONS[k]; return <span key={k + i} className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2 py-0.5"><Icon className="size-3" aria-hidden />{POWERS[k].name}</span>; })}
                {s.slow === p.id ? <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/30 px-2 py-0.5"><Snowflake className="size-3" aria-hidden />Frozen</span> : null}
              </p>
            ) : null}
            <p className="mt-1 flex min-h-4 flex-wrap gap-1" aria-label="Potted balls">
              {tray(p.id).map((n) => <span key={n} className="grid size-4 place-items-center rounded-full text-[8px] font-bold text-white" style={{ background: n > 8 ? "linear-gradient(#fff7ea 30%, " + colorOf(n) + " 30% 70%, #fff7ea 70%)" : colorOf(n), color: n > 8 ? "#111" : "#fff" }}>{n}</span>)}
            </p>
          </div>
        ))}
      </div>
      <canvas ref={canvas} data-pool className="aspect-[876/476] w-full touch-none rounded-2xl ring-1 ring-white/15" role="img" aria-label="Pool table. Drag back to aim and set power, let go to shoot." />
      {note ? <p className="rounded-full bg-rose-deep/80 px-4 py-1 text-sm font-bold">{note}</p> : null}
      {aNote ? <p className="rounded-full bg-black/35 px-4 py-1 text-center text-sm">{aNote}</p> : null}
      {myTurn && match.status === "active" ? (
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" aria-label="Your power-ups">
            {april && myHeld.length === 0 ? <span className="text-xs text-cream/60">No power-ups yet. Roll the white ball over a ? orb, or pot three in a row.</span> : null}
            {myHeld.map((k, i) => {
              const Icon = ICONS[k];
              const on = armedNow === k;
              return (
                <button key={k + i} type="button" aria-pressed={on} onClick={() => { sfx.power(); setArmed(on ? null : k); }} title={POWERS[k].blurb}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 transition ${on ? "bg-sun text-night ring-sun" : "bg-black/30 ring-white/20 hover:bg-white/10"}`}>
                  <Icon className="size-4" aria-hidden />{POWERS[k].name}{on ? " · on" : ""}
                </button>
              );
            })}
            {armedNow ? <span className="w-full text-xs text-cream/70">{POWERS[armedNow].blurb}</span> : null}
            {frozen ? <span className="w-full text-xs text-sky-200">You are frozen: your shot is weaker this turn.</span> : null}
            {eagle && april ? <span className="w-full text-xs text-cream/60">Eagle eye: your aim line shows the bounces.</span> : null}
          </div>
          <div className="flex items-center gap-2 text-xs text-cream/70">
            <div role="slider" tabIndex={0} aria-label="Spin: drag the dot. Up is top spin, down is back spin, sideways is side spin." aria-valuenow={Math.round(spin[1] * 100)} aria-valuemin={-100} aria-valuemax={100} aria-valuetext={`side ${spin[0]}, top ${spin[1]}`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dial(e); }} onPointerMove={dial}
              onDoubleClick={() => setSpin([0, 0])}
              className="relative size-14 shrink-0 touch-none rounded-full bg-cream/90 shadow-inner ring-2 ring-white/30">
              <span className="absolute inset-x-0 top-1/2 h-px bg-black/15" /><span className="absolute inset-y-0 left-1/2 w-px bg-black/15" />
              <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-deep ring-1 ring-white" style={{ left: `${50 + spin[0] * 38}%`, top: `${50 - spin[1] * 38}%` }} />
            </div>
            <span className="w-20 leading-tight">Spin<br />{spin[0] === 0 && spin[1] === 0 ? "none" : `${spin[1] > 0.1 ? "top " : spin[1] < -0.1 ? "back " : ""}${spin[0] > 0.1 ? "right" : spin[0] < -0.1 ? "left" : ""}`}</span>
          </div>
        </div>
      ) : null}
      <p className="text-center text-xs text-cream/60">{myTurn ? (s.inhand ? "Tap the table to place the white ball, then drag back from anywhere to aim." : "Drag back from anywhere. The farther you pull, the harder the shot. Let go to shoot.") : `${partner.displayName} is lining up. Watch their shot.`}</p>
    </div>
  );
}
