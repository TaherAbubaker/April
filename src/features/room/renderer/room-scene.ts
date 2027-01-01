import Phaser from "phaser";
import {
  FLOOR_LINE,
  ROOM_HEIGHT,
  ROOM_WIDTH,
  type Person,
  type PlacedItem,
  type RoomArea,
  type RoomLife,
  type RoomState,
} from "../types";
import { INTERACTIONS } from "../interactions";
import { resolveAmbience, type Ambience } from "../ambience";
import { moonPhase } from "../window";
import { moonbeamStrength, rgbToInt, roomTint } from "./lighting";
import { paintWeather } from "./weather";
import { facingLeft, positionAt, visibleActivity } from "../world/motion";
import type { Actor, VisibleActivity, WorldView } from "../world/types";
import { AVATAR_FRAMES, AVATAR_SIZE, paintAvatar, type AvatarFrame } from "./avatar";
import { paintBackdrop } from "./backdrop";
import { CAT_SIZE, FX_SIZE, isCatAccessory, paintCat, paintHeart, paintYarn, paintZ, type CatFrame } from "./cat";
import { C, ellipse, hexToInt, rect } from "./palette";
import { levelForXp } from "@/features/progression/room-level";
import { fernStage, sofaTier } from "../growth";
import { SPRITES, WINDOW_PANE, fallbackSprite } from "./sprites";
import { BD_WINDOW_PANE } from "./sprites-birthday";
import { FERN_STAGES, SOFA_TIERS } from "./sprites-growth";
import { BUBBLE_SIZE, paintBubble } from "./sprites-emotes";
import { BUBBLE_MS, EMOTE_KEYS, isEmoteKey } from "../emotes";
import { normaliseHour, paintSky, skyForHour } from "./time-of-day";

export const ROOM_SCENE_KEY = "april-room";

export interface HoverInfo {
  label: string;
  hint: string;
  /** Room-pixel position of the anchor point above the object. */
  x: number;
  y: number;
}

/** The scene reports what people click; it never decides what happens. The shared world does. */
export interface RoomHooks {
  onFloorClick(x: number, y: number): void;
  onItemClick(item: PlacedItem): void;
  onCatClick(cat: Actor): void;
  /** Someone clicked on my own character (the shell opens the emote wheel). */
  onPersonClick?(person: Actor): void;
  onHover(info: HoverInfo | null): void;
  /** The scene could not be built; the page shows an honest message instead of a black box. */
  onError(error: unknown): void;
}

/** What is happening at the party right now, as the room should show it (read every frame; Birthday Room only). */
export interface PartyVisual {
  candles: boolean;
  /** The most recent banner-flag tap (0-4) and when it happened (ms since epoch, server time). */
  flag: { idx: number; at: number } | null;
  /** When the candles were last blown out (ms since epoch, server time). */
  blownAt: number | null;
  playing: boolean;
}

export interface RoomSceneInit {
  room: RoomState;
  /** My own user id: only my character reacts to clicks. */
  meId?: string;
  /** The Arcade is always dark: dim, bluish light with the machines glowing. */
  area?: RoomArea;
  /** Everyone who can appear in the room (for avatar colours). */
  people: Person[];
  world: WorldView;
  /** Latest shared state of the lamp and fern (read every frame). */
  life(): RoomLife;
  /** Whether the jukebox is playing for you, and whether your person is listening too (optional). */
  music?(): { playing: boolean; together: boolean };
  /** Birthday Room: candles, banner flags and music, shared by both of you. */
  party?(): PartyVisual;
  reducedMotion: boolean;
  /** Integer pixel multiplier for crisp rendering (canvas = 320*zoom x 180*zoom). */
  zoom: number;
  hooks: RoomHooks;
  /** Dev/testing only: force the local hour (0..24). */
  hourOverride?: number;
  /** Dev/testing only: force the season and/or weather. */
  ambienceOverride?: { season?: string | null; weather?: string | null };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Frame = string;

/** Draws one actor (a person or the cat) from its shared-world state. Holds no state of its own. */
class ActorView {
  readonly image: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private yarn: Phaser.GameObjects.Image | null = null;
  private bubbleImg: Phaser.GameObjects.Image | null = null;
  private bubbleKey = "";
  private fxClock = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly actor: Actor,
    private readonly textureKey: (frame: Frame) => string,
  ) {
    this.shadow = scene.add.image(0, 0, "shadow").setAlpha(0.28).setScale(actor.kind === "cat" ? 0.55 : 0.8, 1);
    this.image = scene.add.image(0, 0, textureKey("idle0")).setOrigin(0.5, 1);
  }

  private big = 1;
  setBig(k: number) {
    this.big = k;
    this.image.setScale(k);
    this.shadow.setScale(0.8 * k, k);
  }

  setTint(color: number) {
    this.image.setTint(color);
    this.shadow.setTint(color);
    this.yarn?.setTint(color);
  }

  destroy() {
    this.image.destroy();
    this.shadow.destroy();
    this.yarn?.destroy();
    this.bubbleImg?.destroy();
  }

  /** Pixel position at `now` (for tooltips and effects). */
  update(actor: Actor, now: number, timeMs: number, deltaMs: number, ctx: { reduced: boolean; seatY: (seatId: string) => number | null }) {
    // Reduced motion: no tweening. Show the destination and the settled activity.
    const t = ctx.reduced ? Math.max(now, actor.walkStartedAt + actor.walkMs) : now;
    const act = visibleActivity(actor, t);
    const pos = ctx.reduced ? { x: actor.x, y: actor.y } : positionAt(actor, t);
    const toggle = (period: number) => (ctx.reduced ? 0 : Math.floor(timeMs / period) % 2);

    const frame = actor.kind === "cat" ? this.catFrame(act, toggle) : this.personFrame(act, toggle);
    this.image.setTexture(this.textureKey(frame));
    this.image.setPosition(Math.round(pos.x), Math.round(pos.y));
    this.image.setFlipX(facingLeft(actor, t));

    // Seated or perched actors draw just in front of the furniture they are on; everyone else sorts by y.
    const seatY = actor.seatId ? ctx.seatY(actor.seatId) : null;
    const atRest = act !== "walk";
    this.image.setDepth(seatY !== null && atRest ? seatY + 1 : pos.y);
    const hideShadow = seatY !== null && atRest;
    this.shadow.setVisible(!hideShadow).setPosition(Math.round(pos.x), Math.round(pos.y)).setDepth(pos.y - 0.1);

    if (!ctx.reduced) this.effects(act, actor, pos, timeMs, deltaMs);
    this.updateBubble(actor, pos, now, (frame === "sit" ? 18 : 22) * this.big, ctx.reduced);
  }

