import { SEASON_TINT, type Season, type Weather } from "../ambience.ts";

export type Rgb = [number, number, number];

const NIGHT: Rgb = [0x6c, 0x6c, 0x9c];
/** With the lamp off at night the room goes cooler and bluer, lit by the moon. */
const MOONLIT: Rgb = [0x5b, 0x6c, 0xa6];
const WEATHER_DIM: Record<Weather, number> = { clear: 1, breeze: 1, cloudy: 0.96, snow: 0.95, rain: 0.9 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface LightingInput {
  /** 0 (day) .. ~0.52 (deep night), from the sky model. */
  darkness: number;
  /** 0 (off) .. 1 (on); animates between the two. */
  lamp: number;
  season: Season;
  weather: Weather;
}

/** The multiplicative tint applied to the whole room, as 0..255 channels. */
export function roomTint({ darkness, lamp, season, weather }: LightingInput): Rgb {
  const night = Math.min(1, Math.max(0, darkness / 0.52));
  const moonlit = (1 - lamp) * night;
  const out: Rgb = [255, 255, 255];
  for (let c = 0; c < 3; c++) {
    let v = lerp(255, NIGHT[c], night);
    v = lerp(v, MOONLIT[c], moonlit * 0.75);
    v = (v * SEASON_TINT[season][c] * WEATHER_DIM[weather]);
    out[c] = Math.round(Math.min(255, Math.max(0, v)));
  }
  return out;
}

export const rgbToInt = ([r, g, b]: Rgb) => (r << 16) | (g << 8) | b;

/** How strongly the moonbeam falls across the floor (0..1). */
export function moonbeamStrength(input: { darkness: number; lamp: number; weather: Weather; moonLit: number }): number {
  const nightness = Math.min(1, Math.max(0, (input.darkness - 0.25) / 0.25));
  const cloud = input.weather === "clear" || input.weather === "breeze" ? 1 : 0.45;
  const phase = 0.3 + 0.7 * input.moonLit;
  // With the lamp on the beam is only a hint; with it off, it is the main light.
  const lampFactor = 0.18 + 0.82 * (1 - input.lamp);
  return nightness * cloud * phase * lampFactor;
}
