import { ROSTER } from "./roster.ts";

/** One of the 24 people in Guess the Person. The traits here are mirrored in the database (gp_chars, migration 0017). */
export interface Character {
  id: number;
  name: string;
  skin: number;
  shirt: string;
  bg: string;
  traits: string[];
}

export const CHARACTERS: readonly Character[] = ROSTER;

export interface Question {
  key: string;
  text: string;
  group: "Hair colour" | "Hair" | "Eyes" | "Face and extras";
}

export const QUESTIONS: readonly Question[] = [
  { key: "hair_black", text: "Is their hair black?", group: "Hair colour" },
  { key: "hair_brown", text: "Is their hair brown?", group: "Hair colour" },
  { key: "hair_blond", text: "Is their hair blond?", group: "Hair colour" },
  { key: "hair_red", text: "Is their hair red?", group: "Hair colour" },
  { key: "hair_grey", text: "Is their hair grey?", group: "Hair colour" },
  { key: "bald", text: "Are they bald?", group: "Hair" },
  { key: "short", text: "Is their hair short?", group: "Hair" },
  { key: "long", text: "Is their hair long?", group: "Hair" },
  { key: "curly", text: "Is their hair curly?", group: "Hair" },
  { key: "eyes_brown", text: "Do they have brown eyes?", group: "Eyes" },
  { key: "eyes_blue", text: "Do they have blue eyes?", group: "Eyes" },
  { key: "eyes_green", text: "Do they have green eyes?", group: "Eyes" },
  { key: "glasses", text: "Do they wear glasses?", group: "Face and extras" },
  { key: "hat", text: "Do they wear a hat?", group: "Face and extras" },
  { key: "beard", text: "Do they have a beard?", group: "Face and extras" },
  { key: "mustache", text: "Do they have a moustache?", group: "Face and extras" },
  { key: "earrings", text: "Do they wear earrings?", group: "Face and extras" },
  { key: "freckles", text: "Do they have freckles?", group: "Face and extras" },
  { key: "smile", text: "Are they smiling?", group: "Face and extras" },
  { key: "scarf", text: "Do they wear a scarf?", group: "Face and extras" },
  { key: "bow", text: "Do they have a bow in their hair?", group: "Face and extras" },
];

export const questionText = (key: string) => QUESTIONS.find((q) => q.key === key)?.text ?? key;
export const GROUPS: Question["group"][] = ["Hair colour", "Hair", "Eyes", "Face and extras"];