  /** A pixel speech bubble that pops in, bobs a little and fades out; plain and still when motion is reduced. */
  private updateBubble(actor: Actor, pos: { x: number; y: number }, now: number, headHeight: number, reduced: boolean) {
    const until = actor.bubbleUntil ?? 0;
    const live = actor.kind === "person" && isEmoteKey(actor.bubble) && until > now && until - now <= BUBBLE_MS + 500;
    if (!live) {
      this.bubbleImg?.setVisible(false);
      return;
    }
    if (!this.bubbleImg) this.bubbleImg = this.scene.add.image(0, 0, `bubble:${actor.bubble}`).setOrigin(0.5, 1).setDepth(9600);
    if (this.bubbleKey !== actor.bubble) {
      this.bubbleKey = actor.bubble as string;
      this.bubbleImg.setTexture(`bubble:${actor.bubble}`);
    }
    const age = BUBBLE_MS - (until - now);
    const left = until - now;
    const pop = reduced ? 1 : Math.min(1, Math.max(0, age) / 200);
    const back = 1 + 1.7 * Math.pow(pop - 1, 3) + 0.7 * Math.pow(pop - 1, 2); // easeOutBack
    const bob = reduced ? 0 : Math.round(Math.sin(now / 320));
    this.bubbleImg
      .setVisible(true)
      .setPosition(Math.round(pos.x), Math.round(pos.y - headHeight - 1 + bob))
      .setScale(reduced ? 1 : Math.max(0.1, back))
      .setAlpha(left < 450 ? Math.max(0, left / 450) : 1);
  }

  private personFrame(act: VisibleActivity, toggle: (p: number) => number): AvatarFrame {
    switch (act) {
      case "walk": return toggle(170) ? "walk1" : "walk0";
      case "sit": return "sit";
      case "wave": return toggle(260) ? "wave1" : "wave0";
      case "dance": return toggle(220) ? "dance1" : "dance0";
      default: return toggle(800) ? "idle1" : "idle0";
    }
  }

  private catFrame(act: VisibleActivity, toggle: (p: number) => number): CatFrame {
    switch (act) {
      case "walk": return toggle(150) ? "walk1" : "walk0";
      case "purr": return "purr";
      case "sleep": return toggle(1500) ? "sleep1" : "sleep0";
      case "loaf": return "loaf";
      case "stretch": return "stretch";
      case "play": return toggle(280) ? "play1" : "play0";
      case "groom": return toggle(420) ? "groom1" : "groom0";
      default: return toggle(900) ? "sit1" : "sit0";
    }
  }

  private effects(act: VisibleActivity, actor: Actor, pos: { x: number; y: number }, timeMs: number, deltaMs: number) {
    if (actor.kind !== "cat") return;
    this.fxClock += deltaMs;

    if (act === "purr" && this.fxClock > 550) {
      this.fxClock = 0;
      this.float("heart", pos.x + (Math.random() * 8 - 2), pos.y - 14, 0, -12);
    } else if (act === "sleep" && this.fxClock > 1500) {
      this.fxClock = 0;
      this.float("z", pos.x + 6, pos.y - 10, 4, -9);
    }

    if (act === "play") {
      if (!this.yarn) this.yarn = this.scene.add.image(0, 0, "yarn").setOrigin(0.5, 1).setDepth(8500);
      const side = facingLeft(actor, timeMs) ? -1 : 1;
      const hop = Math.abs(Math.sin(timeMs / 260)) * 3;
      this.yarn.setVisible(true).setPosition(Math.round(pos.x + side * 14 + Math.sin(timeMs / 700) * 3), Math.round(pos.y - hop));
    } else {
      this.yarn?.setVisible(false);
    }
  }

  private float(key: string, x: number, y: number, dx: number, dy: number) {
    const fx = this.scene.add.image(Math.round(x), Math.round(y), key).setDepth(9500);
    this.scene.tweens.add({
      targets: fx,
      x: fx.x + dx,
      y: fx.y + dy,
      alpha: 0,
      duration: 1400,
      ease: "Sine.easeOut",
      onComplete: () => fx.destroy(),
    });
  }
}

