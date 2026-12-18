import type { Art } from "./palette.ts";

export type CreationKind = "pixel" | "sticker" | "postcard" | "page";

export const STAMPS = ["heart", "star", "sun", "moon", "paw", "flower"] as const;
export type PostcardStamp = (typeof STAMPS)[number];
export const STAMP_GLYPH: Record<PostcardStamp, string> = { heart: "♥", star: "★", sun: "☀", moon: "☾", paw: "🐾", flower: "✿" };

export interface PageItem {
  id: string;
  art: Art;
  x: number; // percent of the page, centre
  y: number;
  s: number; // 1-4 (cells are drawn s x bigger)
}
export interface PageNote {
  t: string;
  x: number;
  y: number;
}
export interface PageData {
  bg: string;
  items: PageItem[];
  notes: PageNote[];
}
export interface PostcardData {
  art: Art;
  art_id?: string;
  message: string;
  stamp: PostcardStamp;
}

export interface Creation {
  id: string;
  kind: CreationKind;
  title: string;
  createdBy: string | null;
  /** null = ours (a drawing made together) */
  owner: string | null;
  turn: string | null;
  status: "draft" | "finished";
  updatedAt: string;
  data: Art | PostcardData | PageData;
}

export interface Gift {
  id: string;
  creationId: string;
  from: string;
  to: string;
  note: string;
  sentAt: string;
  openedAt: string | null;
}

export const KIND_LABEL: Record<CreationKind, string> = { pixel: "Drawing", sticker: "Sticker", postcard: "Postcard", page: "Scrapbook page" };

export const isArt = (d: Creation["data"]): d is Art => "px" in d;
export const isPostcard = (d: Creation["data"]): d is PostcardData => "message" in d;
export const isPage = (d: Creation["data"]): d is PageData => "items" in d;

/** Can I still add to this one? (my own draft, or a shared drawing on my turn) */
export function canEdit(c: Creation, meId: string): boolean {
  if (c.status === "finished") return false;
  return c.owner === null ? c.turn === meId : c.owner === meId;
}

export function friendlyStudioError(message: string): string {
  return /not_your_turn/.test(message) ? "It's not your turn yet."
    : /already_finished/.test(message) ? "That one is finished."
    : /bad_art/.test(message) ? "That picture didn't look right. Try again?"
    : /bad_title/.test(message) ? "Give it a name first."
    : /bad_message/.test(message) ? "Write a message first."
    : /no_such_picture/.test(message) ? "That picture isn't available."
    : /already_gifted/.test(message) ? "Already sent as a gift."
    : /not_finished/.test(message) ? "Finish it first."
    : /too_many/.test(message) ? "The shelf is full. Tidy something away first."
    : "Couldn't do that just now. Try again?";
}
