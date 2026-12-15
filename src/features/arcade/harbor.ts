import type { HlCode, HlReveal, HlState } from "@/features/arcade/classics";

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
export function nightNotes(s: Pick<HlState, "night" | "kinds" | "trouble" | "ghosts" | "palette" | "secs">): string[] {
  const out = [`${s.kinds} kinds of boat tonight. Each one has to go to its own dock.`];
  if (s.trouble) out.push("Some boats are in trouble. Low on oil needs the buoy lever. Taking water needs the bell.");
  if (s.ghosts) out.push("Watch for ghost ships. They are not real. The Pilot must wave them off.");
  if (s.palette === "artw") out.push("A fourth lamp, white, is in the lamp room.");
  out.push(`Each ship reaches the harbour in ${s.secs} seconds. Each flash takes under a second to show.`);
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
