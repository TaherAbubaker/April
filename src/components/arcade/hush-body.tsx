"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { HuState } from "@/features/arcade/classics";
import { bfs, clearLine, firstStep, GARDENS, GH, GW, idx, makeGarden, rng, type Garden } from "@/features/arcade/hush";
import { openEar, type Ear } from "@/features/arcade/hush-audio";
import { openLive, type Live } from "@/features/arcade/live";
import { measureOffset } from "@/features/arcade/pond";
import { sfx } from "@/features/arcade/sfx";

/** Hush. Lost in a night garden together. You cannot see each other, but you can hear each other. The gardens come from seeds,
 *  so both players walk the same one. Everything you hear is worked out here from where you both are. */

const T = 28;
const CW = GW * T;
const CH = GH * T;
const STEP_MS = 150;
const CALL_MS = 1500;

interface Hud { left: number; pulse: boolean; callIn: number; link: "connecting" | "realtime" | "relay"; partnerHere: boolean }

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

export function HushBody(props: BodyProps<HuState>) {
  const { match, me, partner, act } = props;
  const s = match.state;
  const iAmReady = Boolean(s.ready?.[me.id]);
  const partnerReady = Boolean(s.ready?.[partner.id]);
  const active = match.status === "active";

  if (s.phase === "done") return <Done s={s} />;
  if (s.phase === "play" && s.go_at != null && active) return <Garden {...props} />;

  const between = s.phase === "between";
  const last = s.found[s.found.length - 1];
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4 pb-6 text-center" data-noshot>
      <div className="rounded-3xl bg-white/10 p-5 ring-1 ring-white/15">
        {between && last ? (
          <>
            <h2 className="font-display text-2xl font-bold">Found you!</h2>
            <p className="mt-2 text-sm text-cream/85">That took {fmt(last.ms)}. A star was lit where you met.</p>
            <p className="mt-2 text-sm text-cream/85">Next: {GARDENS[s.types[s.round + 1]].name}. {GARDENS[s.types[s.round + 1]].hint}</p>
          </>
        ) : (
          <>
            <h2 className="font-display text-2xl font-bold">Hush</h2>
            <p className="mt-2 text-sm text-cream/85">You are both lost in a night garden and cannot see each other. Put your headphones on and listen.</p>
            <ul className="mt-3 space-y-1 text-left text-sm text-cream/80">
              <li><b>The hum</b> gets louder as you get closer, and quieter behind bushes and walls.</li>
              <li><b>The heartbeat</b> quickens when you are near.</li>
              <li><b>The call</b> (space) tells your partner which way the first step is. It needs a short rest between calls.</li>
            </ul>
            <p className="mt-3 text-sm text-cream/85">Three gardens. Walk with the arrow keys or WASD, or the buttons.</p>
          </>
        )}
      </div>
      <button
        type="button"
        disabled={iAmReady || !active}
        onClick={() => { sfx.pop(); void act("hu_ready", {}); }}
        className="rounded-full bg-rose px-6 py-3 text-base font-bold text-white shadow-lg hover:bg-rose-deep disabled:opacity-60"
      >
        {iAmReady ? (partnerReady ? "Starting…" : `Waiting for ${partner.displayName}…`) : between ? "Next garden" : "I'm ready"}
      </button>
      <p className="text-xs text-cream/65">{partnerReady ? `${partner.displayName} is ready.` : `${partner.displayName} has not pressed ready yet.`}</p>
      {between ? null : <SoundLab />}
    </div>
  );
}

