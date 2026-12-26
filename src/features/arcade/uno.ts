/**
 * UNO on the client. The rules are decided by the database (supabase/migrations/0010); this file only
 * describes cards and mirrors "can this be played?" so the table can dim the cards you can't use.
 * Cards are two letters: colour (r y g b) + value (0-9, s skip, v reverse, d draw two), or w / f (wild, wild draw four).
 */

export type UnoColor = "r" | "y" | "g" | "b";
export const UNO_COLORS: readonly UnoColor[] = ["r", "y", "g", "b"];
export const COLOR_NAME: Record<UnoColor, string> = { r: "Red", y: "Yellow", g: "Green", b: "Blue" };

export type CardKind = "number" | "skip" | "reverse" | "draw2" | "wild" | "wild4";

export interface ParsedCard {
  card: string;
  color: UnoColor | null;
  kind: CardKind;
  /** 0-9 for number cards. */
  value: number | null;
}

export function parseCard(card: string): ParsedCard {
  if (card === "w") return { card, color: null, kind: "wild", value: null };
  if (card === "f") return { card, color: null, kind: "wild4", value: null };
  const color = card[0] as UnoColor;
  const v = card[1];
  if (v === "s") return { card, color, kind: "skip", value: null };
  if (v === "v") return { card, color, kind: "reverse", value: null };
  if (v === "d") return { card, color, kind: "draw2", value: null };
  return { card, color, kind: "number", value: Number(v) };
}

export const isWild = (card: string) => card === "w" || card === "f";
const isDrawCard = (card: string) => card === "f" || (card.length === 2 && card[1] === "d");

/** The same test the database applies. */
export function canPlayCard(card: string, top: string, color: string, pending: number): boolean {
  if (pending > 0) return isDrawCard(card);
  if (isWild(card)) return true;
  if (card[0] === color) return true;
  return card.length === 2 && top.length === 2 && card[1] === top[1];
}

const COLOR_ORDER: Record<string, number> = { r: 0, y: 1, g: 2, b: 3 };
const VALUE_ORDER = "0123456789svd";

/** Tidy hand order: colours together, numbers before action cards, wilds at the end. */
export function sortHand(cards: readonly string[]): string[] {
  return [...cards].sort((a, b) => {
    const ca = isWild(a) ? 9 : COLOR_ORDER[a[0]];
    const cb = isWild(b) ? 9 : COLOR_ORDER[b[0]];
    if (ca !== cb) return ca - cb;
    if (isWild(a) && isWild(b)) return a.localeCompare(b);
    return VALUE_ORDER.indexOf(a[1]) - VALUE_ORDER.indexOf(b[1]);
  });
}

export function describeCard(card: string, colorOverride?: string): string {
  const p = parseCard(card);
  const colour = p.color ? COLOR_NAME[p.color] : colorOverride ? COLOR_NAME[colorOverride as UnoColor] : "";
  switch (p.kind) {
    case "number":
      return `${colour} ${p.value}`;
    case "skip":
      return `${colour} skip`;
    case "reverse":
      return `${colour} reverse`;
    case "draw2":
      return `${colour} draw two`;
    case "wild":
      return colour ? `Wild (${colour})` : "Wild";
    case "wild4":
      return colour ? `Wild draw four (${colour})` : "Wild draw four";
  }
}

export interface UnoState {
  top: string;
  color: UnoColor;
  pending: number;
  /** The player to move has drawn this turn: they may play that card or pass. */
  drew: boolean;
  /** Someone is down to one card and hasn't said UNO: the other player can still catch them. */
  catchable: string | null;
  counts: Record<string, number>;
  /** Room XP each player earned from this game (set when it finishes): what they got and their total for the night. */
  xp?: Record<string, { got: number; night: number; cap: number }>;
  last: { kind: string; by?: string; card?: string; color?: string; n?: number; kept?: boolean; uno?: boolean; victim?: string };
}

export interface MatchRow {
  id: string;
  game: "uno";
  player_a: string;
  player_b: string;
  status: "active" | "finished" | "abandoned";
  turn: string | null;
  winner: string | null;
  seq: number;
  state: UnoState;
  created_at: string;
  finished_at: string | null;
}

export const MATCH_COLUMNS = "id, room_id, game, player_a, player_b, status, turn, winner, seq, state, created_at, finished_at";

export interface Scoreboard {
  wins: Record<string, number>;
  recent: Array<{ id: string; game: string; winner: string; finishedAt: string }>;
  active: string | null;
  streak: { who: string; n: number } | null;
}

export const EMPTY_SCOREBOARD: Scoreboard = { wins: {}, recent: [], active: null, streak: null };

export const GAME_ERROR_TEXT: Record<string, string> = {
  not_your_turn: "It isn't your turn.",
  cannot_play: "That card doesn't fit.",
  only_drawn_card: "You can only play the card you just drew.",
  already_drew: "You already drew. Play that card or pass.",
  pick_a_colour: "Pick a colour first.",
  game_over: "That game has ended.",
  nothing_to_catch: "Too late — they're safe.",
  request_closed: "That invite has already been dealt with.",
};

export function gameErrorText(message: string): string {
  for (const [code, text] of Object.entries(GAME_ERROR_TEXT)) if (message.includes(code)) return text;
  return "Couldn't do that. Try again.";
}
