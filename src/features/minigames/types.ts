export interface MimState {
  game: { id: string; status: "active" | "matched" | "ended"; round: number; word: string | null; xp: Record<string, { got: number; night: number; cap: number }>; startedBy: string };
  current: { round: number; mine: string | null; theirsSealed: boolean } | null;
  history: { round: number; words: Record<string, string> }[];
}

export interface RorRound {
  id: string;
  n: number;
  teller: string;
  story: string;
  guess: "real" | "rumor" | null;
  kept: boolean;
  /** null while the guesser is still deciding (hidden from them). */
  isTrue: boolean | null;
}

export interface RorState {
  game: { id: string; status: "active" | "ended"; xp: Record<string, { got: number; night: number; cap: number }>; startedBy: string };
  rounds: RorRound[];
}

export interface MiniOverview {
  mim: { active: { id: string; startedBy: string; round: number } | null; last: { at: string; status: "matched" | "ended"; word: string | null; rounds: number; xp: Record<string, { got: number }> } | null };
  ror: { active: { id: string; startedBy: string } | null; last: { at: string; rounds: number; xp: Record<string, { got: number }> } | null };
}

const ERRORS: Record<string, string> = {
  already_sealed: "You already sealed this one.",
  write_something: "Write something first.",
  too_long: "That's too long.",
  game_over: "That game is over.",
  round_open: "Wait for the guess first.",
  not_your_turn: "It's not your turn.",
  round_closed: "Already decided.",
  pick_one: "Pick one first.",
};

export function miniErrorText(message: string): string {
  for (const [code, text] of Object.entries(ERRORS)) if (message.includes(code)) return text;
  return "Couldn't do that. Try again.";
}