export class RoomScene extends Phaser.Scene {
  private cfg!: RoomSceneInit;
  private views = new Map<string, ActorView>();
  private furnitureY = new Map<string, number>();
  private tintables: Phaser.GameObjects.Image[] = [];
  private skyImages: Phaser.GameObjects.Image[] = [];
  private glows: Array<{ image: Phaser.GameObjects.Image; strength: number }> = [];
  private highlight!: Phaser.GameObjects.Graphics;
  private skyCtx: CanvasRenderingContext2D | null = null;
  private skyTexture: Phaser.Textures.CanvasTexture | null = null;
  private clock = 0;
  private skyClock = 0;
  private currentTint = 0xffffff;
  private peopleById = new Map<string, Person>();
  private hoveringCat = false;
  private catAccessory = "none";
  private weatherCtx: CanvasRenderingContext2D | null = null;
  private weatherTexture: Phaser.Textures.CanvasTexture | null = null;
  /** The Birthday Room's wide window has its own, bigger sky and weather pictures. */
  private flagImages = new Map<string, Phaser.GameObjects.Image>();
  private cakeItem: PlacedItem | null = null;
  private cakeGlow: Phaser.GameObjects.Image | null = null;
  private flames: Phaser.GameObjects.Graphics | null = null;
  private jukeboxParty: PlacedItem | null = null;
  private partyPane: { x: number; y: number; w: number; h: number; depth: number } | null = null;
  private paneMask: Phaser.Display.Masks.GeometryMask | null = null;
  private seenFlagAt: number | null | undefined = undefined;
  private seenBlownAt: number | null | undefined = undefined;
  private fireworkClock = 3000;
  private partyNoteClock = 0;
  private wideSky: { ctx: CanvasRenderingContext2D; tex: Phaser.Textures.CanvasTexture } | null = null;
  private wideWeather: { ctx: CanvasRenderingContext2D; tex: Phaser.Textures.CanvasTexture } | null = null;
  private lampLevel = 1;
  private lampGlows: Array<{ image: Phaser.GameObjects.Image; strength: number }> = [];
  private moonbeam: Phaser.GameObjects.Image | null = null;
  private windowSpot: { x: number; y: number } | null = null;
  private fern: { item: PlacedItem; image: Phaser.GameObjects.Image; bloom: Phaser.GameObjects.Image | null } | null = null;
  private sofa: Phaser.GameObjects.Image | null = null;
  private lampShade: Phaser.GameObjects.Image | null = null;
  private shownFernStage = -1;
  private shownSofaTier = -1;
  private lastWatered: string | null = null;
  private sparkleClock = 0;
  private jukebox: { item: PlacedItem; glow: Phaser.GameObjects.Image } | null = null;
  private musicLevel = 0;
  private noteClock = 0;
  private weatherTick = -1;
  private ambience: Ambience = { season: "summer", weather: "clear" };
  private darkness = 0;
  private moonLit = 0.5;

  constructor() {
    super(ROOM_SCENE_KEY);
  }

  init(data: RoomSceneInit) {
    this.cfg = data;
  }

  create() {
    try {
      this.build();
    } catch (error) {
      console.error("The room scene failed to build", error);
      this.cfg.hooks.onError(error);
    }
  }

  private build() {
    const { room, people, zoom } = this.cfg;

    const cam = this.cameras.main;
    cam.setZoom(zoom);
    cam.centerOn(ROOM_WIDTH / 2, ROOM_HEIGHT / 2);
    cam.setRoundPixels(true);

    for (const p of people) this.peopleById.set(p.id, p);
    for (const f of room.furniture) this.furnitureY.set(f.id, f.y);

    this.lampLevel = this.cfg.life().lampOn ? 1 : 0;
    this.lastWatered = this.cfg.life().fernWateredAt;
    this.makeTextures(room, people);

    const backdrop = this.add.image(0, 0, "backdrop").setOrigin(0, 0).setDepth(-10000);
    this.tintables.push(backdrop);

    // Clicking bare wall/floor asks the shared world to walk me there.
    backdrop.setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, 0, ROOM_WIDTH, ROOM_HEIGHT), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
    backdrop.on("pointerdown", (p: Phaser.Input.Pointer) => this.cfg.hooks.onFloorClick(p.worldX, p.worldY));

    this.highlight = this.add.graphics().setDepth(9000);
    for (const item of room.furniture) this.placeItem(item);

