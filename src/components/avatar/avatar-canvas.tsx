"use client";

import { useEffect, useRef } from "react";
import { AVATAR_SIZE, paintAvatar, type AvatarFrame } from "@/features/room/renderer/avatar";
import type { AvatarConfig } from "@/features/room/types";

interface Props {
  config: AvatarConfig;
  frame?: AvatarFrame;
  /** Whole-pixel multiplier. */
  scale?: number;
  flip?: boolean;
  className?: string;
  label?: string;
}

/** Draws one avatar frame crisply with the same painter the room uses. */
export function AvatarCanvas({ config, frame = "idle0", scale = 4, flip = false, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = AVATAR_SIZE[frame];
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, width, height);
    paintAvatar(ctx, config, frame);
  }, [config, frame, width, height]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
      style={{ width: width * scale, height: height * scale, imageRendering: "pixelated", transform: flip ? "scaleX(-1)" : undefined }}
    />
  );
}
