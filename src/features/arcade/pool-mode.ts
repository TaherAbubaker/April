import type { PlFx, PlState } from "@/features/arcade/classics";
import type { SimOpts } from "@/features/arcade/pool";

export type Power = "ghost" | "magnet" | "longaim" | "shield" | "second" | "bouncer" | "freeze";

export const POWERS: Record<Power, { name: string; blurb: string }> = {
  ghost: { name: "Ghost shot", blurb: "The white ball slips through the first ball it meets." },
  magnet: { name: "Magnet pockets", blurb: "Every pocket tugs on balls that roll near it." },
  longaim: { name: "Long aim", blurb: "Your aim line keeps going and shows the bounces." },
  shield: { name: "Shield", blurb: "If you foul, the other player gets no ball in hand." },
  second: { name: "Second chance", blurb: "If your turn would pass, you shoot again." },
  bouncer: { name: "Bouncer", blurb: "Lively cushions: everything bounces off the rails." },
  freeze: { name: "Freeze", blurb: "The other player's next shot is weaker." },
};

export const PERKS: Record<string, { name: string; blurb: string }> = {
  start: { name: "Lucky start", blurb: "Each of you begins with a power-up." },
  wide: { name: "Wide pockets", blurb: "Every pocket is a little bigger." },
  eagle: { name: "Eagle eye", blurb: "Your aim line always shows the bounces." },
  double: { name: "Double start", blurb: "Each of you begins with two power-ups." },
};

export const isPower = (k: string): k is Power => k in POWERS;
export const FREEZE_FACTOR = 0.55;

/** What a shot by `who` is built from right now: the server computes the same numbers and stores them with the shot. */
export function fxNow(s: PlState, who: string, use: Power | null, sx: number, sy: number): PlFx {
  const april = s.mode === "april";
  const streak = s.streak?.[who] ?? 0;
  const pb = april ? (streak >= 2 ? 6 : 0) + (s.perks?.includes("wide") ? 3 : 0) : 0;
  return { use: april ? use : null, sx, sy, pb, bomb: april ? (s.bomb ?? 0) : 0, orbs: april ? (s.orbs ?? []) : [], got: [], burst: 0 };
}

/** The physics switches for a shot. The shooter and the partner's replay both build them from the same `PlFx`. */
export function simOptsFrom(fx: PlFx | undefined | null): SimOpts {
  if (!fx) return {};
  return {
    ghost: fx.use === "ghost",
    magnet: fx.use === "magnet",
    bouncy: fx.use === "bouncer",
    pocketBonus: fx.pb || 0,
    spin: fx.sx || fx.sy ? [fx.sx, fx.sy] : undefined,
    bomb: fx.bomb || 0,
    orbs: fx.orbs ?? [],
  };
}

/** A sentence about what the last shot did beyond the balls, for the note under the table. */
export function aprilNote(s: PlState, name: (id: string) => string): string | null {
  const l = s.last;
  if (!l || l.kind !== "shot" || s.mode !== "april" || !l.by) return null;
  const who = name(l.by);
  const bits: string[] = [];
  if (l.fx?.use && isPower(l.fx.use)) bits.push(`${who} used ${POWERS[l.fx.use].name}`);
  if (l.fx?.burst) bits.push("The bomb went off!");
  if (l.gain && l.gain.length) bits.push(`${who} picked up ${l.gain.filter(isPower).map((k) => POWERS[k].name).join(" and ")}`);
  if ((l.streak ?? 0) >= 2) bits.push(`${who} is on a ${l.streak}-ball streak`);
  return bits.length ? bits.join(" · ") : null;
}
