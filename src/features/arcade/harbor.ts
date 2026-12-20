import type { HlCode, HlMod, HlReveal, HlState } from "@/features/arcade/classics";

export const KIND_NAMES = ["Fishing boat", "Ferry", "Cargo ship", "Yacht", "Lifeboat", "Sailing barge"] as const;
export const DOCK_NAMES = ["fish quay", "ferry pier", "cargo wharf", "yacht club", "rescue slip", "barge basin"] as const;

/** A flash is lit for 0.7 s with 0.15 s dark in between. */
export const FLASH_MS = 700;
export const GAP_MS = 150;
export const STEP_MS = FLASH_MS + GAP_MS;

export interface Lamp {
  letter: "a" | "r" | "t" | "w";
  name: string;
  color: string;
  /** Not only colour: each lamp has its own shape and tone so no one has to tell colours apart. */
  shape: "circle" | "diamond" | "square" | "ring";
  freq: number;
}
export const LAMPS: Lamp[] = [
  { letter: "a", name: "Amber", color: "#f2a93b", shape: "circle", freq: 392 },
  { letter: "r", name: "Rose", color: "#e0627a", shape: "diamond", freq: 523 },
  { letter: "t", name: "Teal", color: "#3fb8b0", shape: "square", freq: 659 },
  { letter: "w", name: "White", color: "#f4efe6", shape: "ring", freq: 784 },
];
export const lampOf = (letter: string): Lamp => LAMPS.find((l) => l.letter === letter) ?? LAMPS[0];
export const lampsFor = (palette: HlState["palette"]): Lamp[] => (palette === "artw" ? LAMPS : LAMPS.slice(0, 3));

/** Lines the huddle shows at the start of a night. */
/** The harbour master's story for a "beat" night. Words only: the rules do not change. */
export const BEATS: { title: string; open: string; dawn: string }[] = [
  { title: "The Long Fog", open: "The fog rolled in thick before supper. The harbour master says: trust your lamp.", dawn: "The fog lifted at first light, and every boat knew the way." },
  { title: "Lantern Festival", open: "Tonight the town floats paper lanterns on the bay. Do not mistake one for a ship.", dawn: "The bay was full of little lights, and your lamp was the brightest." },
  { title: "The Quiet Tide", open: "The tide is slow and the sea is flat. A gentle night, the harbour master says.", dawn: "The tide turned. The boats slept safe." },
  { title: "A Visitor's Night", open: "Word came that a famous captain may pass by. Keep your best lamp ready.", dawn: "Whoever passed in the dark, they saw a harbour that looked after its own." },
  { title: "Moonrise", open: "A huge moon is coming up behind the lighthouse. The water will glitter.", dawn: "The moon set over the bay, and your lamp stayed lit." },
  { title: "The Old Keeper's Birthday", open: "The old keeper's birthday is tonight. He asks for a clean harbour as a present.", dawn: "The old keeper raised a mug to the two of you." },
];
export const beatOf = (beat: number | null | undefined) => (beat === null || beat === undefined ? null : BEATS[((beat % BEATS.length) + BEATS.length) % BEATS.length]);

export const MOD_NAMES: Record<HlMod, string> = { none: "A plain night", beat: "A story night", silent: "Silent Night", trust: "Trust Night" };
export const MOD_LINES: Record<HlMod, string | null> = {
  none: null,
  beat: null,
  silent: "Silent Night: no talking at all tonight, not even now. Use only what is written in your Codebook.",
  trust: "Trust Night: the Pilot can ask for a repeat three times tonight, and it costs a heart instead of time.",
};

/** The lighthouse grows with every ship you guide home together. */
export const LIGHTHOUSE = [
  { at: 0, name: "Lamp keepers" },
  { at: 25, name: "Little Beacon" },
  { at: 75, name: "Harbor Light" },
  { at: 150, name: "Coast Watch" },
  { at: 300, name: "Grand Lighthouse" },
] as const;
export function lighthouseOf(ships: number) {
  let i = 0;
  LIGHTHOUSE.forEach((r, k) => {
    if (ships >= r.at) i = k;
  });
  const next = LIGHTHOUSE[i + 1] ?? null;
  return { rank: LIGHTHOUSE[i], next, toNext: next ? next.at - ships : 0 };
}

