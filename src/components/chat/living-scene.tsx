"use client";

import { useEffect, useRef, useState } from "react";
import { paintAvatar, AVATAR_SIZE, type AvatarFrame } from "@/features/room/renderer/avatar";
import type { AvatarConfig } from "@/features/room/types";

export interface ScenePerson {
  id: string;
  name: string;
  avatar: AvatarConfig;
}

interface Props {
  me: ScenePerson;
  partner: ScenePerson | null;
  /** Who is typing right now. */
  meTyping: boolean;
  partnerTyping: boolean;
  /** Sender and time of the latest message, so the sender "talks" for a moment after sending. */
  lastMessage: { senderId: string; at: number } | null;
  reduceMotion: boolean;
}

const W = 144;
const H = 64;
const FLOOR = 46;
const TALK_AFTER_MESSAGE_MS = 2200;

type Mood = "idle" | "talk" | "sleep";

/** Pre-renders each avatar frame once so the scene loop only blits. */
function frameBitmaps(cfg: AvatarConfig): Partial<Record<AvatarFrame, HTMLCanvasElement>> {
  const out: Partial<Record<AvatarFrame, HTMLCanvasElement>> = {};
  for (const f of ["sit", "sitTalk", "sleep"] as AvatarFrame[]) {
    const c = document.createElement("canvas");
    c.width = AVATAR_SIZE[f].width;
    c.height = AVATAR_SIZE[f].height;
    const ctx = c.getContext("2d");
    if (ctx) paintAvatar(ctx, cfg, f);
    out[f] = c;
  }
  return out;
}

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function dayPart(hour: number): "day" | "dusk" | "night" {
  if (hour >= 7 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}

function drawRoom(ctx: CanvasRenderingContext2D, part: "day" | "dusk" | "night", t: number) {
  const wall = part === "day" ? "#f2c9cf" : part === "dusk" ? "#dcaeb8" : "#6e5a78";
  px(ctx, wall, 0, 0, W, FLOOR);
  // wallpaper stripes
  for (let x = 0; x < W; x += 8) px(ctx, part === "night" ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.22)", x, 0, 4, FLOOR);
  px(ctx, part === "night" ? "#4d3f5c" : "#d9a9b0", 0, FLOOR - 8, W, 1);
  // floor
  px(ctx, part === "night" ? "#6b4a3a" : "#c98f5a", 0, FLOOR, W, H - FLOOR);
  for (let x = 0; x < W; x += 16) px(ctx, "rgba(0,0,0,0.1)", x, FLOOR, 1, H - FLOOR);
  px(ctx, "rgba(0,0,0,0.12)", 0, FLOOR, W, 1);

  // window with sky
  px(ctx, "#fff3dc", 10, 6, 28, 26);
  const sky = part === "day" ? "#9fd0ee" : part === "dusk" ? "#f0a37a" : "#1f2a4a";
  px(ctx, sky, 12, 8, 24, 22);
  if (part === "day") {
    px(ctx, "#fff", 16, 14, 8, 2);
    px(ctx, "#fff", 20, 12, 8, 2);
    px(ctx, "#ffe08a", 29, 10, 4, 4);
  } else if (part === "dusk") {
    px(ctx, "#ffd27a", 17, 22, 8, 8);
  } else {
    px(ctx, "#f3ead9", 28, 11, 4, 4);
    px(ctx, "#1f2a4a", 30, 11, 3, 3);
    const twinkle = Math.floor(t / 700) % 2;
    for (const [sx, sy] of [[15, 12], [22, 18], [31, 22], [18, 25]]) px(ctx, twinkle ? "#fff3dc" : "#a9b4d6", sx, sy, 1, 1);
  }
  px(ctx, "#fff3dc", 23, 8, 2, 22);
  px(ctx, "#fff3dc", 12, 18, 24, 2);

  // lamp
  px(ctx, "#6b4a35", 122, 22, 2, 24);
  px(ctx, part === "day" ? "#f5d27a" : "#ffd98a", 118, 14, 10, 9);
  if (part !== "day") {
    px(ctx, "rgba(255,217,138,0.06)", 108, 6, 30, 40);
    px(ctx, "rgba(255,217,138,0.07)", 111, 10, 24, 34);
    px(ctx, "rgba(255,217,138,0.08)", 114, 13, 18, 28);
  }
  // plant
  px(ctx, "#b5654a", 132, 38, 8, 8);
  px(ctx, "#6fa05f", 131, 28, 10, 10);
  px(ctx, "#86b37a", 134, 24, 4, 6);
  // rug
  px(ctx, "#f0a3b5", 36, 54, 72, 7);
  px(ctx, "#fff3dc", 40, 56, 64, 3);
  // sofa (back + base)
  px(ctx, "#7fa07a", 30, 28, 84, 20);
  px(ctx, "#6b8f66", 30, 28, 84, 3);
  px(ctx, "#8fb08a", 24, 34, 10, 16);
  px(ctx, "#8fb08a", 110, 34, 10, 16);
  px(ctx, "#8fb08a", 34, 38, 76, 12);
  px(ctx, "rgba(0,0,0,0.14)", 34, 49, 76, 1);
  px(ctx, "#5c3f2e", 28, 50, 3, 3);
  px(ctx, "#5c3f2e", 113, 50, 3, 3);
}

function drawZ(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  px(ctx, "#fff3dc", x, y, s, 1);
  px(ctx, "#fff3dc", x + s - 1, y + 1, 1, 1);
  px(ctx, "#fff3dc", x + Math.floor(s / 2), y + Math.floor(s / 2), 1, 1);
  px(ctx, "#fff3dc", x, y + s - 1, s, 1);
}

function drawTalkBubble(ctx: CanvasRenderingContext2D, cx: number, y: number, dots: number) {
  px(ctx, "#3b2c30", cx - 8, y, 16, 8);
  px(ctx, "#fff7e8", cx - 7, y + 1, 14, 6);
  px(ctx, "#3b2c30", cx - 1, y + 8, 2, 2);
  px(ctx, "#fff7e8", cx - 1, y + 7, 2, 1);
  for (let i = 0; i < 3; i++) px(ctx, i < dots ? "#3b2c30" : "#d7c9b4", cx - 5 + i * 4, y + 3, 2, 2);
}

/** A small living picture of the two of you on the sofa: it talks when someone types, dozes late at night. */
export function LivingScene({ me, partner, meTyping, partnerTyping, lastMessage, reduceMotion }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(2);
  const live = useRef({ meTyping, partnerTyping, lastMessage });
  const meBmp = useRef<ReturnType<typeof frameBitmaps> | null>(null);
  const partnerBmp = useRef<ReturnType<typeof frameBitmaps> | null>(null);

  useEffect(() => {
    live.current = { meTyping, partnerTyping, lastMessage };
  }, [meTyping, partnerTyping, lastMessage]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => setScale(Math.max(1, Math.min(5, Math.floor(el.clientWidth / W))));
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
    meBmp.current = frameBitmaps(me.avatar);
    partnerBmp.current = partner ? frameBitmaps(partner.avatar) : null;

    const moodOf = (id: string, typing: boolean, now: number, hour: number): Mood => {
      const l = live.current;
      if (typing) return "talk";
      if (l.lastMessage && l.lastMessage.senderId === id && now - l.lastMessage.at < TALK_AFTER_MESSAGE_MS) return "talk";
      if (hour < 6 || hour >= 23) return "sleep";
      return "idle";
    };

    const draw = () => {
      const now = Date.now();
      const date = new Date(now);
      const hour = date.getHours();
      const l = live.current;
      const meMood = moodOf(me.id, l.meTyping, now, hour);
      const pMood = partner ? moodOf(partner.id, l.partnerTyping, now, hour) : "sleep";
      const part = dayPart(hour);
      if (wrapRef.current && wrapRef.current.dataset.part !== part) {
        wrapRef.current.dataset.part = part;
        const wall = part === "day" ? "#f2c9cf" : part === "dusk" ? "#dcaeb8" : "#6e5a78";
        const floor = part === "night" ? "#6b4a3a" : "#c98f5a";
        wrapRef.current.style.background = `linear-gradient(${wall} ${(FLOOR / H) * 100}%, ${floor} ${(FLOOR / H) * 100}%)`;
      }
      drawRoom(ctx, part, now);

      const place = (bmp: ReturnType<typeof frameBitmaps> | null, mood: Mood, x: number, flip: boolean, seed: number) => {
        if (!bmp) return;
        const talkBeat = Math.floor(now / 230) % 2 === 0;
        const frame: AvatarFrame = mood === "sleep" ? "sleep" : mood === "talk" && talkBeat ? "sitTalk" : "sit";
        const src = bmp[frame] ?? bmp.sit;
        if (!src) return;
        const breath = still ? 0 : Math.floor((now / (mood === "sleep" ? 1400 : 1900) + seed) % 2);
        const y = 50 - src.height + (mood === "sleep" ? 0 : 0) - breath;
        ctx.save();
        if (flip) {
          ctx.translate(x + src.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(src, 0, y);
        } else {
          ctx.drawImage(src, x, y);
        }
        ctx.restore();
        const cx = x + 8;
        if (mood === "sleep") {
          const k = Math.floor(now / 900 + seed) % 3;
          drawZ(ctx, cx + 6 + k * 2, y - 2 - k * 3, 3 + (k % 2));
        } else if (mood === "talk") {
          drawTalkBubble(ctx, cx + 2, y - 11, 1 + (Math.floor(now / 300) % 3));
        }
      };
      place(meBmp.current, meMood, 38, false, 0);
      place(partnerBmp.current, pMood, 88, true, 1);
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
    <div ref={wrapRef} className="flex w-full justify-center overflow-hidden rounded-xl border border-linen-deep shadow-soft" role="img" aria-label={partner ? `${me.name} and ${partner.name} on the sofa` : `${me.name} on the sofa`}>
      <canvas ref={canvasRef} width={W} height={H} style={{ width: W * scale, height: H * scale, imageRendering: "pixelated" }} />
    </div>
  );
}
