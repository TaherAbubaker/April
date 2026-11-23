import type { RoomInteraction } from "./types";

/**
 * What happens when someone uses a room object.
 *  - sit:    the shared world seats you (real, synchronised).
 *  - panel:  opens a small panel in the room (real, built).
 *  - route:  opens a page that is actually built.
 *  - soon:   the feature isn't built yet. The object says so plainly and goes nowhere.
 * Promote an object by changing its entry here once its feature exists; the scene never changes.
 */
export type InteractionAction =
  | { kind: "sit" }
  | { kind: "panel"; panel: "window" | "jukebox" | "lucky" }
  | { kind: "lamp" }
  | { kind: "water" }
  | { kind: "route"; href: string }
  | { kind: "soon"; arrives: string };

export interface InteractionDef {
  /** Short name shown when hovering the object. */
  label: string;
  /** One-line hint under the label. */
  hint: string;
  action: InteractionAction;
  ready: boolean;
}

export const INTERACTIONS: Record<RoomInteraction, InteractionDef> = {
  sit: { label: "Sofa", hint: "Sit down together", action: { kind: "sit" }, ready: true },
  window: { label: "Window", hint: "See what it's like outside", action: { kind: "panel", panel: "window" }, ready: true },
  lamp: { label: "Floor lamp", hint: "Switch it on or off", action: { kind: "lamp" }, ready: true },
  jukebox: { label: "Jukebox", hint: "Play our song", action: { kind: "panel", panel: "jukebox" }, ready: true },
  plant: { label: "Fern", hint: "Give it some water", action: { kind: "water" }, ready: true },
  scrapbook: {
    label: "Bookshelf",
    hint: "Your shared scrapbook",
    action: { kind: "soon", arrives: "The scrapbook arrives with Memories." },
    ready: false,
  },
  photos: {
    label: "Photo wall",
    hint: "Saved moments and collages",
    action: { kind: "soon", arrives: "Your photos and collages will hang here once Studio and Memories exist." },
    ready: false,
  },
  trophies: {
    label: "Trophy shelf",
    hint: "Achievements and records",
    action: { kind: "soon", arrives: "Trophies appear as you win games and reach milestones together." },
    ready: false,
  },
  calendar: {
    label: "Calendar",
    hint: "Important dates",
    action: { kind: "soon", arrives: "Important dates and challenges are on the way." },
    ready: false,
  },
  arcade: {
    label: "Arcade machine",
    hint: "Games for two",
    action: { kind: "soon", arrives: "The arcade opens with our first game." },
    ready: false,
  },
  games: {
    label: "Computer",
    hint: "Games and Studio",
    action: { kind: "soon", arrives: "The computer opens with games and Studio." },
    ready: false,
  },
};