function Garden({ match, me, partner, supabase, reduceMotion }: BodyProps<HuState>) {
  const s = match.state;
  const goAt = s.go_at as number;
  const round = s.round;
  const type = s.types[round];
  const seed = s.seeds[round];
  const garden = useMemo(() => makeGarden(type, seed), [type, seed]);
  const iAmA = match.player_a === me.id;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState<Hud>({ left: 4000, pulse: false, callIn: 0, link: "connecting", partnerHere: false });
  const [arc, setArc] = useState(false);
  const arcRef = useRef(false);
  const stepRef = useRef<(dx: number, dy: number) => void>(() => undefined);
  const callRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    arcRef.current = arc;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dead = false;
    let offset = 0;
    const mine = { ...(iAmA ? garden.a : garden.b) };
    const hers = { ...(iAmA ? garden.b : garden.a) };
    const explored = new Set<number>();
    let calls = 0;
    let herCalls = 0;
    let lastCall = -1e9;
    let lastStep = 0;
    let lastSend = 0;
    let herSeen = 0;
    let everSeen = false;
    let arcUntil = 0;
    let arcDir: { dx: number; dy: number } | null = null;
    let foundSent = false;
    let dist = bfs(garden.walls, mine)[idx(hers.x, hers.y)];
    let pulseUntil = 0;
    let lastHud = 0;
    let raf = 0;
    const flowers = (() => {
      const r = rng(seed ^ 0x9e3779b9);
      return Array.from({ length: 60 }, () => ({ x: r() * CW, y: r() * CH, c: r() < 0.5 ? "#e7a3c0" : "#f2dc8a" }));
    })();
    const motes = Array.from({ length: 12 }, (_, i) => ({ x: ((i * 71) % GW) + 0.5, y: ((i * 37) % GH) + 0.5, p: i }));
    const ear: Ear | null = openEar();
    const live: Live = openLive(supabase, match.id, me.id, (m) => {
      const nx = Math.round(m.x), ny = Math.round(m.y);
      if (nx !== hers.x || ny !== hers.y) {
        hers.x = nx; hers.y = ny;
        dist = bfs(garden.walls, mine)[idx(hers.x, hers.y)];
        checkFound();
      }
      herSeen = performance.now();
      everSeen = true;
      if (typeof m.t === "number" && m.t > herCalls) {
        herCalls = m.t;
        const st = firstStep(garden.walls, mine, hers);
        arcDir = st;
        arcUntil = performance.now() + 2200;
        ear?.call(st ? st.dx * 0.9 : 0, st ? -st.dy : 0);
      }
    });
    void measureOffset(async () => {
      const { data } = await supabase.rpc("mp_clock");
      return typeof data === "number" ? data : data != null ? Number(data) : null;
    }).then((o) => { if (!dead) offset = o; });

    const send = (now: number) => {
      lastSend = now;
      live.send({ x: mine.x, y: mine.y, at: Date.now() + offset, t: calls });
    };
    function checkFound() {
      if (foundSent) return;
      const close = Math.max(Math.abs(mine.x - hers.x), Math.abs(mine.y - hers.y)) <= 1 && dist >= 0 && dist <= 2;
      if (!close) return;
      foundSent = true;
      void supabase.rpc("hu_found", { p_match: match.id, p_x: mine.x, p_y: mine.y }).then(() => undefined);
    }
    const started = () => Date.now() + offset - goAt >= 0;
    const tryStep = (dx: number, dy: number) => {
      const now = performance.now();
      if (!started() || now - lastStep < STEP_MS) return;
      const nx = mine.x + dx, ny = mine.y + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || garden.walls[idx(nx, ny)]) return;
      lastStep = now;
      mine.x = nx; mine.y = ny;
      dist = bfs(garden.walls, mine)[idx(hers.x, hers.y)];
      send(now);
      checkFound();
    };
    stepRef.current = tryStep;
    const doCall = () => {
      const now = performance.now();
      if (!started() || now - lastCall < CALL_MS) return;
      lastCall = now;
      calls++;
      send(now);
      ear?.call(0, 0);
    };
    callRef.current = doCall;

    const held = new Set<string>();
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === " ") { e.preventDefault(); doCall(); return; }
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s"].includes(k)) {
        e.preventDefault();
        held.add(k);
        // step right away, so a quick tap is never lost between two frames
        const dx = k === "arrowright" || k === "d" ? 1 : k === "arrowleft" || k === "a" ? -1 : 0;
        const dy = k === "arrowdown" || k === "s" ? 1 : k === "arrowup" || k === "w" ? -1 : 0;
        tryStep(dx, dy);
      }
    };
    const ku = (e: KeyboardEvent) => held.delete(e.key.toLowerCase());
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    const frame = (now: number) => {
      if (dead) return;
      const elapsed = Date.now() + offset - goAt;
      const hx = (held.has("arrowright") || held.has("d") ? 1 : 0) - (held.has("arrowleft") || held.has("a") ? 1 : 0);
      const hy = (held.has("arrowdown") || held.has("s") ? 1 : 0) - (held.has("arrowup") || held.has("w") ? 1 : 0);
      if (hx) tryStep(hx, 0); else if (hy) tryStep(0, hy);
      if (now - lastSend > 450 && elapsed > -3000) send(now);

      const wall = !clearLine(garden.walls, mine, hers);
      const t = now / 1000;
      ear?.update({ dist, wall, rain: type === "rain", wind: type === "wind", time: t });
      if (ear?.beat(now, dist)) pulseUntil = now + 160;

      // what I can see: a little light around me
      const vis = type === "fireflies" ? 4.6 : 3.4;
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (Math.hypot(x - mine.x, y - mine.y) <= vis) explored.add(idx(x, y));

      ctx.fillStyle = "#06110f";
      ctx.fillRect(0, 0, CW, CH);
      for (let y = 0; y < GH; y++) {
        for (let x = 0; x < GW; x++) {
          const i = idx(x, y);
          if (!explored.has(i)) continue;
          const d = Math.hypot(x - mine.x, y - mine.y);
          const lit = d <= vis ? 1 - Math.max(0, d - 1.5) / (vis - 1.5 + 0.001) * 0.55 : 0.28;
          const px = x * T, py = y * T;
          if (garden.walls[i]) {
            ctx.fillStyle = type === "cave" ? "#4a4560" : type === "hedge" ? "#1f5a3a" : "#2a6b46";
            ctx.fillRect(px, py, T, T);
            ctx.fillStyle = type === "cave" ? "#625c7c" : "#2f7d52";
            ctx.fillRect(px + 3, py + 3, T - 10, T - 12);
            ctx.fillStyle = "rgba(0,0,0,0.25)";
            ctx.fillRect(px, py + T - 5, T, 5);
          } else {
            ctx.fillStyle = type === "cave" ? "#2c2a3a" : "#16402c";
            ctx.fillRect(px, py, T, T);
            ctx.fillStyle = "rgba(255,255,255,0.03)";
            ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
          }
          ctx.fillStyle = `rgba(6,17,15,${1 - lit})`;
          ctx.fillRect(px, py, T, T);
        }
      }
      if (type !== "cave") for (const f of flowers) {
        const tx = Math.floor(f.x / T), ty = Math.floor(f.y / T);
        if (!explored.has(idx(tx, ty)) || garden.walls[idx(tx, ty)]) continue;
        ctx.fillStyle = f.c;
        ctx.globalAlpha = Math.hypot(tx - mine.x, ty - mine.y) <= vis ? 0.9 : 0.35;
        ctx.fillRect(f.x, f.y, 3, 3);
        ctx.globalAlpha = 1;
      }
      if (type === "fireflies" && !reduceMotion) for (const m of motes) {
        const fx = (m.x + Math.sin(t * 0.5 + m.p) * 0.6) * T, fy = (m.y + Math.cos(t * 0.4 + m.p * 2) * 0.6) * T;
        if (!explored.has(idx(Math.floor(fx / T), Math.floor(fy / T)))) continue;
        const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 14);
        g.addColorStop(0, "rgba(255,240,150,0.9)");
        g.addColorStop(1, "rgba(255,240,150,0)");
        ctx.fillStyle = g;
        ctx.fillRect(fx - 14, fy - 14, 28, 28);
      }
      if (type === "rain" && !reduceMotion) {
        ctx.strokeStyle = "rgba(170,210,240,0.25)";
        for (let i = 0; i < 40; i++) {
          const rx = (i * 53 + t * 120) % CW, ry = (i * 97 + t * 380) % CH;
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 9); ctx.stroke();
        }
      }

      // my partner: only a glow when they are very close (further in the firefly meadow)
      const sees = clearLine(garden.walls, mine, hers) && Math.hypot(hers.x - mine.x, hers.y - mine.y) <= (type === "fireflies" ? 4.2 : 2.2);
      if (sees) {
        const g = ctx.createRadialGradient(hers.x * T + T / 2, hers.y * T + T / 2, 0, hers.x * T + T / 2, hers.y * T + T / 2, 26);
        g.addColorStop(0, "rgba(255,211,106,0.95)");
        g.addColorStop(1, "rgba(255,211,106,0)");
        ctx.fillStyle = g;
        ctx.fillRect(hers.x * T - 20, hers.y * T - 20, T + 40, T + 40);
        ctx.fillStyle = "#fff3c4";
        ctx.fillRect(hers.x * T + 9, hers.y * T + 9, 10, 10);
      }
      // me
      const mx = mine.x * T + T / 2, my = mine.y * T + T / 2;
      const flick = reduceMotion ? 1 : 0.9 + 0.1 * Math.sin(t * 7);
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, 34 * flick);
      g.addColorStop(0, "rgba(255,143,168,0.55)");
      g.addColorStop(1, "rgba(255,143,168,0)");
      ctx.fillStyle = g;
      ctx.fillRect(mx - 40, my - 40, 80, 80);
      ctx.fillStyle = "#ffe3ea";
      ctx.fillRect(mx - 5, my - 5, 10, 10);
      ctx.fillStyle = "#ff8fa8";
      ctx.fillRect(mx - 5, my + 2, 10, 5);

      // the listening aid
      if (arcRef.current && arcDir && now < arcUntil) {
        const ang = Math.atan2(arcDir.dy, arcDir.dx);
        ctx.strokeStyle = `rgba(255,236,170,${Math.min(1, (arcUntil - now) / 800)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(mx, my, 30, ang - 0.6, ang + 0.6);
        ctx.stroke();
      }

      if (now - lastHud > 150) {
        lastHud = now;
        setHud({ left: Math.max(0, -elapsed), pulse: now < pulseUntil, callIn: Math.max(0, CALL_MS - (now - lastCall)), link: live.mode(), partnerHere: everSeen && now - herSeen < 3000 });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      ear?.stop();
      live.close();
    };
    // the loop reads the rest from closures on purpose: it must not restart when the match row refreshes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garden, goAt, round, match.id, me.id]);

  const hold = (dx: number, dy: number) => {
    stepRef.current(dx, dy);
    const id = window.setInterval(() => stepRef.current(dx, dy), STEP_MS);
    const stop = () => { window.clearInterval(id); window.removeEventListener("pointerup", stop); window.removeEventListener("pointercancel", stop); };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };
  const pad = "grid size-12 place-items-center rounded-xl bg-white/12 text-cream ring-1 ring-white/20 active:bg-white/25";
  const info = GARDENS[type];
  const countdown = hud.left > 0 ? Math.ceil(hud.left / 1000) : 0;

  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-2 pb-4">
      <div className="w-full px-1" data-noshot>
        <div className="flex items-baseline justify-between">
          <span className="font-display text-lg font-bold">{info.name}</span>
          <span className="text-sm text-cream/70">Garden {round + 1} of {s.rounds}</span>
        </div>
        <p className="text-xs text-cream/75">{countdown ? `Starting in ${countdown}… ` : ""}{info.hint}</p>
      </div>
      <canvas ref={canvasRef} width={CW} height={CH} className="w-full rounded-3xl ring-1 ring-white/15" style={{ aspectRatio: `${CW} / ${CH}` }} aria-label="The garden at night. You see only a little light around you." />
      <div className="flex w-full items-center justify-between gap-3" data-noshot>
        <div className="grid grid-cols-3 gap-1">
          <span />
          <button type="button" className={pad} aria-label="Walk up" onPointerDown={() => hold(0, -1)}><ArrowUp className="size-5" /></button>
          <span />
          <button type="button" className={pad} aria-label="Walk left" onPointerDown={() => hold(-1, 0)}><ArrowLeft className="size-5" /></button>
          <button type="button" className={pad} aria-label="Walk down" onPointerDown={() => hold(0, 1)}><ArrowDown className="size-5" /></button>
          <button type="button" className={pad} aria-label="Walk right" onPointerDown={() => hold(1, 0)}><ArrowRight className="size-5" /></button>
        </div>
        <div className="flex flex-1 flex-col items-center gap-2">
          <span className={`text-2xl transition-transform ${hud.pulse ? "scale-125" : "scale-100"}`} aria-hidden>{hud.pulse ? "💗" : "🤍"}</span>
          <button
            type="button"
            onClick={() => callRef.current()}
            className="inline-flex items-center gap-2 rounded-full bg-rose px-6 py-3 font-bold text-white shadow-lg hover:bg-rose-deep"
          >
            <Volume2 className="size-5" aria-hidden /> Call (space)
          </button>
          <div className="h-1 w-24 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-rose" style={{ width: `${100 - (hud.callIn / CALL_MS) * 100}%` }} /></div>
          <label className="flex items-center gap-2 text-xs text-cream/80">
            <input type="checkbox" checked={arc} onChange={(e) => setArc(e.target.checked)} /> Show an arc when {partner.displayName} calls
          </label>
        </div>
      </div>
      <p className="text-xs text-cream/60" data-noshot>
        {hud.link === "relay" ? "Slow connection mode. " : ""}{!hud.partnerHere ? `${partner.displayName} has not moved yet.` : ""}
      </p>
    </div>
  );
}

function Done({ s }: { s: HuState }) {
  const total = s.found.reduce((n, f) => n + f.ms, 0);
  const pts = s.found.map((f) => [(f.x / (GW - 1)) * 84 + 8, (f.y / (GH - 1)) * 60 + 14] as const);
  const bg = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 34 }, () => [r() * 100, r() * 80, 0.4 + r() * 0.8] as const);
  }, []);
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-3 pb-6 text-center">
      <h2 className="font-display text-2xl font-bold">Your constellation</h2>
      <svg viewBox="0 0 100 80" className="w-full rounded-3xl ring-1 ring-white/15" style={{ background: "radial-gradient(ellipse at 50% 30%, #1d3a4f 0%, #08141d 85%)" }} role="img" aria-label="A constellation made of the places you found each other">
        {bg.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r * 0.5} fill="#fff7ea" opacity={0.5} />)}
        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#ffd36a" strokeWidth="0.5" strokeDasharray="1.5 1.5" opacity={0.8} />
        {pts.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={5} fill="#ffd36a" opacity={0.18} />
            <circle cx={x} cy={y} r={2.2} fill="#fff3c4" />
          </g>
        ))}
      </svg>
      <ul className="w-full space-y-1 text-sm">
        {s.found.map((f) => (
          <li key={f.round} className="flex justify-between rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
            <span>{GARDENS[s.types[f.round]].name}</span>
            <span className="font-bold">{fmt(f.ms)}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-cream/70">All three gardens in {fmt(total)}. You found each other every time.</p>
    </div>
  );
}

/** Try the garden's sounds before you play. These are the very same sounds the game uses. */
function SoundLab() {
  const [open, setOpen] = useState(false);
  const [dist, setDist] = useState(12);
  const [wall, setWall] = useState(false);
  const [rain, setRain] = useState(false);
  const [wind, setWind] = useState(false);
  const [hum, setHum] = useState(false);
  const [beat, setBeat] = useState(false);
  const earRef = useRef<Ear | null>(null);
  const live = useRef({ dist, wall, rain, wind, hum, beat });

  useEffect(() => {
    live.current = { dist, wall, rain, wind, hum, beat };
  });
  useEffect(() => {
    if (!open || (!hum && !beat)) return;
    const ear = openEar();
    earRef.current = ear;
    if (!ear) return;
    let raf = 0;
    const loop = (now: number) => {
      const v = live.current;
      ear.setHum(v.hum);
      ear.update({ dist: v.dist, wall: v.wall, rain: v.rain, wind: v.wind, time: now / 1000 });
      if (v.beat) ear.beat(now, v.dist);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ear.stop(); earRef.current = null; };
  }, [open, hum, beat]);

  const call = (pan: number, up: number) => {
    const e = earRef.current ?? openEar();
    e?.call(pan, up);
    if (!earRef.current && e) window.setTimeout(() => e.stop(), 1500);
  };
  const btn = "rounded-full bg-white/12 px-3 py-1.5 text-xs font-bold text-cream ring-1 ring-white/20 hover:bg-white/20";
  return (
    <div className="w-full rounded-2xl bg-white/8 p-3 text-left ring-1 ring-white/15">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-sm font-bold text-cream" aria-expanded={open}>
        {open ? "Hide the sound lab" : "Try the sounds first (sound lab)"}
      </button>
      {open ? (
        <div className="mt-3 space-y-3 text-sm text-cream/85">
          <p className="text-xs text-cream/70">Headphones on. Move the slider to hear the garden from near and far.</p>
          <label className="block">
            Walking distance: {dist} steps
            <input type="range" min={0} max={30} value={dist} onChange={(e) => setDist(Number(e.target.value))} className="mt-1 w-full" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} aria-pressed={hum} onClick={() => setHum((v) => !v)}>{hum ? "Hum on" : "Hum off"}</button>
            <button type="button" className={btn} aria-pressed={beat} onClick={() => setBeat((v) => !v)}>{beat ? "Heartbeat on" : "Heartbeat off"}</button>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            <label><input type="checkbox" checked={wall} onChange={(e) => setWall(e.target.checked)} /> A wall between us</label>
            <label><input type="checkbox" checked={rain} onChange={(e) => setRain(e.target.checked)} /> Rain</label>
            <label><input type="checkbox" checked={wind} onChange={(e) => setWind(e.target.checked)} /> Wind</label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-cream/70">A call from the:</span>
            <button type="button" className={btn} onClick={() => call(-0.9, 0)}>left</button>
            <button type="button" className={btn} onClick={() => call(0.9, 0)}>right</button>
            <button type="button" className={btn} onClick={() => call(0, 1)}>above</button>
            <button type="button" className={btn} onClick={() => call(0, -1)}>below</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
