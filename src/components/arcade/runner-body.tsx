"use client";

import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Heart, Coins } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { useSprites } from "@/components/arcade/walker";
import type { RnState } from "@/features/arcade/classics";
import { LANES, LIMIT_S, ROW_M, START_HEARTS, jumpHeight, newRun, press, rand, rowAt, score, speedAt, step, type Input, type RunState } from "@/features/arcade/runner";
import { buzz, sfx } from "@/features/arcade/sfx";

const VW = 360;
const VH = 520;
const HY = VH * 0.2;
const PY = VH * 0.84;
const ZMAX = 75;
const scaleAt = (z: number) => 1 / (1 + Math.max(z, -2) * 0.075);
const laneX = (lane: number, z: number) => VW / 2 + (lane - 1) * VW * 0.27 * scaleAt(z);
const rowY = (z: number) => HY + (PY - HY) * scaleAt(z);

function loadImg(src: string | undefined): HTMLImageElement | null {
  if (!src || typeof Image === "undefined") return null;
  const i = new Image();
  i.src = src;
  return i;
}

/** The skyline is fixed art, so it is drawn from a few hard-coded blocks. */
const SKY: [number, number, number][] = [[0, 26, 40], [30, 20, 28], [54, 34, 50], [92, 22, 34], [118, 30, 46], [152, 18, 30], [174, 36, 52], [214, 24, 36], [242, 30, 44], [276, 22, 32], [302, 34, 48], [340, 24, 36]];

const STARS: [number, number, number][] = Array.from({ length: 36 }, (_, i) => [(i * 97 + 13) % VW, (i * 53 + 7) % (HY - 24), 1 + (i % 3)]);

