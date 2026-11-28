import { EMOTE_COLORS } from "@/features/room/emotes";
import type { EventKind } from "./dates";

export const KIND_PALETTE: Record<string, string> = {
  ...EMOTE_COLORS,
  g: "#86b37a",
  c: "#fff3dc",
  n: "#a9703f",
  d: "#c9587a",
};

export interface KindInfo {
  key: EventKind;
  label: string;
  /** Soft tint for backgrounds and dots. */
  tint: string;
  dot: string;
  glyph: readonly string[];
}

export const KINDS: Record<EventKind, KindInfo> = {
  birthday: {
    key: "birthday", label: "Birthday", tint: "#fde4ea", dot: "#e9755a",
    glyph: ["..y.y.y..", "..c.c.c..", ".ppppppp.", ".wwwwwww.", ".ppppppp.", ".ddddddd.", ".ddddddd.", "nnnnnnnnn", "........."],
  },
  anniversary: {
    key: "anniversary", label: "Anniversary", tint: "#fbd9e4", dot: "#d8584a",
    glyph: [".........", ".rr...rr.", "rprrrrrrr", "rrrrrrrrr", "rrrrrrrrr", ".rrrrrrr.", "..rrrrr..", "...rrr...", "....r...."],
  },
  date: {
    key: "date", label: "Date", tint: "#fff0c9", dot: "#e0a24a",
    glyph: ["...ppp...", "..ppppp..", ".pppyppp.", ".ppyyypp.", ".pppyppp.", "..ppppp..", "...ppp...", "....g....", "...gg...."],
  },
  event: {
    key: "event", label: "Event", tint: "#e3edf9", dot: "#5f9bd1",
    glyph: ["....y....", "....y....", "...yyy...", "yyyyyyyyy", ".yyyyyyy.", "..yyyyy..", "..yy.yy..", ".yy...yy.", ".y.....y."],
  },
  reminder: {
    key: "reminder", label: "Reminder", tint: "#e6f1e0", dot: "#86b37a",
    glyph: ["....y....", "...yyy...", "..yyyyy..", "..yyyyy..", "..yyyyy..", ".yyyyyyy.", "yyyyyyyyy", ".........", "....k...."],
  },
};
