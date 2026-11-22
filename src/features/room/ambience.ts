/**
 * April's own seasons and weather. Nothing here talks to a weather service: the sky is generated from
 * the date, so both of you always see the same thing, and winter really is rainy and snowy.
 * Northern hemisphere. Weather changes every three hours, decided by a hash of the date block.
 */

export type Season = "winter" | "spring" | "summer" | "autumn";
export type Weather = "clear" | "cloudy" | "rain" | "snow" | "breeze";

export const BLOCK_MS = 3 * 60 * 60 * 1000;

export function seasonOf(date: Date): Season {
  const month = date.getUTCMonth(); // 0 = January
  if (month === 11 || month <= 1) return "winter";
  if (month <= 4) return "spring";
  if (month <= 7) return "summer";
  return "autumn";
}

/** Share of three-hour blocks for each weather, per season. Each row sums to 1. */
export const WEATHER_ODDS: Record<Season, Array<[Weather, number]>> = {
  winter: [["rain", 0.32], ["snow", 0.22], ["cloudy", 0.24], ["clear", 0.22]],
  spring: [["clear", 0.4], ["breeze", 0.2], ["cloudy", 0.2], ["rain", 0.2]],
  summer: [["clear", 0.8], ["cloudy", 0.2]],
  autumn: [["clear", 0.3], ["cloudy", 0.25], ["breeze", 0.25], ["rain", 0.2]],
};

/** Small, fast, well-mixed 32-bit hash to a number in [0, 1). */
export function hash01(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function weatherFor(date: Date): Weather {
  const block = Math.floor(date.getTime() / BLOCK_MS);
  const roll = hash01(block);
  let acc = 0;
  for (const [weather, share] of WEATHER_ODDS[seasonOf(date)]) {
    acc += share;
    if (roll < acc) return weather;
  }
  return "clear";
}

export interface Ambience {
  season: Season;
  weather: Weather;
}

export function ambienceAt(date: Date): Ambience {
  return { season: seasonOf(date), weather: weatherFor(date) };
}

const SEASONS: readonly string[] = ["winter", "spring", "summer", "autumn"];
const WEATHERS: readonly string[] = ["clear", "cloudy", "rain", "snow", "breeze"];

/**
 * The ambience for a date, with optional development overrides. Missing, undefined or invalid override
 * values are ignored (an explicit `undefined` must never replace the real value).
 */
export function resolveAmbience(date: Date, override?: { season?: string | null; weather?: string | null }): Ambience {
  const base = ambienceAt(date);
  return {
    season: override?.season && SEASONS.includes(override.season) ? (override.season as Season) : base.season,
    weather: override?.weather && WEATHERS.includes(override.weather) ? (override.weather as Weather) : base.weather,
  };
}

const SEASON_NAME: Record<Season, string> = { winter: "Winter", spring: "Spring", summer: "Summer", autumn: "Autumn" };
const WEATHER_TEXT: Record<Weather, string> = {
  clear: "clear skies",
  cloudy: "cloudy",
  rain: "rain",
  snow: "snow",
  breeze: "a breezy day",
};

export function describeAmbience(a: Ambience): string {
  return `${SEASON_NAME[a.season]} · ${WEATHER_TEXT[a.weather]}`;
}

/** A soft per-season colour wash multiplied over the room (white = no change). */
export const SEASON_TINT: Record<Season, [number, number, number]> = {
  winter: [0.93, 0.96, 1.0],
  spring: [1.0, 0.97, 0.98],
  summer: [1.0, 0.99, 0.93],
  autumn: [1.0, 0.95, 0.88],
};
