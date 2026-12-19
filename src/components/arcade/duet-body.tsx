"use client";

import { useEffect, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import type { DuState } from "@/features/arcade/classics";
import { Lock } from "lucide-react";
import { FALL_S, SONGS, SONG_ORDER, TIER, UNLOCK_PCT, applyHit, beatSec, chartFor, emptyTally, grade, midiHz, songLength, stars, type Grade, type Tally } from "@/features/arcade/duet";
import { sfx, synth } from "@/features/arcade/sfx";

const VW = 300;
const VH = 460;
const HIT_Y = VH * 0.84;
const LANE_COLORS = ["#f0a3b5", "#f2c36b", "#8fd3c0"];
const KEYS: Record<string, 0 | 1 | 2> = { a: 0, s: 1, d: 2, j: 0, k: 1, l: 2, arrowleft: 0, arrowdown: 1, arrowright: 2 };
const PART_NAME = ["Melody", "Harmony"];
const GRADE_TEXT: Record<Grade, string> = { perfect: "Perfect!", good: "Good", miss: "Miss" };

export function DuetBody({ match, me, partner, act, supabase }: BodyProps<DuState>) {
  const s = match.state;
  const song = SONGS[s.song] ?? SONGS[0];
  const part = (s.parts?.[me.id] ?? 0) as 0 | 1;
  const canvas = useRef<HTMLCanvasElement>(null);
  const finished = match.status !== "active";
  const iDone = Boolean(s.done?.[me.id]);
  const running = s.phase === "run" && !iDone && !finished;
  const [hud, setHud] = useState({ ...emptyTally(), left: 0, count: 3, grade: "" as string });

  const theirLive = useRef(s.live?.[partner.id]);
  const seenAt = useRef(0);
  useEffect(() => {
    theirLive.current = s.live?.[partner.id];
    seenAt.current = performance.now();
  }, [s.live, partner.id]);

  useEffect(() => {
    if (!running) return;
    const cv = canvas.current;
    const ctx2d = cv?.getContext("2d");
    if (!cv || !ctx2d) return;
    const chart = chartFor(song, part).map((n) => ({ ...n, hit: false, missed: false }));
    const total = chart.length;
    const b = beatSec(song);
    const ac = synth.ctx();
    const now = () => (ac ? ac.currentTime : performance.now() / 1000);
    const T0 = now() + 3 + FALL_S; // chart time 0
    // the whole backing track goes on the audio clock up front, so it cannot drift from the notes
    let master: GainNode | null = null;
    if (ac) {
      master = ac.createGain();
      master.connect(ac.destination);
      synth.setBus(master);
      const at = (beats: number) => T0 + beats * b;
      for (let bar = 0; bar < song.bars; bar++) {
        const ch = song.prog[bar % song.prog.length];
        for (const [i, off] of [0, ch.minor ? 3 : 4, 7, 12].entries()) synth.tone(ac, at(bar * 4), midiHz(ch.root + off + 12), 3.9 * b, "sine", i === 3 ? 0.012 : 0.03);
        for (let k = 0; k < 4; k++) {
          const t = at(bar * 4 + k);
          if (k % 2 === 0) synth.tone(ac, t, midiHz(ch.root), 1.6 * b, "triangle", 0.1);
          synth.tone(ac, t, 130, 0.1, "sine", k % 2 === 0 ? 0.22 : 0.0001 + 0.001, 45);
          synth.click(ac, t + b / 2, 7000, 0.05);
        }
      }
      for (const n of [...song.melody, ...song.harmony]) synth.tone(ac, at(n.t), midiHz(n.midi), Math.max(0.12, n.d * b), "square", 0.018);
    }

    let tally: Tally = emptyTally();
    let raf = 0, lastReport = 0, lastHud = 0, sent = false, lastCount = 4;
    let flash: { text: string; at: number; lane: number } | null = null;
    const pulses: { lane: number; at: number }[] = [];
    const end = chart[chart.length - 1].at + 1.8;

    const fit = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      ctx2d.setTransform((r.width * dpr) / VW, 0, 0, (r.height * dpr) / VH, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);

    const partnerStreak = () => {
      const l = theirLive.current;
      return Boolean(l && l.c >= 8 && performance.now() - seenAt.current < 2500);
    };

    const tap = (lane: 0 | 1 | 2) => {
      const t = now() - T0;
      pulses.push({ lane, at: performance.now() });
      let best = -1;
      for (let i = 0; i < chart.length; i++) {
        const n = chart[i];
        if (n.hit || n.missed || n.lane !== lane) continue;
        if (n.at - t > 0.2) break;
        if (Math.abs(n.at - t) <= 0.2 && (best < 0 || Math.abs(n.at - t) < Math.abs(chart[best].at - t))) best = i;
      }
      if (best < 0) return;
      const n = chart[best];
      const g = grade(n.at - t);
      if (g === "miss") return;
      n.hit = true;
      tally = applyHit(tally, g, partnerStreak());
      flash = { text: GRADE_TEXT[g], at: performance.now(), lane };
      if (ac) synth.tone(ac, ac.currentTime + 0.005, midiHz(n.midi), Math.max(0.15, n.dur), "triangle", 0.2);
    };
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const l = KEYS[e.key.toLowerCase()];
      if (l !== undefined) { e.preventDefault(); tap(l); }
    };
    window.addEventListener("keydown", key);
    (window as unknown as { __du?: (l: 0 | 1 | 2) => void }).__du = tap;

    const lx = (l: number) => 40 + l * 110;
    const frame = () => {
      const t = now() - T0;
      const wall = t + FALL_S; // 0 at "GO"
      // misses
      for (const n of chart) if (!n.hit && !n.missed && n.at < t - 0.16) { n.missed = true; tally = applyHit(tally, "miss", false); flash = { text: "Miss", at: performance.now(), lane: n.lane }; }
      // draw
      const c = ctx2d;
      c.fillStyle = "#1c1030"; c.fillRect(0, 0, VW, VH);
      const harmony = partnerStreak() && tally.combo >= 8;
      if (harmony) { c.fillStyle = "rgba(240,200,120,0.10)"; c.fillRect(0, 0, VW, VH); }
      for (let l = 0; l < 3; l++) { c.fillStyle = l % 2 ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.07)"; c.fillRect(lx(l) - 50, 0, 100, VH); }
      c.fillStyle = "#fff7ea"; c.globalAlpha = 0.5; c.fillRect(0, HIT_Y, VW, 2); c.globalAlpha = 1;
      for (let l = 0; l < 3; l++) {
        c.strokeStyle = LANE_COLORS[l]; c.lineWidth = 3; c.beginPath(); c.arc(lx(l), HIT_Y, 24, 0, 7); c.stroke();
      }
      for (const p of pulses) { const k = (performance.now() - p.at) / 220; if (k < 1) { c.strokeStyle = LANE_COLORS[p.lane]; c.globalAlpha = 1 - k; c.lineWidth = 5; c.beginPath(); c.arc(lx(p.lane), HIT_Y, 24 + k * 22, 0, 7); c.stroke(); c.globalAlpha = 1; } }
      for (const n of chart) {
        if (n.hit && n.at < t - 0.1) continue;
        const y = HIT_Y - ((n.at - t) / FALL_S) * HIT_Y;
        if (y < -30 || y > VH + 30) continue;
        c.globalAlpha = n.missed ? 0.25 : n.hit ? 0.5 : 1;
        c.fillStyle = LANE_COLORS[n.lane];
        c.beginPath(); c.arc(lx(n.lane), y, 20, 0, 7); c.fill();
        if (n.duet && !n.missed) { c.strokeStyle = "#fff7ea"; c.lineWidth = 3; c.beginPath(); c.arc(lx(n.lane), y, 25, 0, 7); c.stroke(); }
        c.globalAlpha = 1;
      }
      if (flash && performance.now() - flash.at < 450) {
        c.fillStyle = flash.text === "Miss" ? "#b8b8d8" : "#fff7ea"; c.font = "bold 20px ui-monospace, monospace"; c.textAlign = "center";
        c.fillText(flash.text, VW / 2, HIT_Y - 60 - ((performance.now() - flash.at) / 450) * 20);
      }
      if (harmony) { c.fillStyle = "#f2c36b"; c.font = "bold 15px ui-monospace, monospace"; c.textAlign = "center"; c.fillText("Harmony!", VW / 2, 24); }
      // countdown
      const cd = wall < 0 ? Math.ceil(-wall) : 0;
      const count = wall < 0 ? Math.max(1, cd) : wall < 0.6 ? 0 : -1;
      if (count !== lastCount && count >= 0) { if (count > 0) sfx.count(); else sfx.go(); }
      lastCount = count;
      if (count >= 0) { c.fillStyle = "rgba(10,14,30,0.5)"; c.fillRect(0, 0, VW, VH); c.fillStyle = "#fff7ea"; c.font = "bold 80px ui-monospace, monospace"; c.textAlign = "center"; c.fillText(count === 0 ? "GO" : String(count), VW / 2, VH * 0.45); }

      const ms = performance.now();
      if (ms - lastHud > 100) { lastHud = ms; setHud({ ...tally, left: Math.max(0, Math.ceil(songLength(song) - Math.max(0, t))), count, grade: flash?.text ?? "" }); }
      if (t > 0 && ms - lastReport > 450 && t < end) { lastReport = ms; void supabase.rpc("du_report", { p_match: match.id, p_score: tally.score, p_combo: tally.combo, p_hits: tally.hits, p_miss: tally.miss }).then(() => undefined); }
      if (t > end && !sent) {
        sent = true;
        sfx.fanfare();
        void supabase.rpc("du_done", { p_match: match.id, p_score: tally.score, p_hits: tally.hits, p_miss: total - tally.hits, p_perfect: tally.perfect, p_maxc: tally.maxCombo, p_total: total }).then(() => undefined);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", key);
      delete (window as unknown as { __du?: unknown }).__du;
      master?.disconnect(); // cuts everything still scheduled if we leave early
      synth.setBus(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the song starts once when the phase turns to "run"
  }, [running]);

  useEffect(() => {
    if (!iDone || finished) return;
    const id = setInterval(() => void supabase.rpc("du_settle", { p_match: match.id }).then(() => undefined), 3000);
    return () => clearInterval(id);
  }, [iDone, finished, supabase, match.id]);

  const mine = s.done?.[me.id];
  const theirs = s.done?.[partner.id];
  const live = s.live?.[partner.id];
  const tap = (l: 0 | 1 | 2) => (window as unknown as { __du?: (l: 0 | 1 | 2) => void }).__du?.(l);

  if (s.phase === "ready" && !finished) {
    return (
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <ul className="grid w-full grid-cols-2 gap-2 text-left" aria-label="Songs">
          {SONG_ORDER.map((idx) => {
            const open = (s.unlocked ?? [0]).includes(idx);
            const b = s.best?.[String(idx)];
            const on = s.song === idx;
            const locked = !open;
            const anyReady = Object.values(s.ready ?? {}).some(Boolean);
            return (
              <li key={idx}>
                <button type="button" disabled={locked || anyReady} aria-pressed={on} onClick={() => { void act("du_pick", { p_song: idx }); }}
                  className={`flex h-full w-full flex-col rounded-2xl px-3 py-2 ring-1 transition ${on ? "bg-white/20 ring-sun" : "bg-[#2b2142] ring-white/10"} ${locked ? "opacity-55" : "hover:bg-white/10"}`}>
                  <span className="flex items-center justify-between text-sm font-bold">
                    <span>{SONGS[idx].name}</span>
                    {locked ? <Lock className="size-3.5 text-cream/70" aria-label="Locked" /> : <span className="text-sun" aria-label={`${b?.stars ?? 0} of 3 stars`}>{[0, 1, 2].map((i) => (i < (b?.stars ?? 0) ? "★" : "☆")).join("")}</span>}
                  </span>
                  <span className="text-[11px] text-cream/60">{TIER[idx]} · {SONGS[idx].bpm} bpm{b ? ` · best ${b.pct}%` : ""}</span>
                  {locked ? <span className="text-[11px] text-cream/60">Land {UNLOCK_PCT}% on the one before it.</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="font-display text-xl font-semibold">{song.name}</p>
        <p className="text-sm text-cream/75">{song.blurb}</p>
        <p className="rounded-2xl bg-[#2b2142] px-4 py-3 text-sm ring-1 ring-white/10">
          You play the <b className="text-sun">{PART_NAME[part]}</b>. {partner.displayName} plays the <b className="text-sun">{PART_NAME[1 - part]}</b>. Tap the lanes as notes reach the circles (or A S D / J K L). Notes with a white ring land at the same moment in both parts. Keep a streak of 8 together for a harmony bonus.
        </p>
        <button type="button" disabled={Boolean(s.ready?.[me.id])} onClick={() => void act("du_ready", {})} className="rounded-full bg-rose px-8 py-3 text-lg font-bold text-white hover:bg-rose-deep disabled:opacity-60">
          {s.ready?.[me.id] ? `Waiting for ${partner.displayName}…` : "I'm ready"}
        </button>
        <p className="text-xs text-cream/60">Sound on makes it a lot better. Headphones are lovely.</p>
      </div>
    );
  }

  if (finished || iDone) {
    const hits = (mine?.hits ?? 0) + (theirs?.hits ?? 0);
    const total = (mine?.total ?? 0) + (theirs?.total ?? 0);
    const st = stars(hits, total);
    return (
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        {finished ? <p className="text-3xl" aria-label={`${st} of 3 stars`}>{[0, 1, 2].map((i) => (i < st ? "★" : "☆")).join(" ")}</p> : null}
        <div className="grid w-full grid-cols-2 gap-3">
          {[{ n: me.displayName, d: mine, p: part }, { n: partner.displayName, d: theirs, p: 1 - part }].map(({ n, d, p }) => (
            <div key={n} className="rounded-2xl bg-[#2b2142] p-4 ring-1 ring-white/10">
              <p className="text-sm font-bold text-cream/75">{n} · {PART_NAME[p]}</p>
              <p className="font-pixel text-3xl text-sun">{d ? d.score : "…"}</p>
              <p className="text-xs text-cream/60">{d ? `${d.hits}/${d.total} notes · best streak ${d.maxc} · ${d.perfect} perfect` : live ? `still playing · ${live.h} notes` : ""}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-cream/75">{finished ? `Together you landed ${hits} of ${total} notes${s.pct !== undefined ? ` (${s.pct}%)` : ""}. ${s.ok ? "You made music!" : `Needed ${UNLOCK_PCT}% to open the next song. One more go?`}` : `Waiting for ${partner.displayName} to finish…`}</p>
        {finished && s.new_best ? <p className="rounded-full bg-sun/90 px-4 py-1 text-sm font-bold text-night">New best for {song.name}!</p> : null}
        {finished && s.unlock !== undefined && s.unlock !== null ? (
          <p className="rounded-2xl bg-rose/80 px-4 py-3 text-sm font-bold text-white ring-1 ring-white/30">
            🔓 Unlocked: {SONGS[s.unlock]?.name}<span className="block text-xs font-normal">{SONGS[s.unlock]?.blurb}</span>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-2 select-none">
      <div className="flex w-full items-center justify-between rounded-full bg-black/30 px-4 py-1.5 text-sm font-bold">
        <span>{hud.score}</span>
        <span className="text-sun">{hud.combo > 1 ? `${hud.combo} streak` : PART_NAME[part]}</span>
        <span className="tabular-nums text-cream/70">{hud.left}s</span>
      </div>
      <div className="w-full" style={{ maxWidth: "calc(58vh * 300 / 460)" }}>
        <canvas ref={canvas} data-duet className="aspect-[300/460] w-full touch-none rounded-2xl ring-1 ring-white/15" role="img" aria-label="Falling notes. Tap the lanes." />
      </div>
      <div className="grid w-full grid-cols-3 gap-2">
        {([0, 1, 2] as const).map((l) => (
          <button key={l} type="button" aria-label={`Lane ${l + 1}`} onPointerDown={(e) => { e.preventDefault(); tap(l); }} className="h-16 rounded-2xl text-lg font-bold text-black/70 active:brightness-125" style={{ background: LANE_COLORS[l] }}>
            {["A", "S", "D"][l]}
          </button>
        ))}
      </div>
      <p className="text-xs text-cream/60">{live ? `${partner.displayName}: ${live.s} · streak ${live.c}` : `${partner.displayName} is starting…`}</p>
    </div>
  );
}
