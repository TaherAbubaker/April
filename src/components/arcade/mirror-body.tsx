"use client";

import { useEffect, useRef, useState } from "react";
import { BraidPicture } from "@/components/arcade/braid-picture";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { MpState } from "@/features/arcade/classics";
import { openLive, type Live } from "@/features/arcade/live";
import { ACTS, actAt, chime, emptyTrail, finishTrail, measureOffset, noteOf, openVoice, SAMPLE_MS, SAMPLES, TOTAL_MS } from "@/features/arcade/pond";
import { sfx } from "@/features/arcade/sfx";

/** Mirror Pond. Two fireflies, four acts. Positions are 0..100 on both axes. The browser records each player's own path and
 *  sends it once at the end; the server scores the two paths against each other. Everything live here is only for looking at. */

const W = 640;
const H = 420;
const ROSE = "#ff8fa8";
const GOLD = "#ffd36a";

interface Hud {
  act: number;
  left: number;
  into: number;
  meter: number;
  lotus: number;
  inTune: boolean;
  link: "connecting" | "realtime" | "relay";
  partnerHere: boolean;
}

const PADS = [[90, 330, 34], [520, 90, 40], [330, 360, 28], [570, 300, 30], [60, 120, 26], [250, 70, 22], [430, 230, 20]];
const REEDS = [24, 52, 80, 560, 590, 616, 330, 352];