    this.addMoonbeam();
    this.applyTime(true);
    this.input.setTopOnly(true);
  }

  // ---------------------------------------------------------------- textures

  private makeTextures(room: RoomState, people: Person[]) {
    const canvasTex = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
      const tex = this.textures.createCanvas(key, w, h);
      if (!tex) throw new Error(`Could not create texture ${key}`);
      draw(tex.getContext());
      tex.refresh();
      return tex;
    };

    canvasTex("backdrop", ROOM_WIDTH, ROOM_HEIGHT, (ctx) => paintBackdrop(ctx, room.wallKey, room.floorKey));

    canvasTex("shadow", 24, 6, (ctx) => {
      ellipse(ctx, "#2a1a20", 12, 3, 11, 2);
      ellipse(ctx, "#2a1a20", 12, 3, 9, 3);
    });

    canvasTex("glow", 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,214,140,0.85)");
      g.addColorStop(0.45, "rgba(255,196,110,0.32)");
      g.addColorStop(1, "rgba(255,190,100,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });

    canvasTex("heart", FX_SIZE.heart, FX_SIZE.heart, paintHeart);
    canvasTex("z", FX_SIZE.z, FX_SIZE.z, paintZ);
    canvasTex("yarn", FX_SIZE.yarn, FX_SIZE.yarn, paintYarn);
    for (const key of EMOTE_KEYS) canvasTex(`bubble:${key}`, BUBBLE_SIZE.width, BUBBLE_SIZE.height, (ctx) => paintBubble(ctx, key));

    for (const item of room.furniture) {
      if (item.key === "sofa" || item.key === "plant_fern") continue; // these grow: painted per look below
      const key = `item:${item.key}`;
      if (this.textures.exists(key)) continue;
      const def = SPRITES[item.key] ?? fallbackSprite(item.width, item.height);
      canvasTex(key, def.width, def.height, (ctx) => def.paint(ctx));
    }
    if (room.furniture.some((i) => i.key === "sofa")) {
      SOFA_TIERS.forEach((def, i) => canvasTex(`item:sofa:${i}`, def.width, def.height, (ctx) => def.paint(ctx)));
    }
    if (room.furniture.some((i) => i.key === "plant_fern")) {
      FERN_STAGES.forEach((def, i) => {
        canvasTex(`item:plant_fern:${i}`, def.width, def.height, (ctx) => def.paint(ctx));
        for (const [name, spots] of [["a", def.bloomSpots.a], ["b", def.bloomSpots.b]] as const) {
          canvasTex(`fern-bloom-${i}-${name}`, def.width, def.height, (ctx) => {
            for (const [x, y] of spots) {
              rect(ctx, "#f0a3b5", x, y, 3, 3);
              rect(ctx, "#fff3dc", x + 1, y + 1, 1, 1);
            }
          });
        }
      });
    }

    for (const person of people) {
      for (const frame of AVATAR_FRAMES) {
        const { width, height } = AVATAR_SIZE[frame];
        canvasTex(`avatar:${person.id}:${frame}`, width, height, (ctx) => paintAvatar(ctx, person.avatar, frame));
      }
    }

    this.skyTexture = canvasTex("sky", WINDOW_PANE.width, WINDOW_PANE.height, () => {});
    this.skyCtx = this.skyTexture.getContext();
    this.weatherTexture = canvasTex("weather", WINDOW_PANE.width, WINDOW_PANE.height, () => {});
    this.weatherCtx = this.weatherTexture.getContext();
    if (this.cfg.area === "birthday") {
      const ws = canvasTex("sky-wide", BD_WINDOW_PANE.width, BD_WINDOW_PANE.height, () => {});
      this.wideSky = { ctx: ws.getContext(), tex: ws };
      const ww = canvasTex("weather-wide", BD_WINDOW_PANE.width, BD_WINDOW_PANE.height, () => {});
      this.wideWeather = { ctx: ww.getContext(), tex: ww };
    }

    canvasTex("drop", 3, 4, (ctx) => {
      ctx.fillStyle = "#8fc4ee";
      ctx.fillRect(1, 0, 1, 1);
      ctx.fillRect(0, 1, 3, 2);
      ctx.fillRect(1, 3, 1, 1);
    });
    canvasTex("note", 5, 7, (ctx) => {
      ctx.fillStyle = "#f0a3b5";
      ctx.fillRect(0, 5, 3, 2);
      ctx.fillRect(2, 0, 1, 6);
      ctx.fillRect(3, 0, 2, 1);
      ctx.fillRect(4, 1, 1, 2);
    });
    canvasTex("lamp-lit", 8, 8, (ctx) => {
      rect(ctx, "#ffe9a0", 2, 0, 4, 2);
      rect(ctx, "#ffe9a0", 1, 2, 6, 3);
      rect(ctx, "#fff7cf", 0, 5, 8, 3);
    });
    canvasTex("sparkle", 3, 3, (ctx) => {
      ctx.fillStyle = "#fff3b0";
      ctx.fillRect(1, 0, 1, 3);
      ctx.fillRect(0, 1, 3, 1);
    });
    // Moonlight through the four panes of the window, falling diagonally across the floor.
    canvasTex("moonbeam", 84, 70, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 70);
      g.addColorStop(0, "rgba(205,220,255,0.85)");
      g.addColorStop(1, "rgba(205,220,255,0)");
      ctx.fillStyle = g;
      const quad = (x0: number, x1: number, y0: number, y1: number) => {
        const slant = 26 / 70;
        ctx.beginPath();
        ctx.moveTo(x0 + y0 * slant, y0);
        ctx.lineTo(x1 + y0 * slant, y0);
        ctx.lineTo(x1 + y1 * slant, y1);
        ctx.lineTo(x0 + y1 * slant, y1);
        ctx.closePath();
        ctx.fill();
      };
      for (const [x0, x1] of [[0, 17], [20, 37]] as const) for (const [y0, y1] of [[0, 28], [32, 70]] as const) quad(x0, x1, y0, y1);
    });
  }

  // ------------------------------------------------------------------- items

  private placeItem(item: PlacedItem) {
    const isRug = item.layer < 0;
    const depth = item.layer * 1000 + item.y;

    if (item.placement === "floor" && !isRug) {
      const shadow = this.add
        .image(item.x, item.y - 1, "shadow")
        .setAlpha(0.3)
        .setScale((item.width * 0.95) / 24, 1.2)
        .setDepth(depth - 0.2);
      this.tintables.push(shadow);
    }

    if (item.key === "window_day") {
      const sky = this.add
        .image(item.x - item.width / 2 + WINDOW_PANE.x, item.y - item.height + WINDOW_PANE.y, "sky")
        .setOrigin(0, 0)
        .setDepth(depth - 0.5);
      this.skyImages.push(sky);
      this.add
        .image(sky.x, sky.y, "weather")
        .setOrigin(0, 0)
        .setDepth(depth - 0.4);
      this.windowSpot = { x: item.x, y: item.y - 3 };
    }

    if (item.key === "bd_window") {
      const x = item.x - item.width / 2 + BD_WINDOW_PANE.x;
      const y = item.y - item.height + BD_WINDOW_PANE.y;
      this.skyImages.push(this.add.image(x, y, "sky-wide").setOrigin(0, 0).setDepth(depth - 0.5));
      this.add.image(x, y, "weather-wide").setOrigin(0, 0).setDepth(depth - 0.4);
      this.partyPane = { x, y, w: BD_WINDOW_PANE.width, h: BD_WINDOW_PANE.height, depth: depth - 0.3 };
      const maskShape = this.make.graphics({}, false);
      maskShape.fillStyle(0xffffff).fillRect(x, y, BD_WINDOW_PANE.width, BD_WINDOW_PANE.height);
      this.paneMask = maskShape.createGeometryMask();
    }

    const level = levelForXp(this.cfg.life().xp);
    const textureKey =
      item.key === "sofa" ? `item:sofa:${sofaTier(level)}` : item.key === "plant_fern" ? `item:plant_fern:${fernStage(level)}` : `item:${item.key}`;
    const image = this.add.image(item.x, item.y, textureKey).setOrigin(0.5, 1).setDepth(depth).setFlipX(item.flipped);
    this.tintables.push(image);
    if (item.key === "sofa") {
      this.sofa = image;
      this.shownSofaTier = sofaTier(level);
    }
    if (item.key === "plant_fern") {
      const bloom = this.add.image(item.x, item.y, `fern-bloom-${fernStage(level)}-a`).setOrigin(0.5, 1).setDepth(depth + 0.1).setFlipX(item.flipped).setVisible(false);
      this.tintables.push(bloom);
      this.fern = { item, image, bloom };
      this.shownFernStage = fernStage(level);
    }

    if (item.key === "floor_lamp") {
      this.addGlow(item.x, item.y - 34, 1.1, 1, true);
      this.lampShade = this.add
        .image(item.x - 4, item.y - item.height + 2, "lamp-lit")
        .setOrigin(0, 0)
        .setDepth(depth + 0.2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0);
    }
    if (item.key === "desk_setup") this.addGlow(item.x - 2, item.y - 28, 0.55, 0.55);
    if (item.key === "jukebox") {
      const glow = this.add.image(item.x, item.y - 16, "glow").setScale(0.6).setDepth(8000).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      glow.setTint(0xf0a3b5);
      this.jukebox = { item, glow };
    }
    if (item.key === "bd_cake") {
      this.cakeItem = item;
      this.cakeGlow = this.add.image(item.x, item.y - 38, "glow").setScale(1.3).setDepth(8000).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      this.flames = this.add.graphics().setDepth(depth + 0.1);
    }
    if (item.key === "bd_jukebox") {
      this.jukeboxParty = item;
      this.addGlow(item.x, item.y - 26, 0.7, 0.8);
    }
    if (item.key.startsWith("bd_flag_")) {
      // flags hang from their peg, so they swing from the top
      image.setOrigin(0.5, 0).setY(item.y - item.height);
      this.flagImages.set(item.key, image);
    }
    if (item.key === "arcade") this.addGlow(item.x, item.y - 28, 0.5, 0.5);
    if (item.key === "arc_cabinet") this.addGlow(item.x, item.y - 26, 0.9, 0.9);
    if (item.key === "arc_neon") this.addGlow(item.x, item.y - 8, 1.2, 0.8);
    if (item.key === "arc_board") this.addGlow(item.x, item.y - 22, 0.8, 0.55);

    if (!item.interaction) return;
    const def = INTERACTIONS[item.interaction];
    // Read from the image each time: the fern and sofa change size/look as the room levels up.
    const bounds = () => new Phaser.Geom.Rectangle(Math.round(item.x - image.width / 2), item.y - image.height, image.width, image.height);

    image.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(0, 0, image.width, image.height),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    image.on("pointerover", () => {
      const b = bounds();
      this.drawHighlight(b);
      this.cfg.hooks.onHover({ label: item.interaction === "sit" ? item.name : def.label, hint: def.ready ? def.hint : `${def.hint} (coming soon)`, x: item.x, y: b.y - 2 });
    });
    image.on("pointerout", () => {
      this.highlight.clear();
      this.cfg.hooks.onHover(null);
    });
    image.on("pointerdown", () => this.cfg.hooks.onItemClick(item));
  }

  private drawHighlight(b: Phaser.Geom.Rectangle) {
    const g = this.highlight;
    g.clear();
    g.lineStyle(1, hexToInt(C.cream), 1);
    g.strokeRect(b.x - 1.5, b.y - 1.5, b.width + 3, b.height + 3);
    g.lineStyle(1, hexToInt(C.rose), 1);
    g.strokeRect(b.x - 2.5, b.y - 2.5, b.width + 5, b.height + 5);
  }

  private addGlow(x: number, y: number, scale: number, strength: number, isLamp = false) {
    const image = this.add.image(x, y, "glow").setScale(scale).setDepth(8000).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    (isLamp ? this.lampGlows : this.glows).push({ image, strength });
  }

  private addMoonbeam() {
    if (!this.windowSpot) return;
    this.moonbeam = this.add
      .image(this.windowSpot.x - 19, this.windowSpot.y, "moonbeam")
      .setOrigin(0, 0)
      .setDepth(-500)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);
  }

  // ------------------------------------------------------------- actors

  private textureKeyFor(actor: Actor): ((frame: Frame) => string) | null {
    if (actor.kind === "cat") return (f) => this.catTexture(f === "idle0" ? "sit0" : (f as CatFrame));
    if (!actor.userId || !this.peopleById.has(actor.userId)) return null;
    const id = actor.userId;
    return (f) => `avatar:${id}:${f}`;
  }

  /** Lucky's frames are painted on first use, per accessory, and cached as textures. */
  private catTexture(frame: CatFrame): string {
    const key = `cat:${this.catAccessory}:${frame}`;
    if (!this.textures.exists(key)) {
      const tex = this.textures.createCanvas(key, CAT_SIZE.width, CAT_SIZE.height);
      if (tex) {
        paintCat(tex.getContext(), frame, this.catAccessory === "none" ? null : this.catAccessory);
        tex.refresh();
      }
    }
    return key;
  }

  private ensureView(actor: Actor): ActorView | null {
    const existing = this.views.get(actor.id);
    if (existing) return existing;
    const key = this.textureKeyFor(actor);
    if (!key) return null;
    const view = new ActorView(this, actor, key);
    view.setTint(this.currentTint);
    // in the Birthday Room the two of you stand a little bigger
    if (this.cfg.area === "birthday" && actor.kind === "person") view.setBig(1.25);
    if (actor.kind === "cat") {
      view.image.setInteractive({
        hitArea: new Phaser.Geom.Rectangle(-5, -7, CAT_SIZE.width + 10, CAT_SIZE.height + 12),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        useHandCursor: true,
      });
      view.image.on("pointerover", () => (this.hoveringCat = true));
      view.image.on("pointerout", () => {
        this.hoveringCat = false;
        this.cfg.hooks.onHover(null);
      });
      view.image.on("pointerdown", () => {
        const latest = this.cfg.world.actors().find((a) => a.id === actor.id);
        if (latest) this.cfg.hooks.onCatClick(latest);
      });
    }
    if (actor.kind === "person" && this.cfg.meId && actor.userId === this.cfg.meId) {
      view.image.setInteractive({
        hitArea: new Phaser.Geom.Rectangle(-3, -4, 20, 28),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        useHandCursor: true,
      });
      view.image.on("pointerdown", () => {
        const latest = this.cfg.world.actors().find((a) => a.id === actor.id);
        if (latest) this.cfg.hooks.onPersonClick?.(latest);
      });
    }
    this.views.set(actor.id, view);
    return view;
  }

  // -------------------------------------------------------------------- time

  private currentHour() {
    if (this.cfg.hourOverride !== undefined) return normaliseHour(this.cfg.hourOverride);
    const now = new Date();
    return now.getHours() + now.getMinutes() / 60;
  }

  private currentDate() {
    return new Date();
  }

  /** Sky, weather and the numbers lighting depends on. Cheap enough to run once a second. */
  private applyTime(force = false) {
    const date = this.currentDate();
    const sky = skyForHour(this.currentHour());
    this.darkness = sky.darkness;
    this.moonLit = moonPhase(date).lit;
    this.ambience = resolveAmbience(date, this.cfg.ambienceOverride);

    if (this.skyCtx && this.skyTexture && (force || !this.cfg.reducedMotion || this.skyClock === 0)) {
      paintSky(this.skyCtx, WINDOW_PANE.width, WINDOW_PANE.height, sky, this.cfg.reducedMotion ? 0 : Math.floor(this.clock / 700));
      this.skyTexture.refresh();
    }
    if (this.wideSky) {
      const drift = this.cfg.reducedMotion ? 0 : Math.floor(this.clock / 700);
      paintSky(this.wideSky.ctx, BD_WINDOW_PANE.width, BD_WINDOW_PANE.height, sky, drift);
      if (sky.stars > 0.05) {
        // the shared star field only covers the narrow window; scatter more across the wide one
        this.wideSky.ctx.globalAlpha = Math.min(1, sky.stars);
        for (let i = 0; i < 26; i++) {
          const h = Math.imul(i + 7, 2654435761) >>> 0;
          const sx = 38 + (h % (BD_WINDOW_PANE.width - 38));
          const sy = (h >>> 8) % Math.floor(BD_WINDOW_PANE.height * 0.6);
          this.wideSky.ctx.fillStyle = "#fff3dc";
          this.wideSky.ctx.fillRect(sx, sy, 1, 1);
        }
        this.wideSky.ctx.globalAlpha = 1;
      }
      this.wideSky.tex.refresh();
    }
    for (const image of this.skyImages) image.setVisible(true);
    this.paintWeatherLayer(true);
    this.applyLighting();
  }

  private paintWeatherLayer(force: boolean) {
    if (!this.weatherCtx || !this.weatherTexture) return;
    const tick = this.cfg.reducedMotion ? 0 : Math.floor(this.clock / 150);
    if (!force && tick === this.weatherTick) return;
    this.weatherTick = tick;
    paintWeather(this.weatherCtx, WINDOW_PANE.width, WINDOW_PANE.height, this.ambience, tick, this.darkness > 0.3);
    this.weatherTexture.refresh();
    if (this.wideWeather) {
      paintWeather(this.wideWeather.ctx, BD_WINDOW_PANE.width, BD_WINDOW_PANE.height, this.ambience, tick, this.darkness > 0.3);
      this.wideWeather.tex.refresh();
    }
  }

  /** Tint, lamp glow and moonlight: depends on the time, the weather and whether the lamp is on. */
  private applyLighting() {
    const arcade = this.cfg.area === "arcade";
    const base = roomTint({ darkness: this.darkness, lamp: this.lampLevel, season: this.ambience.season, weather: this.ambience.weather });
    // Arcade: a deep violet-blue gloom whatever the hour, so the neon and screens are the light.
    const dim: [number, number, number] = [92, 84, 138];
    // The Birthday Room is always a little warmer and brighter than the night outside: party lights are on.
    const party = this.cfg.area === "birthday";
    const warm: [number, number, number] = [255, 236, 214];
    const baseTint = party ? (base.map((v, i) => Math.round(v * 0.6 + warm[i] * 0.4)) as [number, number, number]) : base;
    const tint = rgbToInt(arcade ? (base.map((v, i) => Math.round((Math.min(v, 255) * dim[i]) / 255)) as [number, number, number]) : baseTint);
    this.currentTint = tint;
    for (const image of this.tintables) image.setTint(tint);
    for (const view of this.views.values()) view.setTint(tint);

    const glowBase = arcade ? 1 : Math.min(1, this.darkness * 1.8);
    for (const g of this.glows) g.image.setAlpha(glowBase * g.strength);
    // Even in daylight a lit lamp shows: a soft halo and a bright shade (the room just looks warmest at night).
    for (const g of this.lampGlows) g.image.setAlpha((0.3 + 0.7 * glowBase) * g.strength * this.lampLevel);
    this.lampShade?.setAlpha(this.lampLevel * (0.5 + 0.3 * glowBase));

    this.moonbeam?.setAlpha(
      arcade ? 0 : moonbeamStrength({ darkness: this.darkness, lamp: this.lampLevel, weather: this.ambience.weather, moonLit: this.moonLit }),
    );
  }

  // ----------------------------------------------------------- living objects

  private updateLife(delta: number, now: number) {
    const life = this.cfg.life();
    this.catAccessory = isCatAccessory(life.catAccessory) ? life.catAccessory : "none";

    // The lamp fades rather than snapping (instantly, with reduced motion).
    const target = life.lampOn ? 1 : 0;
    if (this.lampLevel !== target) {
      this.lampLevel = this.cfg.reducedMotion ? target : this.lampLevel + (target - this.lampLevel) * Math.min(1, delta / 160);
      if (Math.abs(this.lampLevel - target) < 0.01) this.lampLevel = target;
      this.applyLighting();
    }

    // The sofa and the fern grow with the room's level.
    const level = levelForXp(life.xp);
    if (this.sofa && sofaTier(level) !== this.shownSofaTier) {
      this.shownSofaTier = sofaTier(level);
      this.sofa.setTexture(`item:sofa:${this.shownSofaTier}`);
    }
    const fern = this.fern;
    if (!fern) return;
    if (fernStage(level) !== this.shownFernStage) {
      this.shownFernStage = fernStage(level);
      fern.image.setTexture(`item:plant_fern:${this.shownFernStage}`);
      const input = fern.image.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(fern.image.width, fern.image.height);
      if (!this.cfg.reducedMotion) {
        for (let i = 0; i < 12; i++) {
          const sp = this.add
            .image(fern.item.x + Math.round(Math.random() * fern.image.width - fern.image.width / 2), fern.item.y - Math.round(Math.random() * fern.image.height), "sparkle")
            .setDepth(9400)
            .setAlpha(0);
          this.tweens.add({ targets: sp, alpha: 1, delay: i * 70, duration: 300, yoyo: true, onComplete: () => sp.destroy() });
        }
      }
    }
    const stage = life.fernWaterings >= 10 ? 2 : life.fernWaterings >= 3 ? 1 : 0;
    if (fern.bloom) {
      fern.bloom.setVisible(stage > 0);
      if (stage > 0) fern.bloom.setTexture(`fern-bloom-${this.shownFernStage}-${stage === 2 ? "b" : "a"}`);
    }

    // Someone just watered it: droplets fall for everyone who has the room open.
    if (life.fernWateredAt !== this.lastWatered) {
      this.lastWatered = life.fernWateredAt;
      if (life.fernWateredAt) this.rainOnFern(fern.item);
    }

    // For a little while after watering, the leaves glitter.
    if (!this.cfg.reducedMotion && life.fernWateredAt) {
      const sinceMs = now - Date.parse(life.fernWateredAt);
      this.sparkleClock += delta;
      if (sinceMs >= 0 && sinceMs < 20 * 60_000 && this.sparkleClock > 1100) {
        this.sparkleClock = 0;
        const sx = fern.item.x + Math.round(Math.random() * 12 - 6);
        const sy = fern.item.y - 10 - Math.round(Math.random() * 12);
        const sp = this.add.image(sx, sy, "sparkle").setDepth(9400).setAlpha(0);
        this.tweens.add({ targets: sp, alpha: 1, duration: 260, yoyo: true, onComplete: () => sp.destroy() });
      }
    }
  }

  /** The jukebox glows pink and lets little notes drift up while music plays; hearts when you listen together. */
  private updateMusic(delta: number) {
    const box = this.jukebox;
    if (!box) return;
    const music = this.cfg.music?.() ?? { playing: false, together: false };
    const target = music.playing ? 1 : 0;
    this.musicLevel += (target - this.musicLevel) * Math.min(1, delta / 300);
    if (Math.abs(this.musicLevel - target) < 0.01) this.musicLevel = target;
    const pulse = this.cfg.reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(this.clock / 260);
    box.glow.setAlpha(this.musicLevel * 0.55 * pulse * (0.4 + 0.6 * Math.max(0.35, this.darkness)));
    if (!music.playing || this.cfg.reducedMotion) return;
    this.noteClock += delta;
    if (this.noteClock > (music.together ? 650 : 1100)) {
      this.noteClock = 0;
      const key = music.together && Math.random() < 0.4 ? "heart" : "note";
      const fx = this.add.image(box.item.x + Math.round(Math.random() * 10 - 5), box.item.y - box.item.height + 2, key).setDepth(9500);
      this.tweens.add({
        targets: fx,
        x: fx.x + Math.round(Math.random() * 14 - 7),
        y: fx.y - 22,
        alpha: 0,
        duration: 1800,
        ease: "Sine.easeOut",
        onComplete: () => fx.destroy(),
      });
    }
  }

  private rainOnFern(item: PlacedItem) {
    const count = this.cfg.reducedMotion ? 0 : 9;
    for (let i = 0; i < count; i++) {
      const x = item.x - 6 + Math.round(Math.random() * 12);
      const startY = item.y - item.height - 10 - Math.round(Math.random() * 8);
      const drop = this.add.image(x, startY, "drop").setDepth(9400).setAlpha(0.95);
      this.tweens.add({
        targets: drop,
        y: item.y - 14,
        alpha: 0,
        delay: i * 90,
        duration: 650,
        ease: "Quad.easeIn",
        onComplete: () => drop.destroy(),
      });
    }
  }

  // ------------------------------------------------------------------ party

  private confetti(x: number, y: number, count = 26, spread = 34) {
    if (this.cfg.reducedMotion) return;
    const colors = [0xf0a3b5, 0xf8dc7c, 0x7fd1c7, 0xc2aae0, 0xf08a6c, 0xffffff];
    for (let i = 0; i < count; i++) {
      const piece = this.add.rectangle(x, y, Math.random() < 0.5 ? 2 : 1, Math.random() < 0.5 ? 1 : 2, colors[i % colors.length]).setDepth(9450);
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const dist = 10 + Math.random() * spread;
      this.tweens.add({
        targets: piece,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist * 0.8 + 18 + Math.random() * 14,
        angle: Math.round(Math.random() * 360),
        alpha: 0,
        duration: 900 + Math.random() * 700,
        ease: "Quad.easeOut",
        onComplete: () => piece.destroy(),
      });
    }
  }

  /** A small firework inside the window pane. */
  private firework(cx: number, cy: number, color: number) {
    const pane = this.partyPane;
    if (!pane || this.cfg.reducedMotion) return;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const dot = this.add.rectangle(pane.x + cx, pane.y + cy, 1, 1, i % 3 === 0 ? 0xffffff : color).setDepth(pane.depth);
      if (this.paneMask) dot.setMask(this.paneMask);
      this.tweens.add({
        targets: dot,
        x: pane.x + cx + Math.cos(a) * 11,
        y: pane.y + cy + Math.sin(a) * 9 + 3,
        alpha: 0,
        duration: 900,
        ease: "Cubic.easeOut",
        onComplete: () => dot.destroy(),
      });
    }
    const flash = this.add.rectangle(pane.x + cx, pane.y + cy, 3, 3, 0xffffff).setDepth(pane.depth);
    if (this.paneMask) flash.setMask(this.paneMask);
    this.tweens.add({ targets: flash, alpha: 0, scale: 0.3, duration: 260, onComplete: () => flash.destroy() });
  }

  private celebrate() {
    this.firework(24, 12, 0xf0a3b5);
    this.time.delayedCall(260, () => this.firework(70, 10, 0xf8dc7c));
    this.time.delayedCall(520, () => this.firework(48, 15, 0x7fd1c7));
  }

  private updateParty(delta: number) {
    const party = this.cfg.party?.();
    if (!party) return;

    // candles: little flickering flames and a warm glow while they are lit
    const cake = this.cakeItem;
    if (cake && this.flames && this.cakeGlow) {
      this.flames.clear();
      if (party.candles) {
        const flick = this.cfg.reducedMotion ? 0 : Math.floor(this.clock / 130) % 3;
        const topY = cake.y - cake.height;
        [-3, 1, 5].forEach((dx, i) => {
          const f = (flick + i) % 3;
          this.flames!.fillStyle(0xff9a3c).fillRect(cake.x + dx, topY + 1 + (f === 0 ? 0 : 1), 2, 2);
          this.flames!.fillStyle(0xfff0a8).fillRect(cake.x + dx, topY + (f === 2 ? 1 : 0), 1, 2);
        });
      }
      const pulse = this.cfg.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(this.clock / 210);
      const glowTarget = party.candles ? 0.75 * pulse * (0.45 + 0.55 * Math.max(0.35, this.darkness)) : 0;
      this.cakeGlow.setAlpha(this.cakeGlow.alpha + (glowTarget - this.cakeGlow.alpha) * Math.min(1, delta / 200));
    }

    // a flag was tapped (by either of you): it swings and throws confetti. Skip whatever happened before we arrived.
    const flagAt = party.flag?.at ?? null;
    if (this.seenFlagAt === undefined) this.seenFlagAt = flagAt;
    else if (flagAt !== this.seenFlagAt) {
      this.seenFlagAt = flagAt;
      const key = ["bd_flag_h", "bd_flag_a", "bd_flag_p", "bd_flag_p2", "bd_flag_y"][party.flag?.idx ?? 0];
      const img = this.flagImages.get(key);
      if (img) {
        if (!this.cfg.reducedMotion) {
          this.tweens.add({ targets: img, angle: { from: -14, to: 0 }, duration: 900, ease: "Elastic.easeOut" });
        }
        this.confetti(img.x, img.y + img.height * 0.7);
      }
    }

    // candles blown out: confetti over the cake and fireworks in the window
    const blown = party.blownAt;
    if (this.seenBlownAt === undefined) this.seenBlownAt = blown;
    else if (blown !== this.seenBlownAt) {
      this.seenBlownAt = blown;
      if (cake) this.confetti(cake.x, cake.y - cake.height + 6, 40, 46);
      this.celebrate();
    }

    // after dark, now and then, a firework over the rooftops
    if (this.darkness > 0.4 && !this.cfg.reducedMotion) {
      this.fireworkClock -= delta;
      if (this.fireworkClock <= 0) {
        this.fireworkClock = 6000 + Math.random() * 7000;
        this.firework(14 + Math.random() * 68, 8 + Math.random() * 8, [0xf0a3b5, 0xf8dc7c, 0x7fd1c7, 0xc2aae0][Math.floor(Math.random() * 4)]);
      }
    }

    // music notes drift up from the jukebox while it plays
    const box = this.jukeboxParty;
    if (box && party.playing && !this.cfg.reducedMotion) {
      this.partyNoteClock += delta;
      if (this.partyNoteClock > 800) {
        this.partyNoteClock = 0;
        const fx = this.add.image(box.x + Math.round(Math.random() * 10 - 5), box.y - box.height, Math.random() < 0.3 ? "heart" : "note").setDepth(9500);
        this.tweens.add({ targets: fx, x: fx.x + Math.round(Math.random() * 14 - 7), y: fx.y - 22, alpha: 0, duration: 1800, ease: "Sine.easeOut", onComplete: () => fx.destroy() });
      }
    }
  }

  // ------------------------------------------------------------------ update

  update(_time: number, delta: number) {
    this.clock += delta;
    this.skyClock += delta;

    const world = this.cfg.world;
    const now = world.now();
    const actors = world.actors();
    const seen = new Set<string>();
    const ctx = {
      reduced: this.cfg.reducedMotion,
      seatY: (seatId: string) => this.furnitureY.get(seatId.split(":")[0]) ?? null,
    };

    for (const actor of actors) {
      const view = this.ensureView(actor);
      if (!view) continue;
      seen.add(actor.id);
      view.update(actor, now, this.clock, delta, ctx);

      if (actor.kind === "cat" && this.hoveringCat) {
        const p = positionAt(actor, now);
        this.cfg.hooks.onHover({ label: actor.name || "Lucky", hint: "Click to pet", x: p.x, y: p.y - CAT_SIZE.height - 2 });
      }
    }
    for (const [id, view] of this.views) {
      if (!seen.has(id)) {
        view.destroy();
        this.views.delete(id);
      }
    }

    this.updateLife(delta, now);
    this.updateMusic(delta);
    this.updateParty(delta);
    if (!this.cfg.reducedMotion) this.paintWeatherLayer(false);

    if (this.skyClock > 1000) {
      this.skyClock = 0;
      this.applyTime();
    }
  }
}

export { FLOOR_LINE, clamp };
