import Phaser from "phaser";
import { ROOM_HEIGHT, ROOM_WIDTH } from "../types";
import { ROOM_SCENE_KEY, RoomScene, type RoomSceneInit } from "./room-scene";

/** Picks an integer zoom so the canvas is close to 1:1 with device pixels (crisp pixel art). */
export function pickZoom(containerCssWidth: number, devicePixelRatio: number): number {
  const target = (containerCssWidth * devicePixelRatio) / ROOM_WIDTH;
  return Math.min(6, Math.max(2, Math.round(target)));
}

export function createRoomGame(parent: HTMLElement, init: Omit<RoomSceneInit, "zoom">, zoom: number): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: ROOM_WIDTH * zoom,
    height: ROOM_HEIGHT * zoom,
    backgroundColor: "#f8dde0",
    pixelArt: true,
    banner: false,
    disableContextMenu: true,
    audio: { noAudio: true }, // the room is silent; sounds arrive with the interaction engine
    render: { antialias: false, roundPixels: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { touch: { capture: false } },
  });
  game.scene.add(ROOM_SCENE_KEY, RoomScene, true, { ...init, zoom } satisfies RoomSceneInit);
  return game;
}
