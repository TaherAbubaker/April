/**
 * Lamplight's cards. The database only knows how many cards each deck has and which ones you have
 * already had, so this file is the single source of the wording. New cards go at the END of a deck
 * (the index is the card's identity), and the deck size in `lamp_decks` is bumped by a migration.
 */

export type DeckKey = "small" | "midnight" | "either";

export interface Deck {
  key: DeckKey;
  name: string;
  blurb: string;
  /** Card back colours: [body, trim]. */
  back: [string, string];
}

export const DECKS: readonly Deck[] = [
  { key: "small", name: "Small Stuff", blurb: "Cute, light, a little odd.", back: ["#e9a8b8", "#fff1e0"] },
  { key: "midnight", name: "After Midnight", blurb: "Slower. The kind you only ask when it's late.", back: ["#3b2f63", "#f0a3b5"] },
  { key: "either", name: "Either/Or", blurb: "Pick a side, then defend it.", back: ["#e0b64f", "#3b2f63"] },
] as const;

export const DECK_BY_KEY: Record<DeckKey, Deck> = Object.fromEntries(DECKS.map((d) => [d.key, d])) as Record<DeckKey, Deck>;

export const SMALL: readonly string[] = [
  "What's a smell that puts you straight back somewhere?",
  "What's the smallest thing I do that you secretly love?",
  "Which of my habits did you pretend to like at first and now do yourself?",
  "Lucky is writing a one-star review of this household. What's the first complaint?",
  "What song do you end up humming without noticing?",
  "What's your most irrational kitchen rule?",
  "If we had a secret handshake, what would it look like?",
  "What's a word you say in a way nobody else does?",
  "Which food would you eat every day for a month and not get bored?",
  "What's the best thing about the first ten minutes of your morning?",
  "What did you think of me the very first time you saw my name?",
  "What's a tiny thing that always makes your day better?",
  "Which fictional place would you move into tomorrow?",
  "What's something you're weirdly proud of?",
  "What's the most useless talent you have?",
  "If I could only text you one emoji for a week, which one should it be?",
  "What's your go-to comfort movie, and why that one?",
  "What would our band be called?",
  "What's the weirdest thing you've ever found in a pocket?",
  "Which of your own quirks do you think I find the funniest?",
  "What's a sound you find strangely calming?",
  "What would the theme song of your morning be?",
  "What's the most embarrassing song you know every word to?",
  "What's one tiny rule you'd add to the world?",
  "Describe me in three words that are not 'cute', 'smart' or 'funny'.",
  "What's the best thing you've eaten this month?",
  "What's your best bad idea?",
  "If today had a colour, what would it be?",
  "What's a small thing I did that you still remember?",
  "What would you name a plant that you're sure is going to die?",
];

export const MIDNIGHT: readonly string[] = [
  "When did you first think \"oh no, I actually like them\"?",
  "What's something you've been carrying around that you haven't said out loud yet?",
  "What's a moment from this year you'd like to keep forever?",
  "What's one thing you wish I understood about you without you having to explain it?",
  "When do you feel most like yourself?",
  "What's a fear you've gotten a little less afraid of?",
  "What did you want to be when you were small, and what part of that is still true?",
  "What's one thing I do that makes you feel safe?",
  "What's something you're looking forward to that nobody knows about?",
  "Which version of us do you think about most when you're falling asleep?",
  "What's a thing you're still learning to forgive yourself for?",
  "What do you need more of lately?",
  "What's a memory of mine you'd like to have been there for?",
  "What's one thing you want us to still be doing in ten years?",
  "What's something that used to scare you about being close to someone?",
  "When was the last time you cried, and was it a good kind or a hard kind?",
  "What's a tiny moment between us that felt bigger than it looked?",
  "What do you wish people asked you more often?",
  "What part of your day do you wish I could see?",
  "What's something you changed your mind about this year?",
  "When do you miss me the most?",
  "What's a quiet thing you're proud of that you never mention?",
  "What are you hoping the next year will feel like?",
  "What's the kindest thing anyone has ever done for you?",
  "Is there something you'd like to ask me but haven't found the moment?",
  "What's one thing you'd tell yourself on the day we met?",
  "What's a small promise you'd like us to make?",
  "What makes a place feel like home to you?",
  "What do you think we're best at, together?",
  "What do you want to be remembered for, even by only one person?",
];