/** How old the language is, in whole days since the first signal was written. */
export function languageAge(firstAt: string | null | undefined, now: number): number {
  if (!firstAt) return 0;
  return Math.max(0, Math.floor((now - new Date(firstAt).getTime()) / 86400000));
}

export function nightNotes(s: Pick<HlState, "night" | "kinds" | "trouble" | "ghosts" | "palette" | "secs"> & { mod?: HlMod }): string[] {
  const out = [`${s.kinds} kinds of boat tonight. Each one has to go to its own dock.`];
  if (s.trouble) out.push("Some boats are in trouble. Low on oil needs the buoy lever. Taking water needs the bell.");
  if (s.ghosts) out.push("Watch for ghost ships. They are not real. The Pilot must wave them off.");
  if (s.palette === "artw") out.push("A fourth lamp, white, is in the lamp room.");
  out.push(`Each ship reaches the harbour in ${s.secs} seconds. Each flash takes under a second to show.`);
  const twist = s.mod ? MOD_LINES[s.mod] : null;
  if (twist) out.push(twist);
  return out;
}

export const meaningLabel = (meaning: string): string => {
  if (meaning === "ghost") return "a ghost ship";
  const m = /^k(\d)(?::(oil|water))?$/.exec(meaning);
  if (!m) return meaning;
  const kind = KIND_NAMES[Number(m[1])] ?? "a boat";
  return m[2] === "oil" ? `${kind}, low on oil` : m[2] === "water" ? `${kind}, taking water` : kind;
};

/** A signal and its meaning count as agreed once it has worked twice and worked more often than it failed. */
export const isAgreed = (c: Pick<HlCode, "hits" | "misses">) => c.hits >= 2 && c.hits > c.misses;

export function sortCodes(codes: HlCode[]): HlCode[] {
  return [...codes].sort((a, b) => Number(isAgreed(b)) - Number(isAgreed(a)) || b.hits - a.hits || a.signal.length - b.signal.length || a.signal.localeCompare(b.signal));
}

/** The line shown when a ship is settled. */
export function revealText(r: HlReveal): string {
  const kind = KIND_NAMES[r.kind]?.toLowerCase() ?? "boat";
  if (r.ok) return r.ghost ? "Good eye. It was a ghost, and it faded away." : `Safe in port. The ${kind} is docked.`;
  if (r.timeout) return r.ghost ? "The ghost drifted off by itself." : `Too slow. The fog swallowed the ${kind}.`;
  if (r.ghost) return `That was a ghost ship, but the ${KIND_NAMES[r.chosen.kind]?.toLowerCase() ?? "boat"} dock was opened for it.`;
  if (r.chosen.kind === -1) return `The ${kind} was real, and it was waved off.`;
  if (r.chosen.kind !== r.kind) return `The ${kind} went to the ${DOCK_NAMES[r.chosen.kind] ?? "wrong dock"}. The crew look very confused.`;
  if (r.trouble === 1 && !r.chosen.buoy) return `The ${kind} was low on oil, and nobody lit the buoy.`;
  if (r.trouble === 2 && !r.chosen.bell) return `The ${kind} was taking water, and nobody rang the bell.`;
  if (r.trouble === 0 && r.chosen.buoy) return `The ${kind} was fine, but the buoy was lit anyway.`;
  if (r.trouble === 0 && r.chosen.bell) return `The ${kind} was fine, but the bell was rung anyway.`;
  return `The ${kind} got the wrong help.`;
}

/** Which flash (0-based) is lit at `elapsed` ms after a signal started, or -1 between and after. */
export function litFlash(elapsed: number, count: number): number {
  if (elapsed < 0) return -1;
  const i = Math.floor(elapsed / STEP_MS);
  if (i >= count) return -1;
  return elapsed - i * STEP_MS < FLASH_MS ? i : -1;
}
