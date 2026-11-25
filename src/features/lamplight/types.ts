import type { DeckKey, StampKey } from "./cards";

export interface LampAnswer {
  sealed: boolean;
  body?: string;
  choice?: number | null;
}

export interface LampRound {
  id: string;
  n: number;
  deck: DeckKey;
  idx: number;
  status: "open" | "revealed" | "skipped";
  kept: boolean;
  mine: LampAnswer;
  theirs: LampAnswer;
  stamps: Record<string, StampKey>;
}

export interface LampState {
  night: { id: string; status: "active" | "closed"; cards: number; xp: Record<string, { got: number; night: number; cap: number }>; startedBy: string };
  round: LampRound | null;
}

export interface JarCard {
  id: string;
  deck: DeckKey;
  idx: number;
  at: string;
  answers: Record<string, { body: string; choice: number | null }>;
  stamps: Record<string, StampKey>;
}

export interface LampOverview {
  active: { id: string; startedBy: string; cards: number } | null;
  last: { closedAt: string; cards: number; xp: Record<string, { got: number }> } | null;
  kept: number;
}

const LAMP_ERRORS: Record<string, string> = {
  already_sealed: "You already sealed this one.",
  round_open: "There's a card on the table already.",
  write_something: "Write a little something first.",
  pick_one: "Pick one first.",
  too_long: "That's a bit long. Keep it under 400 letters.",
  night_over: "This night is over.",
  round_closed: "This card is already closed.",
};

export function lampErrorText(message: string): string {
  for (const [code, text] of Object.entries(LAMP_ERRORS)) if (message.includes(code)) return text;
  return "Couldn't do that. Try again.";
}
