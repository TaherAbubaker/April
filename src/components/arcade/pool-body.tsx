"use client";

import { useEffect, useRef } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { PlState } from "@/features/arcade/classics";
import { H, MAX_SPEED, POCKETS, POCKET_R, R, W, aimGuide, cueSpotOk, simulate, type Balls, type ShotResult } from "@/features/arcade/pool";
import { IDENTITY, paintBall, roll, startOrientation, toView, type Mat3 } from "@/features/arcade/pool-ball";
import { sfx } from "@/features/arcade/sfx";

const M = 38; // rail
const VW = W + 2 * M;
const VH = H + 2 * M;
const COLORS = ["#fff7ea", "#f2c824", "#2f5fd0", "#d8362f", "#6a2fb0", "#f08a24", "#2f9a52", "#8a2a2a", "#161616"];
const colorOf = (n: number) => COLORS[n <= 8 ? n : n - 8];
const PULL = 230; // pixels of pull (in table units) for full power

interface Anim { frames: ShotResult["frames"]; hits: ShotResult["hits"]; start: number; next: number; final: Balls }

export function PoolBody({ match, me, partner, busy, act, reduceMotion }: BodyProps<PlState>) {
  const s = match.state;
  const myTurn = match.status === "active" && match.turn === me.id;
  const canvas = useRef<HTMLCanvasElement>(null);

  // everything the draw loop and handlers need, kept current after each render
  const live = useRef({ s, myTurn, busy, me, reduceMotion, finished: match.status !== "active" });
  useEffect(() => { live.current = { s, myTurn, busy, me, reduceMotion, finished: match.status !== "active" }; });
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
    const r = simulate(l.from, l.vx, l.vy);
    anim.current = { frames: r.frames, hits: r.hits, start: performance.now(), next: 0, final: s.balls };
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
      const vx = Math.round((dx / len) * power * MAX_SPEED * 100) / 100;
      const vy = Math.round((dy / len) * power * MAX_SPEED * 100) / 100;
      const placed = L.s.inhand ? start["0"] : null;
      const r = simulate(start, vx, vy);
      played.current = (L.s.shots ?? 0) + 1;
      anim.current = { frames: r.frames, hits: r.hits, start: performance.now(), next: 0, final: r.final };
      void actRef.current("pl_shoot", { p_vx: vx, p_vy: vy, p_balls: r.final, p_first: r.first, p_cue: placed });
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
          if (h.kind === "clack") sfx.clack(h.v); else if (h.kind === "rail") sfx.rail(h.v); else if (h.kind === "pocket") sfx.pocket(); else sfx.strike(h.v);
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
      // balls
      const ids = Object.keys(balls).map(Number).sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
      for (const id of ids) ball(id, balls[String(id)][0], balls[String(id)][1]);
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
            ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.beginPath(); ctx.arc(g.x, g.y, R, 0, 7); ctx.stroke();
            if (g.ball !== null) { ctx.strokeStyle = "rgba(255,230,140,0.9)"; ctx.beginPath(); ctx.moveTo(g.x + g.tx * R, g.y + g.ty * R); ctx.lineTo(g.x + g.tx * (R + 50), g.y + g.ty * (R + 50)); ctx.stroke(); }
            // the cue stick, pulled back
            const ux = dx / len, uy = dy / len;
            const back = 16 + power * 70;
            ctx.strokeStyle = "#e8c98a"; ctx.lineWidth = 6; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(c[0] - ux * back, c[1] - uy * back); ctx.lineTo(c[0] - ux * (back + 230), c[1] - uy * (back + 230)); ctx.stroke();
            // power
            ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(W - 14, 20, 8, H - 40);
            ctx.fillStyle = power > 0.8 ? "#e2574c" : power > 0.45 ? "#f2c36b" : "#8fd3c0"; ctx.fillRect(W - 14, 20 + (H - 40) * (1 - power), 8, (H - 40) * power);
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

  return (
    <div className="flex w-full max-w-3xl flex-col items-center gap-2 select-none">
      <div className="grid w-full grid-cols-2 gap-2 text-sm">
        {[me, partner].map((p) => (
          <div key={p.id} className={`rounded-2xl px-3 py-2 ring-1 ${match.turn === p.id ? "bg-white/15 ring-sun" : "bg-black/25 ring-white/10"}`}>
            <p className="flex items-center justify-between font-bold"><span>{p.displayName}</span><span className="text-xs font-normal text-cream/70">{label(p.id)}</span></p>
            <p className="mt-1 flex min-h-4 flex-wrap gap-1" aria-label="Potted balls">
              {tray(p.id).map((n) => <span key={n} className="grid size-4 place-items-center rounded-full text-[8px] font-bold text-white" style={{ background: n > 8 ? "linear-gradient(#fff7ea 30%, " + colorOf(n) + " 30% 70%, #fff7ea 70%)" : colorOf(n), color: n > 8 ? "#111" : "#fff" }}>{n}</span>)}
            </p>
          </div>
        ))}
      </div>
      <canvas ref={canvas} data-pool className="aspect-[876/476] w-full touch-none rounded-2xl ring-1 ring-white/15" role="img" aria-label="Pool table. Drag back to aim and set power, let go to shoot." />
      {note ? <p className="rounded-full bg-rose-deep/80 px-4 py-1 text-sm font-bold">{note}</p> : null}
      <p className="text-center text-xs text-cream/60">{myTurn ? (s.inhand ? "Tap the table to place the white ball, then drag back from anywhere to aim." : "Drag back from anywhere. The farther you pull, the harder the shot. Let go to shoot.") : `${partner.displayName} is lining up. Watch their shot.`}</p>
    </div>
  );
}