export function RunnerBody({ match, me, partner, act, supabase, reduceMotion }: BodyProps<RnState>) {
  const s = match.state;
  const mySprites = useSprites(me.avatar);
  const theirSprites = useSprites(partner.avatar);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({ hearts: START_HEARTS, coins: 0, dist: 0, left: LIMIT_S, count: 0, over: false });
  const phase = s.phase;
  const finished = match.status !== "active";

  // refs the loop reads (kept current by effects, never during render)
  const live = useRef<RnState["live"]>(s.live);
  const seen = useRef<{ d: number; at: number }>({ d: 0, at: 0 });
  const partnerDone = useRef<boolean>(false);
  useEffect(() => {
    live.current = s.live;
    const l = s.live?.[partner.id];
    if (l && l.d !== seen.current.d) seen.current = { d: l.d, at: performance.now() };
    partnerDone.current = Boolean(s.done?.[partner.id]);
  }, [s.live, s.done, partner.id]);

  const iDone = Boolean(s.done?.[me.id]);
  const running = phase === "run" && !iDone && !finished;

  useEffect(() => {
    if (!running) return;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const seed = s.seed;
    const run: RunState = newRun();
    const t0 = performance.now();
    const imgs = { me: [loadImg(mySprites?.idle), loadImg(mySprites?.walk0), loadImg(mySprites?.walk1)], them: [loadImg(theirSprites?.idle), loadImg(theirSprites?.walk0), loadImg(theirSprites?.walk1)] };
    let raf = 0;
    let last = t0;
    let lastReport = 0;
    let lastHud = 0;
    let finishedSent = false;
    let shake = 0;
    let countShown = 4;
    let ghost = 0;

    const fit = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      ctx.setTransform((r.width * dpr) / VW, 0, 0, (r.height * dpr) / VH, 0, 0);
      ctx.imageSmoothingEnabled = false;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);

    const input = (i: Input) => press(run, i);
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const m: Record<string, Input> = { arrowleft: "left", a: "left", arrowright: "right", d: "right", arrowup: "jump", w: "jump", " ": "jump", arrowdown: "slide", s: "slide" };
      if (m[k]) { e.preventDefault(); input(m[k]); }
    };
    window.addEventListener("keydown", key);
    (window as unknown as { __rn?: (i: Input) => void }).__rn = input;

    let sx = 0, sy = 0, st = 0;
    const down = (e: PointerEvent) => { sx = e.clientX; sy = e.clientY; st = performance.now(); };
    const up = (e: PointerEvent) => {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) { if (performance.now() - st < 300) input("jump"); return; }
      if (Math.abs(dx) > Math.abs(dy)) input(dx < 0 ? "left" : "right");
      else input(dy < 0 ? "jump" : "slide");
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointerup", up);


    // little puffs of dust, coin sparkles and debris
    const parts: { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }[] = [];
    const burst = (x: number, y: number, n: number, colors: string[], speed: number, up: number) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const life = 0.35 + Math.random() * 0.35;
        parts.push({ x, y, vx: Math.cos(a) * speed * (0.4 + Math.random()), vy: Math.sin(a) * speed * (0.4 + Math.random()) - up, life, max: life, color: colors[i % colors.length], size: 2 + Math.random() * 3 });
      }
    };
    let dustAt = 0;

    const quad = (l0: number, l1: number, z0: number, z1: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(laneX(l0, z0), rowY(z0)); ctx.lineTo(laneX(l1, z0), rowY(z0)); ctx.lineTo(laneX(l1, z1), rowY(z1)); ctx.lineTo(laneX(l0, z1), rowY(z1));
      ctx.fill();
    };

    /** A building, lamp post or tree beside the road. Decided only by its place along the course, so it never flickers. */
    const scenery = (side: -1 | 1, k: number, z: number) => {
      const sc = scaleAt(z);
      const kind = rand(seed + 7, k, side + 2);
      const x = laneX(side < 0 ? -1.05 : 3.05, z) + side * 8 * sc;
      const y = rowY(z);
      if (kind < 0.45) {
        const w = (46 + rand(seed + 9, k, side + 3) * 30) * sc, h = (90 + rand(seed + 11, k, side + 4) * 90) * sc;
        const left = side < 0 ? x - w : x;
        ctx.fillStyle = kind < 0.2 ? "#2d3a6e" : "#36447c"; ctx.fillRect(left, y - h, w, h);
        ctx.fillStyle = "#47589a"; ctx.fillRect(left, y - h, w, 4 * sc);
        for (let wy = 0; wy < 5; wy++) for (let wx = 0; wx < 3; wx++) {
          const on = rand(seed + 13, k * 20 + wy * 3 + wx, 5) < 0.55;
          ctx.fillStyle = on ? "#ffd98a" : "#1d2850";
          ctx.fillRect(left + (6 + wx * 14) * sc, y - h + (10 + wy * 16) * sc, 8 * sc, 9 * sc);
        }
      } else if (kind < 0.75) {
        ctx.fillStyle = "#4a5688"; ctx.fillRect(x - 1.5 * sc, y - 70 * sc, 3 * sc, 70 * sc);
        ctx.fillRect(x - (side < 0 ? 0 : 14) * sc, y - 70 * sc, 14 * sc, 3 * sc);
        const gl = ctx.createRadialGradient(x + (side < 0 ? 10 : -10) * sc, y - 66 * sc, 1, x + (side < 0 ? 10 : -10) * sc, y - 66 * sc, 26 * sc);
        gl.addColorStop(0, "rgba(255,226,150,0.75)"); gl.addColorStop(1, "rgba(255,226,150,0)");
        ctx.fillStyle = gl; ctx.fillRect(x - 30 * sc, y - 96 * sc, 60 * sc, 60 * sc);
      } else {
        ctx.fillStyle = "#5b3b34"; ctx.fillRect(x - 3 * sc, y - 22 * sc, 6 * sc, 22 * sc);
        ctx.fillStyle = "#2f6d62"; ctx.beginPath(); ctx.arc(x, y - 34 * sc, 20 * sc, 0, 7); ctx.fill();
        ctx.fillStyle = "#3f8a79"; ctx.beginPath(); ctx.arc(x - 6 * sc, y - 40 * sc, 12 * sc, 0, 7); ctx.fill();
      }
    };

    const sprite = (set: (HTMLImageElement | null)[], x: number, yFeet: number, sc: number, alpha: number, sliding: boolean, frame: number) => {
      const img = set[frame] ?? set[0];
      const w = 14 * sc, h = 22 * sc;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (img && img.complete) {
        if (sliding) { ctx.translate(x, yFeet); ctx.scale(1, 0.55); ctx.drawImage(img, -w / 2, -h, w, h); }
        else ctx.drawImage(img, x - w / 2, yFeet - h, w, h);
      } else { ctx.fillStyle = "#f2c36b"; ctx.fillRect(x - w / 2, yFeet - h, w, h); }
      ctx.restore();
    };

    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      const sp = speedAt(Math.max(0, run.time));
      ctx.save();
      if (shake > 0 && !reduceMotion) ctx.translate((Math.random() - 0.5) * shake * 10, (Math.random() - 0.5) * shake * 10);
      // sky: dusk with stars, a glowing moon, drifting clouds
      const g = ctx.createLinearGradient(0, 0, 0, HY + 20);
      g.addColorStop(0, "#141f4a"); g.addColorStop(0.55, "#5b4a86"); g.addColorStop(1, "#f0a070");
      ctx.fillStyle = g; ctx.fillRect(-10, -10, VW + 20, HY + 40);
      for (const [x, y, r] of STARS) { ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.6 + x); ctx.fillStyle = "#fff7ea"; ctx.fillRect(x, y, r * 0.9, r * 0.9); }
      ctx.globalAlpha = 1;
      const mg = ctx.createRadialGradient(VW * 0.78, HY - 28, 4, VW * 0.78, HY - 28, 46);
      mg.addColorStop(0, "rgba(255,240,190,0.9)"); mg.addColorStop(1, "rgba(255,240,190,0)");
      ctx.fillStyle = mg; ctx.fillRect(VW * 0.78 - 50, HY - 80, 100, 100);
      ctx.fillStyle = "#fff0bd"; ctx.beginPath(); ctx.arc(VW * 0.78, HY - 28, 16, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      for (let c = 0; c < 3; c++) { const cx = ((t * (4 + c * 2) + c * 140) % (VW + 80)) - 40; ctx.fillRect(cx, 20 + c * 22, 46 + c * 10, 7); ctx.fillRect(cx + 8, 15 + c * 22, 28, 7); }
      // two skylines that slide past at different speeds
      for (const [layer, shade, rate] of [[0, "#3a3566", 0.35], [1, "#26325a", 0.8]] as const) {
        const shift = (run.dist * rate) % VW;
        ctx.fillStyle = shade;
        for (const off of [-VW, 0]) for (const [x, w, h] of SKY) ctx.fillRect(x + off - shift + layer * 9, HY - h - (layer === 0 ? 14 : 0), w, h + (layer === 0 ? 14 : 0));
      }
      // road with kerbs and pavements
      ctx.fillStyle = "#2a3158"; ctx.fillRect(-10, HY, VW + 20, VH);
      quad(-1.2, -0.62, ZMAX, -2, "#56649a"); quad(2.62, 3.2, ZMAX, -2, "#56649a");
      quad(-0.62, -0.55, ZMAX, -2, "#aab6e6"); quad(2.55, 2.62, ZMAX, -2, "#aab6e6");
      for (let k = 0; k < 16; k++) {
        const z0 = ((k * 6 - run.dist) % 96 + 96) % 96;
        quad(-0.55, 2.55, z0, z0 + 3, k % 2 ? "#47548a" : "#3f4b80");
      }
      // lane dashes
      ctx.strokeStyle = "#cdd6ff"; ctx.lineWidth = 2.4;
      for (let k = 0; k < 14; k++) {
        const z = ((k * 6 - run.dist) % 84 + 84) % 84;
        for (const edge of [0.5, 1.5]) { const sc = scaleAt(z); ctx.globalAlpha = 0.5 * sc + 0.25; ctx.beginPath(); ctx.moveTo(laneX(edge, z), rowY(z)); ctx.lineTo(laneX(edge, z + 2.2), rowY(z + 2.2)); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
      // haze at the horizon hides where the road begins
      const hz = ctx.createLinearGradient(0, HY - 4, 0, HY + 60);
      hz.addColorStop(0, "rgba(240,160,112,0.85)"); hz.addColorStop(1, "rgba(240,160,112,0)");
      ctx.fillStyle = hz; ctx.fillRect(-10, HY - 4, VW + 20, 64);
      // scenery and things on the road, far to near
      const first = Math.floor(run.dist / ROW_M);
      for (let r = first + Math.ceil(ZMAX / ROW_M); r >= first - 1; r--) {
        if (r < 1) continue;
        const z = r * ROW_M - run.dist;
        if (z < -3 || z > ZMAX) continue;
        scenery(-1, r, z); scenery(1, r, z);
        const row = rowAt(seed, r);
        const sc = scaleAt(z);
        const y = rowY(z);
        for (let l = 0; l < LANES; l++) {
          const x = laneX(l, z);
          const o = row.obs[l];
          const w = VW * 0.21 * sc;
          if (o) { ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.beginPath(); ctx.ellipse(x, y + 1, w * 0.62, 5 * sc + 1, 0, 0, 7); ctx.fill(); }
          if (o === 1) {
            // low barrier: jump it
            ctx.fillStyle = "#f4a640"; ctx.fillRect(x - w / 2, y - 30 * sc, w, 22 * sc);
            ctx.fillStyle = "#fff7ea"; for (let q = 0; q < 4; q++) ctx.fillRect(x - w / 2 + (q * w) / 4 + w / 16, y - 30 * sc, w / 8, 22 * sc);
            ctx.fillStyle = "#6a5a50"; ctx.fillRect(x - w / 2 + 3 * sc, y - 8 * sc, 4 * sc, 8 * sc); ctx.fillRect(x + w / 2 - 7 * sc, y - 8 * sc, 4 * sc, 8 * sc);
            ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(x - w / 2, y - 30 * sc, w, 3 * sc);
          } else if (o === 2) {
            // overhead bar: slide under it
            ctx.fillStyle = "#b8c4f5"; ctx.fillRect(x - w / 2, y - 76 * sc, 5 * sc, 76 * sc); ctx.fillRect(x + w / 2 - 5 * sc, y - 76 * sc, 5 * sc, 76 * sc);
            ctx.fillStyle = "#e2574c"; ctx.fillRect(x - w / 2 - 3 * sc, y - 68 * sc, w + 6 * sc, 18 * sc);
            ctx.fillStyle = "#fff7ea"; for (let q = 0; q < 5; q++) ctx.fillRect(x - w / 2 - 3 * sc + q * (w + 6 * sc) / 5 + 2 * sc, y - 68 * sc, (w + 6 * sc) / 10, 18 * sc);
            ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(x - w / 2 - 3 * sc, y - 68 * sc, w + 6 * sc, 3 * sc);
          } else if (o === 3) {
            // a bus: change lane
            ctx.fillStyle = "#4b69c0"; ctx.fillRect(x - w / 2, y - 86 * sc, w, 80 * sc);
            ctx.fillStyle = "#7d97e6"; ctx.fillRect(x - w / 2, y - 86 * sc, w, 9 * sc);
            ctx.fillStyle = "#ffd98a"; ctx.fillRect(x - w / 2 + w * 0.1, y - 70 * sc, w * 0.8, 18 * sc);
            ctx.fillStyle = "#1c2a58"; for (let q = 0; q < 3; q++) ctx.fillRect(x - w / 2 + w * 0.13 + q * w * 0.27, y - 67 * sc, w * 0.2, 12 * sc);
            ctx.fillStyle = "#f4a640"; ctx.fillRect(x - w / 2, y - 40 * sc, w, 5 * sc);
            ctx.fillStyle = "#17203f"; ctx.fillRect(x - w / 2 + 4 * sc, y - 12 * sc, 12 * sc, 12 * sc); ctx.fillRect(x + w / 2 - 16 * sc, y - 12 * sc, 12 * sc, 12 * sc);
            ctx.fillStyle = "#fff3b0"; ctx.fillRect(x - w / 2 + 3 * sc, y - 28 * sc, 7 * sc, 6 * sc); ctx.fillRect(x + w / 2 - 10 * sc, y - 28 * sc, 7 * sc, 6 * sc);
          }
          if (row.coins[l]) {
            const spin = Math.max(0.18, Math.abs(Math.cos(t * 5 + l + r)));
            const bob = Math.sin(t * 4 + r) * 2 * sc;
            const cg = ctx.createRadialGradient(x, y - 24 * sc + bob, 2, x, y - 24 * sc + bob, 18 * sc);
            cg.addColorStop(0, "rgba(255,220,110,0.5)"); cg.addColorStop(1, "rgba(255,220,110,0)");
            ctx.fillStyle = cg; ctx.fillRect(x - 18 * sc, y - 42 * sc + bob, 36 * sc, 36 * sc);
            ctx.fillStyle = "#c79a1a"; ctx.beginPath(); ctx.ellipse(x, y - 24 * sc + bob, 10 * sc * spin, 10 * sc, 0, 0, 7); ctx.fill();
            ctx.fillStyle = "#f6d24a"; ctx.beginPath(); ctx.ellipse(x, y - 24 * sc + bob, 8 * sc * spin, 8 * sc, 0, 0, 7); ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fillRect(x - 4 * sc * spin, y - 29 * sc + bob, 3 * sc * spin, 5 * sc);
          }
        }
      }
      // my partner as a ghost
      const l = live.current?.[partner.id];
      if (l) {
        const sinceMs = Math.min(900, performance.now() - seen.current.at);
        const est = partnerDone.current ? l.d : seen.current.d + (speedAt(Math.max(0, t)) * sinceMs) / 1000;
        ghost = est - run.dist;
        if (ghost > -3 && ghost < ZMAX) {
          const gx = laneX(l.l, ghost), gy = rowY(ghost), gs = scaleAt(ghost);
          ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(gx, gy + 1, 20 * gs, 5 * gs, 0, 0, 7); ctx.fill();
          sprite(imgs.them, gx, gy, 5.2 * gs * 1.1, 0.6, false, Math.floor(t * 8) % 2 === 0 ? 1 : 2);
          ctx.fillStyle = "rgba(255,247,234,0.85)"; ctx.font = `bold ${Math.max(9, 12 * gs)}px ui-monospace, monospace`; ctx.textAlign = "center"; ctx.fillText(partner.displayName, gx, gy - 28 * 5.2 * gs * 1.1 * 0.8);
        }
      }
      // me: a soft shadow, a jump trail, dust
      const jh = jumpHeight(run.jump);
      const px = laneX(run.laneX, 0);
      const sway = reduceMotion || run.slide > 0 ? 0 : Math.sin(t * 9) * 1.2;
      ctx.fillStyle = "rgba(0,0,0,0.32)"; ctx.beginPath(); ctx.ellipse(px, PY + 2, 24 - jh * 9, 7 - jh * 2, 0, 0, 7); ctx.fill();
      if (jh > 0.15) { ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(px - 9, PY - jh * 46, 18, jh * 46); }
      const blink = run.hurt > 0 && Math.floor(run.hurt * 14) % 2 === 0;
      sprite(imgs.me, px, PY - jh * 46 + sway, 5.4, blink ? 0.35 : 1, run.slide > 0 && run.jump === 0, run.jump > 0 ? 0 : Math.floor(t * 9) % 2 === 0 ? 1 : 2);
      // particles
      for (let i = parts.length - 1; i >= 0; i--) {
        const q = parts[i];
        q.life -= 1 / 60; q.x += q.vx / 60; q.y += q.vy / 60; q.vy += 6;
        if (q.life <= 0) { parts.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, q.life / q.max);
        ctx.fillStyle = q.color; ctx.fillRect(q.x, q.y, q.size, q.size);
      }
      ctx.globalAlpha = 1;
      // speed lines when it gets quick
      if (!reduceMotion && sp > 9) {
        ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1.5;
        for (let q = 0; q < 8; q++) {
          const lx = ((q * 53 + 17) % VW), ly = ((t * 380 + q * 97) % (VH - HY)) + HY;
          ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 18 + (sp - 9) * 4); ctx.stroke();
        }
      }
      if (run.hurt > 1) { ctx.fillStyle = "rgba(226,87,76,0.25)"; ctx.fillRect(-10, -10, VW + 20, VH + 20); }
      ctx.restore();
      // a soft vignette
      const vg = ctx.createRadialGradient(VW / 2, VH * 0.55, VH * 0.35, VW / 2, VH * 0.55, VH * 0.8);
      vg.addColorStop(0, "rgba(8,10,28,0)"); vg.addColorStop(1, "rgba(8,10,28,0.45)");
      ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
      // countdown
      if (countShown > 0) {
        ctx.fillStyle = "rgba(10,14,30,0.55)"; ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = "#fff7ea"; ctx.textAlign = "center"; ctx.font = "bold 90px ui-monospace, monospace";
        ctx.fillText(countShown > 3 ? "" : countShown === 0 ? "GO" : String(countShown), VW / 2, VH * 0.45);
      }
      // partner marker when they are off screen
      if (l && (ghost >= ZMAX || ghost <= -3)) {
        ctx.fillStyle = "rgba(10,14,30,0.6)"; ctx.fillRect(VW / 2 - 70, VH - 28, 140, 22);
        ctx.fillStyle = "#fff7ea"; ctx.textAlign = "center"; ctx.font = "bold 13px ui-monospace, monospace";
        ctx.fillText(`${partner.displayName} ${ghost > 0 ? "+" : ""}${Math.round(ghost)} m`, VW / 2, VH - 12);
      }
    };

    const frame = (now: number) => {
      const wall = (now - t0) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const left = 3.4 - wall; // 3 seconds of countdown after the first frame
      const c = left > 2.4 ? 3 : left > 1.4 ? 2 : left > 0.4 ? 1 : left > 0 ? 0 : -1;
      if (c !== countShown && c >= 0) { if (c > 0) sfx.count(); else sfx.go(); }
      countShown = c < 0 ? -1 : c;
      if (left <= 0) {
        step(run, seed, dt);
        for (const e of run.events) {
          const fx = laneX(run.laneX, 0);
          if (e === "coin") { sfx.coin(); burst(fx, PY - 40, 9, ["#f6d24a", "#fff3b0", "#ffffff"], 90, 30); }
          else if (e === "hit") { sfx.hit(); shake = 1; buzz(60); burst(fx, PY - 40, 16, ["#e2574c", "#fff7ea", "#f4a640"], 150, 40); }
          else if (e === "jump") sfx.jump();
          else if (e === "slide" || e === "lane") sfx.whoosh();
        }
        run.events = [];
        if (run.jump === 0 && now - dustAt > 90 && !reduceMotion) { dustAt = now; burst(laneX(run.laneX, 0) + (Math.random() - 0.5) * 16, PY, 1, ["#b8c4f5", "#8b9bd0"], 24, 6); }
      }
      shake = Math.max(0, shake - dt * 3);
      draw(now);
      if (now - lastHud > 100) {
        lastHud = now;
        setHud({ hearts: run.hearts, coins: run.coins, dist: Math.floor(run.dist), left: Math.max(0, Math.ceil(LIMIT_S - run.time)), count: countShown, over: run.over });
      }
      if (left <= 0 && now - lastReport > 350 && !run.over) {
        lastReport = now;
        void supabase.rpc("rn_report", { p_match: match.id, p_dist: Math.floor(run.dist), p_lane: run.lane, p_hearts: run.hearts, p_coins: run.coins }).then(() => undefined);
      }
      if (run.over && !finishedSent) {
        finishedSent = true;
        sfx.fanfare();
        setHud((h) => ({ ...h, hearts: run.hearts, coins: run.coins, dist: Math.floor(run.dist), over: true }));
        void supabase.rpc("rn_report", { p_match: match.id, p_dist: Math.floor(run.dist), p_lane: run.lane, p_hearts: run.hearts, p_coins: run.coins }).then(() =>
          supabase.rpc("rn_done", { p_match: match.id, p_dist: Math.floor(run.dist), p_coins: run.coins }),
        );
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", key);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointerup", up);
      delete (window as unknown as { __rn?: unknown }).__rn;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the run starts once when the phase turns to "run"
  }, [running, mySprites, theirSprites]);

  // While I am done and they are not, keep asking the server to close the match once they go quiet.
  useEffect(() => {
    if (!iDone || finished) return;
    const id = setInterval(() => void supabase.rpc("rn_settle", { p_match: match.id }).then(() => undefined), 3000);
    return () => clearInterval(id);
  }, [iDone, finished, supabase, match.id]);

  const mine = s.done?.[me.id];
  const theirs = s.done?.[partner.id];
  const theirLive = s.live?.[partner.id];
  const press2 = (i: Input) => (window as unknown as { __rn?: (i: Input) => void }).__rn?.(i);

  if (phase === "ready" && !finished) {
    return (
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <p className="font-display text-xl font-semibold">Same course. Same moment.</p>
        <p className="text-sm text-cream/75">75 seconds, three hearts. Swipe left and right to change lane, up to jump, down to slide. Keys work too: arrows or WASD. Distance plus ten for every coin.</p>
        <button type="button" disabled={Boolean(s.ready?.[me.id])} onClick={() => void act("rn_ready", {})} className="rounded-full bg-rose px-8 py-3 text-lg font-bold text-white hover:bg-rose-deep disabled:opacity-60">
          {s.ready?.[me.id] ? `Waiting for ${partner.displayName}…` : "I'm ready"}
        </button>
        <p className="text-xs text-cream/60">{s.ready?.[partner.id] ? `${partner.displayName} is ready!` : ""}</p>
      </div>
    );
  }

  if (finished || iDone) {
    const a = mine?.score ?? score(hud.dist, hud.coins);
    return (
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <div className="grid w-full grid-cols-2 gap-3">
          {[{ n: me.displayName, d: mine }, { n: partner.displayName, d: theirs }].map(({ n, d }, i) => (
            <div key={n} className="rounded-2xl bg-[#2b2142] p-4 ring-1 ring-white/10">
              <p className="text-sm font-bold text-cream/75">{n}</p>
              <p className="font-pixel text-4xl text-sun">{d ? d.score : "…"}</p>
              <p className="text-xs text-cream/60">{d ? `${d.dist} m · ${d.coins} coins` : i === 1 && theirLive ? `still running · ${theirLive.d} m` : ""}</p>
            </div>
          ))}
        </div>
        {!finished ? <p className="text-sm text-cream/75">{theirs ? "Counting up…" : `Your score: ${a}. Waiting for ${partner.displayName} to finish…`}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-lg flex-col items-center gap-2 select-none">
      <div className="flex w-full items-center justify-between rounded-full bg-black/30 px-4 py-1.5 text-sm font-bold" aria-live="off">
        <span className="flex gap-0.5">{Array.from({ length: START_HEARTS }, (_, i) => <Heart key={i} className={`size-5 ${i < hud.hearts ? "fill-rose text-rose" : "text-white/25"}`} aria-hidden="true" />)}</span>
        <span className="flex items-center gap-1 text-sun"><Coins className="size-4" aria-hidden="true" />{hud.coins}</span>
        <span>{hud.dist} m</span>
        <span className="tabular-nums text-cream/70">{hud.left}s</span>
      </div>
      <div className="w-full" style={{ maxWidth: "calc(76vh * 360 / 520)" }}>
        <canvas ref={canvas} data-runner className="aspect-[360/520] w-full touch-none rounded-2xl bg-[#101a30] ring-1 ring-white/15" role="img" aria-label="Runner course. Swipe or use the arrow keys." />
      </div>
      <div className="grid w-full grid-cols-4 gap-2">
        {([["left", ChevronLeft, "Left"], ["jump", ChevronUp, "Jump"], ["slide", ChevronDown, "Slide"], ["right", ChevronRight, "Right"]] as const).map(([i, Icon, label]) => (
          <button key={i} type="button" aria-label={label} onPointerDown={() => press2(i)} className="grid place-items-center rounded-xl bg-white/10 py-2.5 active:bg-white/25"><Icon className="size-6" /></button>
        ))}
      </div>
      <p className="text-xs text-cream/60">{theirLive ? `${partner.displayName}: ${theirLive.d} m · ${theirLive.c} coins` : `${partner.displayName} is getting ready…`}</p>
    </div>
  );
}
