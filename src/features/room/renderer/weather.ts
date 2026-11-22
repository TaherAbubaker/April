import { hash01, type Ambience } from "../ambience";
import { rect, type Ctx } from "./palette";

const COUNT = 22;

/**
 * Paints the weather layer over the window view (transparent where the sky should show through).
 * `tick` advances the animation; pass 0 for a still picture (reduced motion).
 */
export function paintWeather(ctx: Ctx, width: number, height: number, a: Ambience, tick: number, night: boolean): void {
  ctx.clearRect(0, 0, width, height);
  const { weather, season } = a;

  if (weather === "cloudy" || weather === "rain" || weather === "snow") {
    const heavy = weather !== "cloudy";
    // mute the sun/moon behind the cloud deck
    ctx.globalAlpha = heavy ? 0.5 : 0.28;
    rect(ctx, night ? "#3d3a5a" : weather === "rain" ? "#7d8696" : "#aeb6c4", 0, 0, width, height * (heavy ? 0.75 : 0.5));
    ctx.globalAlpha = 1;
    const base = night ? "#5b5578" : weather === "rain" ? "#8b93a3" : "#d2d7df";
    const shade = night ? "#4a4568" : weather === "rain" ? "#767e8f" : "#bcc3cf";
    const drift = Math.floor(tick / 6);
    const banks: Array<[number, number, number, number]> = heavy
      ? [[0, 0, 38, 7], [4, 7, 28, 3], [22, 8, 14, 2]]
      : [[0, 1, 15, 4], [18, 4, 18, 4], [8, 9, 10, 2]];
    for (const [x, y, w, h] of banks) {
      const dx = (drift + x) % 6 === 0 ? 1 : 0;
      rect(ctx, base, x + dx, y, w, h);
      rect(ctx, shade, x + dx, y + h - 1, w, 1);
    }
  }

  if (weather === "rain") {
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < COUNT + 6; i++) {
      const x0 = Math.floor(hash01(i * 7 + 1) * (width + 8)) - 4;
      const y = Math.floor((tick * 3 + hash01(i * 13 + 5) * height * 2) % (height + 3)) - 3;
      const x = x0 - Math.floor(y / 4);
      if (y > 6) rect(ctx, night ? "#8fb0e0" : "#c4def5", x, y, 1, 3);
    }
    ctx.globalAlpha = 1;
  } else if (weather === "snow") {
    for (let i = 0; i < COUNT + 6; i++) {
      const sway = Math.sin(tick / 7 + i) * 2;
      const x = Math.floor(hash01(i * 11 + 3) * width + sway);
      const y = Math.floor((tick * 0.7 + hash01(i * 17 + 9) * height * 2) % (height + 2));
      if (y > 6) rect(ctx, "#ffffff", x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
  } else if (weather === "breeze") {
    const colours = season === "autumn" ? ["#d98a42", "#b9552f", "#e6b04a"] : ["#f7c6d4", "#fadadf", "#f0a3b5"];
    for (let i = 0; i < 9; i++) {
      const x = Math.floor((tick * 0.9 + hash01(i * 19 + 2) * width * 2) % (width + 6)) - 3;
      const y = Math.floor(5 + ((hash01(i * 23 + 4) * (height - 8) + tick * 0.35 + Math.sin(tick / 5 + i) * 2) % (height - 6)));
      rect(ctx, colours[i % colours.length], x, y, season === "autumn" ? 2 : 1, 1);
    }
  }
}
