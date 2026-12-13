"use client";

import { useEffect, useRef, useState } from "react";
import {
  PORTRAIT_SIZE,
  paintPortraitBack,
  paintPortraitFace,
  type PortraitMood,
} from "@/features/room/renderer/avatar";
import type { AvatarConfig } from "@/features/room/types";

export interface ScenePerson {
  id: string;
  name: string;
  avatar: AvatarConfig;
}

interface Props {
  me: ScenePerson;
  partner: ScenePerson | null;
  meTyping: boolean;
  partnerTyping: boolean;
  /** Sender and time of the latest message: the sender "talks" for a moment and a heart floats up. */
  lastMessage: { senderId: string; at: number } | null;
  reduceMotion: boolean;
}

const W = 112;
const H = 80;
const TALK_AFTER_MESSAGE_MS = 2200;
type Look = Record<PortraitMood, HTMLCanvasElement> & { back: HTMLCanvasElement };

function bitmaps(cfg: AvatarConfig): Look {
  const make = (paint: (ctx: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = PORTRAIT_SIZE.width;
    c.height = PORTRAIT_SIZE.height;
    const ctx = c.getContext("2d");
    if (ctx) paint(ctx);
    return c;
  };
  return {
    back: make((ctx) => paintPortraitBack(ctx, cfg)),
    open: make((ctx) => paintPortraitFace(ctx, cfg, "open")),
    happy: make((ctx) => paintPortraitFace(ctx, cfg, "happy")),
    talk: make((ctx) => paintPortraitFace(ctx, cfg, "talk")),
    sleep: make((ctx) => paintPortraitFace(ctx, cfg, "sleep")),
  };
}

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

type Part = "day" | "dusk" | "night";
const dayPart = (h: number): Part => (h >= 7 && h < 17 ? "day" : h >= 17 && h < 20 ? "dusk" : "night");

function drawRoom(ctx: CanvasRenderingContext2D, part: Part, t: number) {
  const wall = part === "day" ? "#f2c9cf" : part === "dusk" ? "#dcaeb8" : "#6e5a78";
  px(ctx, wall, 0, 0, W, H);
  for (let x = 0; x < W; x += 8) px(ctx, part === "night" ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.22)", x, 0, 4, H);
  // window
  px(ctx, "#fff3dc", 6, 5, 26, 24);
  const sky = part === "day" ? "#9fd0ee" : part === "dusk" ? "#f0a37a" : "#1f2a4a";
  px(ctx, sky, 8, 7, 22, 20);
  if (part === "day") {
    px(ctx, "#fff", 11, 12, 8, 2);
    px(ctx, "#ffe08a", 24, 9, 4, 4);
  } else if (part === "dusk") {
    px(ctx, "#ffd27a", 12, 20, 8, 7);
  } else {
    px(ctx, "#f3ead9", 23, 10, 4, 4);
    px(ctx, "#1f2a4a", 25, 10, 3, 3);
    const tw = Math.floor(t / 700) % 2;
    for (const [sx, sy] of [[11, 11], [17, 17], [26, 20], [13, 22]]) px(ctx, tw ? "#fff3dc" : "#a9b4d6", sx, sy, 1, 1);
  }
  px(ctx, "#fff3dc", 18, 7, 2, 20);
  px(ctx, "#fff3dc", 8, 16, 22, 2);
  // lamp (right)
  px(ctx, "#6b4a35", 99, 26, 2, 34);
  px(ctx, "#ffd98a", 94, 16, 12, 11);
  if (part !== "day") {
    px(ctx, "rgba(255,217,138,0.07)", 78, 6, 44, 60);
    px(ctx, "rgba(255,217,138,0.08)", 84, 12, 32, 48);
    px(ctx, "rgba(255,217,138,0.09)", 88, 17, 24, 38);
  }
  // little framed picture
  px(ctx, "#6b4a35", 44, 8, 16, 12);
  px(ctx, "#f0a3b5", 46, 10, 12, 8);
  px(ctx, "#fff3dc", 51, 12, 2, 4);
  px(ctx, "#fff3dc", 50, 13, 4, 2);
  // sofa: back, arms, base
  px(ctx, "#6b8f66", 10, 30, 92, 50);
  px(ctx, "#7fa07a", 10, 33, 92, 47);
  px(ctx, "#5c7a58", 10, 30, 92, 3);
  px(ctx, "#8fb08a", 4, 44, 12, 36);
  px(ctx, "#8fb08a", 96, 44, 12, 36);
  px(ctx, "rgba(0,0,0,0.12)", 16, 44, 1, 36);
  px(ctx, "rgba(0,0,0,0.12)", 95, 44, 1, 36);
}

/** A woven blanket draped over both of them, with a scalloped top edge and a stitched heart. */
function drawBlanket(ctx: CanvasRenderingContext2D, edge: number) {
  const base = "#d9825b";
  const light = "#f0b28c";
  const dark = "#b9633f";
  px(ctx, base, 14, edge + 4, 84, H - edge - 4);
  // scalloped top
  for (let x = 14; x < 98; x += 6) {
    const dip = Math.round(Math.sin((x - 14) / 13) * 1.5);
    px(ctx, base, x, edge + dip, 6, 6);
    px(ctx, light, x, edge + dip, 6, 1);
  }
  // knit rows
  for (let y = edge + 7; y < H; y += 4) {
    for (let x = 14; x < 98; x += 4) px(ctx, (x + y) % 8 === 0 ? light : dark, x + ((y / 4) % 2) * 2, y, 2, 1);
  }
  // stripes near the bottom
  px(ctx, "#fff3dc", 14, H - 14, 84, 2);
  px(ctx, "#f0a3b5", 14, H - 11, 84, 2);
  // stitched heart
  const hx = 70;
  const hy = edge + 18;
  for (const [dx, dy] of [[0, 0], [1, 0], [3, 0], [4, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [2, 4]]) {
    px(ctx, "#fff3dc", hx + dx, hy + dy, 1, 1);
  }
}

/** Lucky, the tortoiseshell cat, asleep in a curl on the blanket. */
function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, breath: number) {
  px(ctx, "#3b2c30", x + 1, y + 2 - breath, 12, 6 + breath);
  px(ctx, "#d98a3f", x + 2, y + 2 - breath, 5, 4);
  px(ctx, "#fff3dc", x + 8, y + 4, 3, 3);
  px(ctx, "#d98a3f", x + 9, y + 2 - breath, 3, 2);
  px(ctx, "#3b2c30", x + 10, y - 1, 5, 5); // head
  px(ctx, "#d98a3f", x + 11, y, 2, 2);
  px(ctx, "#3b2c30", x + 10, y - 2, 1, 2);
  px(ctx, "#3b2c30", x + 14, y - 2, 1, 2);
  px(ctx, "#fff3dc", x + 11, y + 2, 3, 1);
  px(ctx, "#3b2c30", x - 2, y + 5, 4, 2); // tail
}

function drawZ(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  px(ctx, "#fff3dc", x, y, s, 1);
  px(ctx, "#fff3dc", x + s - 1, y + 1, 1, 1);
  px(ctx, "#fff3dc", x + Math.floor(s / 2), y + Math.floor(s / 2), 1, 1);
  px(ctx, "#fff3dc", x, y + s - 1, s, 1);
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, alpha: number) {
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  px(ctx, "#d8584a", x + 1, y, 2, 1);
  px(ctx, "#d8584a", x + 4, y, 2, 1);
  px(ctx, "#d8584a", x, y + 1, 7, 2);
  px(ctx, "#d8584a", x + 1, y + 3, 5, 1);
  px(ctx, "#d8584a", x + 2, y + 4, 3, 1);
  px(ctx, "#d8584a", x + 3, y + 5, 1, 1);
  px(ctx, "#f7b6c4", x + 1, y + 1, 1, 1);
  ctx.globalAlpha = 1;
}

function drawBubble(ctx: CanvasRenderingContext2D, cx: number, y: number, dots: number) {
  px(ctx, "#3b2c30", cx - 8, y, 16, 8);
  px(ctx, "#fff7e8", cx - 7, y + 1, 14, 6);
  px(ctx, "#3b2c30", cx - 1, y + 8, 2, 2);
  px(ctx, "#fff7e8", cx - 1, y + 7, 2, 1);
  for (let i = 0; i < 3; i++) px(ctx, i < dots ? "#3b2c30" : "#d7c9b4", cx - 5 + i * 4, y + 3, 2, 2);
}

/** Both of you under one blanket on the sofa, heads together. Talks when someone types, dozes late at night. */
export function LivingScene({ me, partner, meTyping, partnerTyping, lastMessage, reduceMotion }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(2);
  const live = useRef({ meTyping, partnerTyping, lastMessage });

  useEffect(() => {
    live.current = { meTyping, partnerTyping, lastMessage };
  }, [meTyping, partnerTyping, lastMessage]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const maxScale = window.innerWidth >= 1024 ? 4 : 2;
      setScale(Math.max(1, Math.min(maxScale, Math.floor(el.clientWidth / W))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const meKey = JSON.stringify(me.avatar);
  const partnerKey = JSON.stringify(partner?.avatar ?? null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const still = reduceMotion || (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const meLook = bitmaps(me.avatar);
    const pLook = partner ? bitmaps(partner.avatar) : null;

    const moodOf = (id: string, typing: boolean, now: number, hour: number, seed: number): PortraitMood => {
      const l = live.current;
      if (typing) return Math.floor(now / 230) % 2 === 0 ? "talk" : "happy";
      if (l.lastMessage && l.lastMessage.senderId === id && now - l.lastMessage.at < TALK_AFTER_MESSAGE_MS) return Math.floor(now / 230) % 2 === 0 ? "talk" : "happy";
      if (hour < 6 || hour >= 23) return "sleep";
      // Taher is content with a slow blink; Dua rests in her idle face and only blinks into a smile
      const cycle = (now / 1000 + seed * 2) % 6;
      if (seed === 1) return cycle > 5.8 ? "happy" : "open";
      return cycle > 5.8 ? "open" : "happy";
    };

    const draw = () => {
      const now = Date.now();
      const hour = new Date(now).getHours();
      const part = dayPart(hour);
      const l = live.current;
      if (wrapRef.current && wrapRef.current.dataset.part !== part) {
        wrapRef.current.dataset.part = part;
        wrapRef.current.style.background = part === "day" ? "#f2c9cf" : part === "dusk" ? "#dcaeb8" : "#6e5a78";
      }
      drawRoom(ctx, part, now);

      const meMood = moodOf(me.id, l.meTyping, now, hour, 0);
      const pMood = partner ? moodOf(partner.id, l.partnerTyping, now, hour, 1) : "sleep";
      const sway = still ? 0 : Math.round(Math.sin(now / 2600));
      // Taher (left) with his head tilted toward Dua; Dua's head rests on his shoulder.
      const ax = 36;
      const ay = 22 + sway;
      const bx = 47;
      const by = 27 + sway;
      const shirt = (cfg: AvatarConfig) => cfg.shirt;

      // hair behind the shoulders
      ctx.drawImage(meLook.back, ax, ay);
      if (pLook) ctx.drawImage(pLook.back, bx, by);
      // shoulders
      px(ctx, shirt(me.avatar), ax + 1, ay + 11, 15, 14);
      // his arm goes around her shoulders, hand on the far side
      px(ctx, shirt(me.avatar), ax + 10, ay + 14, 22, 5);
      px(ctx, me.avatar.skin, ax + 31, ay + 15, 3, 3);
      if (partner && pLook) {
        px(ctx, shirt(partner.avatar), bx + 1, by + 11, 13, 14);
        px(ctx, "rgba(0,0,0,0.12)", bx + 1, by + 11, 13, 1);
      }
      // faces
      ctx.drawImage(meLook[meMood], ax, ay);
      if (pLook) ctx.drawImage(pLook[pMood], bx, by);

      // blanket over both
      drawBlanket(ctx, 49);
      // her hand holding the blanket edge, close to her chin
      if (partner) px(ctx, partner.avatar.skin, bx + 11, 48, 3, 3);
      // Lucky asleep on the blanket
      drawCat(ctx, 76, 55, still ? 0 : Math.floor(now / 1500) % 2);

      // speech / sleep / heart effects
      const bub = (cx: number, y: number) => drawBubble(ctx, cx, y, 1 + (Math.floor(now / 300) % 3));
      if (meMood === "talk") bub(ax + 7, ay - 12);
      if (pMood === "talk") bub(bx + 8, by - 12);
      if (meMood === "sleep" || pMood === "sleep") {
        const k = Math.floor(now / 900) % 3;
        drawZ(ctx, ax + 18 + k * 2, ay - 4 - k * 4, 3 + (k % 2));
        drawZ(ctx, bx + 12 + k * 2, by - 6 - k * 4, 3 + ((k + 1) % 2));
      }
      if (!still) {
        // a heart drifts up now and then, and whenever a message is sent
        const msgAge = l.lastMessage ? now - l.lastMessage.at : 1e9;
        const idleAge = (now % 9000);
        const age = msgAge < 1800 ? msgAge : idleAge < 1800 ? idleAge : -1;
        if (age >= 0) drawHeart(ctx, 52 + Math.round(Math.sin(age / 260) * 2), 20 - Math.round(age / 90), 1 - age / 1800);
      }
    };

    draw();
    if (still) {
      const once = setInterval(draw, 4000);
      return () => clearInterval(once);
    }
    const id = setInterval(draw, 130);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meKey, partnerKey, me.id, partner?.id, reduceMotion]);

  return (
    <div
      ref={wrapRef}
      className="flex w-full justify-center overflow-hidden rounded-xl border-[3px] border-[#3b2c30] shadow-soft ring-1 ring-black/10"
      role="img"
      aria-label={partner ? `${me.name} and ${partner.name} cuddled up under a blanket on the sofa` : `${me.name} on the sofa under a blanket`}
    >
      <canvas ref={canvasRef} width={W} height={H} style={{ width: W * scale, height: H * scale, imageRendering: "pixelated" }} />
    </div>
  );
}