export interface EitherCard {
  q: string;
  a: string;
  b: string;
}

export const EITHER: readonly EitherCard[] = [
  { q: "Where would we rather wake up tomorrow?", a: "A cabin in the snow", b: "A beach with no signal" },
  { q: "Which would you give up forever?", a: "Music", b: "Movies" },
  { q: "Which is the better evening?", a: "Out and loud", b: "In and silly" },
  { q: "Which superpower is actually more useful?", a: "Perfect memory", b: "Perfect sense of direction" },
  { q: "How should a gift be?", a: "A surprise", b: "Exactly what you asked for" },
  { q: "Which breakfast wins?", a: "Sweet", b: "Salty" },
  { q: "Which would you rather always have?", a: "Warm hands", b: "Fresh socks" },
  { q: "What's the better road trip?", a: "One long drive, no plan", b: "Many small stops, full plan" },
  { q: "Which would you rather be?", a: "Famous for something odd", b: "Unknown but very happy" },
  { q: "Pick a pet for our future:", a: "A very lazy dog", b: "Another cat with opinions" },
  { q: "Which is the better rainy day?", a: "Blankets and a movie", b: "Boots and a long walk" },
  { q: "Which time would you visit?", a: "100 years back", b: "100 years ahead" },
  { q: "Which would you rather lose?", a: "Your phone for a week", b: "Your favourite shoes forever" },
  { q: "How do you like to be woken up?", a: "Slowly, with a cuddle", b: "Gently, with food" },
  { q: "Which hill would you rather die on?", a: "Pineapple belongs on pizza", b: "Pineapple absolutely does not" },
  { q: "Which would you rather read?", a: "Every message I ever sent you", b: "Every message I almost sent you" },
  { q: "What's a better birthday?", a: "A huge party", b: "Just us and cake" },
  { q: "If you could only eat one forever:", a: "Pasta", b: "Rice" },
  { q: "Which morning person are you?", a: "Up at six, ready for everything", b: "Up at ten, ready for nothing" },
  { q: "Which trip first?", a: "Somewhere we have never been", b: "Somewhere we have always wanted to go back to" },
  { q: "Which sound is worse?", a: "Chewing", b: "A fork scraping a plate" },
  { q: "Which would you rather have in our home?", a: "A huge library", b: "A huge kitchen" },
  { q: "Which would you want more?", a: "To read each other's thoughts for a day", b: "To swap lives for a day" },
  { q: "Which would you rather do tonight?", a: "Build a blanket fort", b: "Cook something ambitious" },
  { q: "A secret is better when it's:", a: "Kept forever", b: "Told on the right day" },
  { q: "Which season wins?", a: "Autumn", b: "Spring" },
  { q: "Which is more romantic?", a: "A handwritten letter", b: "A playlist made just for me" },
  { q: "Which would you rather survive on a desert island with?", a: "One perfect book", b: "One perfect song" },
  { q: "Which would you want to be better at?", a: "Cooking", b: "Dancing" },
  { q: "Which is the better ending to a day?", a: "Falling asleep mid-movie", b: "Staying up too late talking" },
];

export const DECK_SIZES: Record<DeckKey, number> = { small: SMALL.length, midnight: MIDNIGHT.length, either: EITHER.length };

export interface Prompt {
  q: string;
  options?: [string, string];
}

export function cardPrompt(deck: DeckKey, idx: number): Prompt {
  if (deck === "either") {
    const c = EITHER[idx] ?? EITHER[0];
    return { q: c.q, options: [c.a, c.b] };
  }
  const list = deck === "small" ? SMALL : MIDNIGHT;
  return { q: list[idx] ?? list[0] };
}

export const STAMPS = [
  { key: "same", label: "Same!", glyph: "=" },
  { key: "more", label: "Tell me more", glyph: "?" },
  { key: "laugh", label: "oh", glyph: ":D" },
  { key: "heart", label: "Aww", glyph: "<3" },
] as const;

export type StampKey = (typeof STAMPS)[number]["key"];

export const GOODNIGHTS: readonly string[] = [
  "Goodnight, you two. The lamp will keep.",
  "That was a good one. Sleep well.",
  "The cards will be here next time.",
  "Lamp off. Stay close.",
];
