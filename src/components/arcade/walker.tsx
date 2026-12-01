"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { paintAvatar } from "@/features/room/renderer/avatar";
import type { AvatarConfig } from "@/features/room/types";
import { sfx } from "@/features/arcade/sfx";

export interface WalkPt {
  x: number;
  y: number;
  /** What kind of step this is, for the sound. */
  t?: "step" | "climb" | "slide";
}

/**
 * A point that walks along `path` one step at a time whenever `moveKey` changes (and snaps to `rest` otherwise).
 * Returns the current point and whether it is walking (for leg frames).
 */
export const STEP_MS: Record<NonNullable<WalkPt["t"]>, number> = { step: 240, climb: 150, slide: 90 };
/** The dice tumble for about this long before anyone starts walking. */
const DICE_MS = 700;

export function useWalker(rest: { x: number; y: number }, path: WalkPt[] | null, moveKey: string, reduce: boolean, startDelay = DICE_MS) {
  const [pt, setPt] = useState<{ x: number; y: number }>(rest);
  const [walking, setWalking] = useState(false);
  const [phase, setPhase] = useState<WalkPt["t"] | null>(null);
  const [steps, setSteps] = useState(0);
  const done = useRef(moveKey);
  const pathRef = useRef(path);
  pathRef.current = path; // eslint-disable-line react-hooks/refs -- latest path for the effect below

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const p = pathRef.current;
    if (moveKey !== done.current && p && p.length > 0 && !reduce) {
      done.current = moveKey;
      let at = startDelay;
      p.forEach((q, i) => {
        const when = at;
        at += STEP_MS[q.t ?? "step"];
        timers.push(
          setTimeout(() => {
            setWalking(true);
            setPhase(q.t ?? "step");
            setSteps((n) => n + 1);
            setPt({ x: q.x, y: q.y });
            if (q.t === "climb" ? i % 3 === 0 : q.t === "slide" ? i === 0 : true) {
              if (q.t === "slide") sfx.slide();
              else if (q.t === "climb") sfx.climb();
              else sfx.step();
            }
          }, when),
        );
      });
      timers.push(
        setTimeout(() => {
          setPt(rest);
          setWalking(false);
          setPhase(null);
        }, at + 60),
      );
    } else {
      done.current = moveKey;
      timers.push(setTimeout(() => setPt(rest), 0));
      timers.push(setTimeout(() => { setWalking(false); setPhase(null); }, 0));
    }
    return () => timers.forEach(clearTimeout);
  }, [moveKey, rest.x, rest.y, reduce, startDelay]); // eslint-disable-line react-hooks/exhaustive-deps -- rest object identity changes every render

  return { pt, walking, phase, steps };
}

const noop = () => () => {};
/** True once mounted in the browser (so canvas-made images never mismatch server markup). */
export const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

export interface SpriteUrls {
  idle: string;
  walk0: string;
  walk1: string;
}

/** The player's real pixel character, as three small images (standing and two walking frames). */
export function useSprites(cfg: AvatarConfig): SpriteUrls | null {
  const mounted = useMounted();
  const key = JSON.stringify(cfg);
  return useMemo(() => {
    if (!mounted) return null;
    const make = (frame: "idle0" | "walk0" | "walk1") => {
      const c = document.createElement("canvas");
      c.width = 14;
      c.height = 22;
      const ctx = c.getContext("2d");
      if (ctx) paintAvatar(ctx, cfg, frame);
      return c.toDataURL();
    };
    return { idle: make("idle0"), walk0: make("walk0"), walk1: make("walk1") };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cfg compared by value through `key`
  }, [mounted, key]);
}