export function MirrorBody({ match, me, partner, act, supabase, reduceMotion }: BodyProps<MpState>) {
  const s = match.state;
  const iAmA = match.player_a === me.id;
  const active = match.status === "active";
  const playing = active && s.phase === "play" && s.go_at != null;
  const iAmReady = Boolean(s.ready?.[me.id]);
  const partnerReady = Boolean(s.ready?.[partner.id]);
  const iSubmitted = Boolean(s.submitted?.[me.id]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState<Hud>({ act: -1, left: 5000, into: 0, meter: 0, lotus: 0, inTune: false, link: "connecting", partnerHere: false });
  const submittedRef = useRef(iSubmitted);
  const goAt = s.go_at;

  useEffect(() => {
    submittedRef.current = iSubmitted;
  });

  useEffect(() => {
    if (!playing || goAt == null) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let offset = 0;
    let dead = false;
    const pos = { x: 50, y: 50 };
    const target = { x: 50, y: 50 };
    const pp = { x: 50, y: 50 };
    const pt = { x: 50, y: 50 };
    let partnerSeen = 0;
    let everSeen = false;
    const myHist: { x: number; y: number; at: number }[] = [];
    const herHist: { x: number; y: number; at: number }[] = [];
    const rec = emptyTrail();
    const lotus: { x: number; y: number; born: number; note: number }[] = [];
    const sparks: { x: number; y: number; born: number }[] = [];
    let sync = 0;
    let lastSendAt = 0;
    let lastHud = 0;
    let lastTry = 0;
    let meter = 0;
    let lastChime = 0;
    let inTune = false;
    let voiceMine: ReturnType<typeof openVoice> = null;
    let voiceHers: ReturnType<typeof openVoice> = null;
    let prevAct = -2;
    let prev = performance.now();
    let raf = 0;
    const live: Live = openLive(supabase, match.id, me.id, (m) => {
      pt.x = m.x;
      pt.y = m.y;
      partnerSeen = performance.now();
      everSeen = true;
    });

    void measureOffset(async () => {
      const { data } = await supabase.rpc("mp_clock");
      return typeof data === "number" ? data : data != null ? Number(data) : null;
    }).then((o) => { if (!dead) offset = o; });

    const toLocal = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      target.x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      target.y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    };
    const onMove = (e: PointerEvent) => toLocal(e);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onMove);
    const keys = new Set<string>();
    const onKey = (e: KeyboardEvent, down: boolean) => {
      const k = e.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s"].includes(k)) {
        e.preventDefault();
        if (down) keys.add(k); else keys.delete(k);
      }
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    const glow = (x: number, y: number, r: number, color: string, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color + Math.round(a * 255).toString(16).padStart(2, "0"));
      g.addColorStop(1, color + "00");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const px = (v: number) => (v / 100) * W;
    const py = (v: number) => (v / 100) * H;

    const frame = (nowMs: number) => {
      if (dead) return;
      const dt = Math.min(0.05, (nowMs - prev) / 1000);
      prev = nowMs;
      const server = Date.now() + offset;
      const elapsed = server - goAt;
      const an = actAt(elapsed);

      // keys
      const kx = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0);
      const ky = (keys.has("arrowdown") || keys.has("s") ? 1 : 0) - (keys.has("arrowup") || keys.has("w") ? 1 : 0);
      if (kx || ky) {
        target.x = Math.max(0, Math.min(100, target.x + kx * 60 * dt));
        target.y = Math.max(0, Math.min(100, target.y + ky * 60 * dt));
      }
      const ox = pos.x, oy = pos.y;
      const k = 1 - Math.pow(0.0008, dt);
      pos.x += (target.x - pos.x) * k;
      pos.y += (target.y - pos.y) * k;
      const kp = 1 - Math.pow(0.002, dt);
      pp.x += (pt.x - pp.x) * kp;
      pp.y += (pt.y - pp.y) * kp;
      const speedMine = Math.hypot(pos.x - ox, pos.y - oy) / Math.max(dt, 0.001); // units per second

      // record my own path on the five-a-second grid
      if (an.act >= 0 && an.act < 4) {
        const key = ACTS[an.act].key;
        const idx = Math.floor(an.into / SAMPLE_MS);
        while (rec[key].length <= idx && rec[key].length < SAMPLES[key]) rec[key].push([Math.round(pos.x), Math.round(pos.y)]);
      }

      // tell my partner where I am, about ten times a second
      if (nowMs - lastSendAt > 100) {
        lastSendAt = nowMs;
        live.send({ x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10, at: server });
      }
      myHist.push({ x: pos.x, y: pos.y, at: nowMs });
      herHist.push({ x: pp.x, y: pp.y, at: nowMs });
      while (myHist.length && nowMs - myHist[0].at > 1200) myHist.shift();
      while (herHist.length && nowMs - herHist[0].at > 1200) herHist.shift();

      // acts change: sound and instructions
      if (an.act !== prevAct) {
        if (an.act === 3) { voiceMine = openVoice(); voiceHers = openVoice(); }
        if (prevAct === 3) { voiceMine?.stop(); voiceHers?.stop(); voiceMine = voiceHers = null; }
        if (an.act >= 0 && an.act <= 3) sfx.pop();
        prevAct = an.act;
      }

      // follow: how close is the follower to the leader's light
      const leaderIsMe = an.act === 0 ? iAmA : an.act === 1 ? !iAmA : false;
      const leaderIsHer = (an.act === 0 || an.act === 1) && !leaderIsMe;
      if (an.act === 0 || an.act === 1) {
        const leadHist = leaderIsMe ? myHist : herHist;
        const fol = leaderIsMe ? pp : pos;
        let best = 1e9;
        for (const h of leadHist) if (nowMs - h.at <= 500) best = Math.min(best, Math.hypot(h.x - fol.x, h.y - fol.y));
        const want = Math.max(0, 1 - best / 30);
        meter += (want - meter) * Math.min(1, dt * 4);
        if (meter > 0.85 && nowMs - lastChime > 2500 && !reduceMotion) { lastChime = nowMs; chime(Math.floor(an.into / 4000)); }
      }

      // together: same direction, close, both moving. Lotuses bloom.
      const speedHers = Math.hypot(pp.x - (herHist[0]?.x ?? pp.x), pp.y - (herHist[0]?.y ?? pp.y));
      if (an.act === 2) {
        const a0 = myHist[0], b0 = herHist[0];
        let ok = false;
        if (a0 && b0) {
          const ax = pos.x - a0.x, ay = pos.y - a0.y, bx = pp.x - b0.x, by = pp.y - b0.y;
          const sa = Math.hypot(ax, ay), sb = Math.hypot(bx, by);
          ok = sa > 3 && sb > 3 && (ax * bx + ay * by) / (sa * sb) >= 0.5 && Math.hypot(pos.x - pp.x, pos.y - pp.y) <= 35;
        }
        sync = Math.max(0, Math.min(1, sync + (ok ? dt / 1.6 : -dt / 2.5)));
        if (sync >= 1 && lotus.length < 14) {
          lotus.push({ x: (pos.x + pp.x) / 2, y: (pos.y + pp.y) / 2, born: nowMs, note: lotus.length });
          chime(lotus.length);
          sync = 0.25;
        }
        meter = sync;
      }

      // strings: left-right is the note, up-down is the volume
      if (an.act === 3) {
        voiceMine?.set(pos.x, pos.y, speedMine > 2);
        voiceHers?.set(pp.x, pp.y, speedHers > 2 && nowMs - partnerSeen < 1500);
        inTune = noteOf(pos.x) === noteOf(pp.x) && speedMine > 2 && speedHers > 2;
        if (inTune && Math.random() < 0.3 && !reduceMotion) sparks.push({ x: (pos.x + pp.x) / 2, y: (pos.y + pp.y) / 2, born: nowMs });
        meter += ((inTune ? 1 : 0) - meter) * Math.min(1, dt * 4);
      }

      // send my path once all four acts are over (and again if it did not go through)
      if (elapsed >= TOTAL_MS + 400 && !submittedRef.current && nowMs - lastTry > 3000) {
        lastTry = nowMs;
        void act("mp_submit", { p_trail: finishTrail(rec) });
      }

      // ---- draw ----
      const t = nowMs / 1000;
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#102a38");
      bg.addColorStop(1, "#1d4a5a");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 18; i++) {
        const sx = (i * 97) % W, sy = (i * 53) % 140;
        ctx.fillStyle = `rgba(255,247,234,${0.25 + 0.2 * Math.sin(t * 1.3 + i)})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
      if (!reduceMotion) {
        ctx.strokeStyle = "rgba(180,225,240,0.08)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(W / 2, H / 2, 80 + ((t * 18 + i * 70) % 280), 40 + ((t * 9 + i * 35) % 140), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      for (const [x, y, r] of PADS) {
        ctx.fillStyle = "#2f6b54";
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#3f8a6a";
        ctx.beginPath();
        ctx.ellipse(x - 2, y - 2, r * 0.8, r * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#1b4a3a";
      for (const x of REEDS) ctx.fillRect(x, H - 46 + (x % 7), 3, 46);

      if (an.act === 3) {
        for (let i = 0; i < 5; i++) {
          const here = noteOf(pos.x) === i || noteOf(pp.x) === i;
          ctx.fillStyle = `rgba(255,236,170,${here ? 0.16 : 0.05})`;
          ctx.fillRect(i * (W / 5) + 2, 0, W / 5 - 4, H);
        }
      }

      for (const l of lotus) {
        const age = Math.min(1, (nowMs - l.born) / 900);
        const x = px(l.x), y = py(l.y);
        for (let p = 0; p < 8; p++) {
          const ang = (p / 8) * Math.PI * 2;
          ctx.fillStyle = p % 2 ? "#ffb3c6" : "#ff8fa8";
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(ang) * 9 * age, y + Math.sin(ang) * 5 * age, 7 * age, 3.4 * age, ang, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#ffe08a";
        ctx.beginPath();
        ctx.arc(x, y, 3.5 * age, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        const a = 1 - (nowMs - sp.born) / 700;
        if (a <= 0) { sparks.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(255,236,170,${a})`;
        ctx.fillRect(px(sp.x) + Math.sin(sp.born + i) * 12, py(sp.y) - (1 - a) * 22, 3, 3);
      }

      const drawTrail = (hist: typeof myHist, color: string) => {
        hist.forEach((h, i) => {
          const a = (i / hist.length) * 0.35;
          glow(px(h.x), py(h.y), 9, color, a);
        });
      };
      drawTrail(myHist, ROSE);
      drawTrail(herHist, GOLD);

      const firefly = (x: number, y: number, color: string, label: string, crown: boolean, dim: boolean) => {
        const flick = reduceMotion ? 1 : 0.85 + 0.15 * Math.sin(t * 9 + x);
        glow(px(x), py(y), (crown ? 34 : 26) * flick, color, dim ? 0.25 : 0.7);
        ctx.fillStyle = dim ? "#a09888" : "#fffbe8";
        ctx.fillRect(px(x) - 3, py(y) - 3, 6, 6);
        ctx.fillStyle = color;
        const wing = reduceMotion ? 0 : Math.sin(t * 30 + x) * 2;
        ctx.fillRect(px(x) - 9, py(y) - 6 + wing, 5, 3);
        ctx.fillRect(px(x) + 4, py(y) - 6 - wing, 5, 3);
        ctx.fillStyle = "rgba(255,247,234,0.85)";
        ctx.font = "bold 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(crown ? `${label} · leading` : label, px(x), py(y) - 20);
      };
      const hereNow = everSeen && nowMs - partnerSeen < 2000;
      firefly(pp.x, pp.y, GOLD, partner.displayName, leaderIsHer, !hereNow);
      firefly(pos.x, pos.y, ROSE, "You", leaderIsMe, false);

      if (nowMs - lastHud > 180) {
        lastHud = nowMs;
        setHud({ act: an.act, left: an.left, into: an.into, meter, lotus: lotus.length, inTune, link: live.mode(), partnerHere: hereNow });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onMove);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      voiceMine?.stop();
      voiceHers?.stop();
      live.close();
    };
    // the loop reads everything else from refs and closures on purpose: it must not restart when the match row refreshes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, goAt, match.id, me.id]);

  const names = { me: me.displayName, her: partner.displayName };

  if (s.phase === "done" && s.scores && s.trails) {
    const sc = s.scores;
    const braid = iAmA ? s.trails : s.trails;
    return (
      <div className="flex w-full max-w-xl flex-col items-center gap-3 pb-6 text-center">
        <h2 className="font-display text-2xl font-bold">The pond remembers</h2>
        <BraidPicture a={braid.a} b={braid.b} size={300} label={`The braid of ${names.me} and ${names.her}`} />
        <p className="text-sm text-cream/80">Rose is {iAmA ? names.me : names.her}, gold is {iAmA ? names.her : names.me}. This braid is kept in the Museum.</p>
        <dl className="grid w-full grid-cols-2 gap-2 text-sm">
          {[
            ["Following", Math.round((sc.follow_a + sc.follow_b) / 2)],
            ["Together", sc.together],
            ["Strings", sc.strings],
            ["Mirror Pond", sc.total],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
              <dt className="text-xs text-cream/70">{k}</dt>
              <dd className="font-display text-2xl font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-cream/65">{sc.total >= 35 ? "You moved like one." : "Still finding each other. Try again, slower."}</p>
      </div>
    );
  }

  if (!playing) {
    return (
      <div className="flex w-full max-w-md flex-col items-center gap-4 pb-6 text-center" data-noshot>
        <div className="rounded-3xl bg-white/10 p-5 ring-1 ring-white/15">
          <h2 className="font-display text-2xl font-bold">Mirror Pond</h2>
          <p className="mt-2 text-sm text-cream/85">Two fireflies on a dark pond, two minutes, four little acts. Put your headphones on and move your mouse, or use the arrow keys.</p>
          <ol className="mt-3 space-y-1 text-left text-sm text-cream/80">
            <li><b>Follow.</b> One of you leads, then the other. Stay on the light.</li>
            <li><b>Together.</b> Nobody leads. Move as one and lotuses bloom.</li>
            <li><b>Strings.</b> Left and right is your note. Find the same note.</li>
          </ol>
        </div>
        <button
          type="button"
          disabled={iAmReady || !active}
          onClick={() => { sfx.pop(); void act("mp_ready", {}); }}
          className="rounded-full bg-rose px-6 py-3 text-base font-bold text-white shadow-lg hover:bg-rose-deep disabled:opacity-60"
        >
          {iAmReady ? (partnerReady ? "Starting…" : `Waiting for ${names.her}…`) : "I'm ready"}
        </button>
        <p className="text-xs text-cream/65">{partnerReady ? `${names.her} is ready.` : `${names.her} has not pressed ready yet.`}</p>
      </div>
    );
  }

  const a = hud.act;
  const lead = a === 0 ? iAmA : a === 1 ? !iAmA : false;
  const line =
    a === -1
      ? `Starting in ${Math.ceil(hud.left / 1000)}. ${iAmA ? "You lead first." : `${names.her} leads first. Follow the gold light.`}`
      : a === 0 || a === 1
        ? lead ? `You lead. Drift slowly and clearly. ${names.her} will follow your light.` : `Follow ${names.her}'s light. Stay close to it.`
        : a === 2
          ? "No leader now. Move as one: same direction, close together. Lotuses bloom."
          : a === 3
            ? "Left and right is your note, up and down is the volume. Find the same note."
            : iSubmitted ? `Waiting for ${names.her}'s path…` : "Sending your path…";
  const frac = a >= 0 && a < 4 ? 1 - hud.left / (ACTS[a].secs * 1000) : a >= 4 ? 1 : 0;
  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-2 pb-4">
      <div className="w-full" data-noshot>
        <div className="flex items-baseline justify-between px-1 text-sm">
          <span className="font-display text-lg font-bold">{a >= 0 && a < 4 ? ACTS[a].name : a === -1 ? "Get ready" : "Done"}</span>
          <span className="text-cream/70">{a >= 0 && a < 4 ? `${Math.ceil(hud.left / 1000)} s` : ""}</span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-rose" style={{ width: `${Math.round(frac * 100)}%` }} />
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className="w-full cursor-none touch-none rounded-3xl ring-1 ring-white/15"
        style={{ aspectRatio: `${W} / ${H}` }}
        aria-label="The pond. Move your pointer or use the arrow keys to move your firefly."
      />
      <p className="min-h-10 text-center text-sm text-cream/90" data-noshot>{line}</p>
      <p className="text-xs text-cream/60" data-noshot>
        {a === 2 ? `${hud.lotus} lotus${hud.lotus === 1 ? "" : "es"} bloomed` : a === 3 ? (hud.inTune ? "In tune!" : "Find each other's note") : a === 0 || a === 1 ? `Closeness ${Math.round(hud.meter * 100)}%` : ""}
        {hud.link === "relay" ? " · slow connection mode" : ""}
        {!hud.partnerHere && a >= 0 ? ` · ${names.her} is out of sight` : ""}
      </p>
    </div>
  );
}
