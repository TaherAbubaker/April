/** What the window can honestly show without any outside service: the real time of day and moon. */

const SYNODIC_DAYS = 29.530588853;
/** A known new moon: 2000-01-06 18:14 UTC. */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

export interface MoonPhase {
  name: string;
  /** 0..1 through the lunar cycle. */
  age: number;
  /** 0..1 how much of the disc is lit. */
  lit: number;
}

const NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];

export function moonPhase(date: Date): MoonPhase {
  const days = (date.getTime() - NEW_MOON_MS) / 86_400_000;
  const age = (((days / SYNODIC_DAYS) % 1) + 1) % 1;
  const lit = (1 - Math.cos(age * 2 * Math.PI)) / 2;
  return { name: NAMES[Math.floor(age * 8 + 0.5) % 8], age, lit };
}

export function timeOfDayLabel(hour: number): string {
  if (hour >= 5 && hour < 8) return "Early morning";
  if (hour >= 8 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 17) return "Afternoon";
  if (hour >= 17 && hour < 20) return "Evening";
  return "Night";
}

export function outsideMessage(hour: number): string {
  if (hour >= 5 && hour < 8) return "The sky is just turning pink. Early light.";
  if (hour >= 8 && hour < 17) return "It's daytime out there. The window's bright.";
  if (hour >= 17 && hour < 20) return "The sun is setting. The lamp is warming up.";
  return "It's night outside. The stars are out and the lamp is glowing.";
}
