/**
 * Lamplight's cards. The database only knows how many cards each deck has and which ones you have
 * already had, so this file is the single source of the wording. New cards go at the END of a deck
 * (the index is the card's identity), and the deck size in `lamp_decks` is bumped by a migration.
 */

export type DeckKey = "small" | "midnight" | "either" | "someday" | "remember" | "sparks" | "know" | "likely";

/** `write` decks are answered in words; `pick` decks are answered with one of two options. Mirrors lamp_decks.kind. */
export type DeckKind = "write" | "pick";

export interface Deck {
  key: DeckKey;
  name: string;
  blurb: string;
  /** Card back colours: [body, trim]. */
  back: [string, string];
  kind: DeckKind;
}

export const DECKS: readonly Deck[] = [
  { key: "small", name: "Small Stuff", blurb: "Cute, light, a little odd.", back: ["#e9a8b8", "#fff1e0"], kind: "write" },
  { key: "midnight", name: "After Midnight", blurb: "Slower. The kind you only ask when it's late.", back: ["#3b2f63", "#f0a3b5"], kind: "write" },
  { key: "either", name: "Either/Or", blurb: "Pick a side, then defend it.", back: ["#e0b64f", "#3b2f63"], kind: "pick" },
  { key: "someday", name: "Someday", blurb: "Us, a few years down the road.", back: ["#7fb6a3", "#1f3a33"], kind: "write" },
  { key: "remember", name: "Remember When", blurb: "The best bits so far.", back: ["#d98a6c", "#fff3dc"], kind: "write" },
  { key: "sparks", name: "Sparks", blurb: "Flirty. Just for the two of you.", back: ["#c2415a", "#ffe1e6"], kind: "write" },
  { key: "know", name: "Know Me", blurb: "How well do you know them?", back: ["#5f87c9", "#f3f7ff"], kind: "write" },
  { key: "likely", name: "Who's More Likely", blurb: "Point at one of you. Compare.", back: ["#8a6bc4", "#fff3dc"], kind: "pick" },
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
  "What's a food you'd defend even if everyone else hates it?",
  "What's a tiny luxury you'd never give up?",
  "If we swapped phones for a day, what would surprise me most?",
  "What's the silliest thing you've ever been scared of?",
  "Which cartoon character is secretly you?",
  "What's your most unusual 'comfort' habit?",
  "What would you do with a free afternoon and no one to answer to?",
  "What's a place that feels like a little secret to you?",
  "What's the nicest compliment you've ever gotten from a stranger?",
  "What would you rename your favourite colour?",
  "What's a hobby you'd pick up if you were guaranteed to be good?",
  "What's the best smell in the whole world?",
  "What would your autobiography be called?",
  "What's something small we should do every week?",
  "What's a strange thing you find beautiful?",
  "What would you order for the two of us at a restaurant that only serves one thing?",
  "Which season is your mood most like right now?",
  "What's something you'd happily watch on repeat?",
  "What's the best nickname anyone ever gave you?",
  "What's the first thing you'd buy if you won a small lottery?",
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
  "What's something you wish you'd said sooner, to anyone?",
  "What does 'being taken care of' feel like to you?",
  "When have you felt the most proud of us?",
  "What's a dream you stopped telling people about?",
  "What part of yourself are you still getting to know?",
  "What's a hard day you're glad you got through?",
  "What do you hope I never stop doing?",
  "What's something that surprised you about loving someone?",
  "What would make a perfectly ordinary Tuesday feel like a gift?",
  "What's a lesson that took you too long to learn?",
  "When did you last feel truly free?",
  "What do you think people misread about you?",
  "What's a sacrifice someone made for you that you've never forgotten?",
  "What would you want to hold onto if everything else changed?",
  "What's a thing about us that you hope stays exactly as it is?",
  "What do you want more courage for?",
  "Which small moment from our first month still lives in your head?",
  "What do you wish you could tell your younger self about love?",
  "What makes you feel most understood?",
  "If you could freeze one night with me forever, which one would it be?",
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
  { q: "Which is the better lazy Sunday?", a: "Pyjamas till evening", b: "A big walk then a big lunch" },
  { q: "Pick a talent:", a: "Sing beautifully", b: "Cook anything perfectly" },
  { q: "Which is harder?", a: "Never saying 'I love you'", b: "Never saying 'I'm sorry'" },
  { q: "Which should we do first?", a: "Adopt a pet", b: "Take a big trip" },
  { q: "How do you like your coffee date?", a: "A quiet corner, long talk", b: "A walk with takeaway cups" },
  { q: "Pick a home:", a: "Tiny and cosy", b: "Huge and echoey, with a garden" },
  { q: "Which wins?", a: "Hot chocolate", b: "Iced tea" },
  { q: "Which would you rather keep?", a: "Every photo we've taken", b: "Every voice note we've sent" },
  { q: "Better way to be late?", a: "Stuck in a good conversation", b: "Stuck in a great snack queue" },
  { q: "Which holiday tradition?", a: "Same every year", b: "New every year" },
  { q: "Which would you rather have on a perfect night?", a: "Stars and a blanket", b: "Fairy lights and a movie" },
  { q: "Choose one:", a: "Always know the time", b: "Always know the weather" },
  { q: "Which text is better?", a: "A photo of something that made them think of you", b: "A single 'thinking of you'" },
  { q: "Which is the bigger green flag?", a: "Remembers the little things", b: "Makes you laugh when you're upset" },
  { q: "Which would you rather give up?", a: "Sweets", b: "Salty snacks" },
  { q: "Which kind of surprise?", a: "A party", b: "A quiet note under the pillow" },
  { q: "Pick a superpower for us:", a: "Teleporting to each other", b: "Pausing time together" },
  { q: "Which is the better dance?", a: "A slow one in the kitchen", b: "A silly one in the living room" },
  { q: "Which sunrise?", a: "One we stayed up for", b: "One we woke up for" },
  { q: "Which would you rather be great at?", a: "Making people laugh", b: "Making people feel safe" },
];

export const SOMEDAY: readonly string[] = [
  "Where do you picture us having breakfast ten years from now?",
  "What's a trip we have to take before we're old?",
  "What would our first home need to have?",
  "What's a skill we should learn together?",
  "What's one tradition we should invent?",
  "What does a perfect ordinary day in our future look like?",
  "What would you put on our shared 'someday' list that's a little ridiculous?",
  "Where would you want to grow old?",
  "What's a project we could build or make together?",
  "What would our dream kitchen smell like on a Sunday?",
  "What should we do for our hundredth month together?",
  "What's a place we should see in every season?",
  "If money didn't matter for a year, what would we do?",
  "What's a small thing in our future you're already looking forward to?",
  "What kind of pets, plants and mess do we have someday?",
  "What would you like our mornings to feel like?",
  "What's something you want to say to us in twenty years?",
  "What's a festival, a concert or a match we should go to together?",
  "What would you like us to be known for among our friends?",
  "What's a hobby we'll share when we're old and slow?",
  "Which city could we get lost in for a whole week?",
  "What would our front door look like?",
  "What's one thing we shouldn't put off any longer?",
  "What would a perfect anniversary look like, five years from now?",
  "What song should be playing when we walk into our future home?",
  "What's a dumb dream you want us to chase anyway?",
  "What do you want us to be better at by this time next year?",
  "What would we name our little place, if it had a name?",
  "What's the first thing we'd cook in our own kitchen?",
  "What do you think we'll still be laughing about when we're old?",

];

export const REMEMBER: readonly string[] = [
  "What's your favourite memory of us so far?",
  "What do you remember about the first time we talked?",
  "What was I wearing the first time you saw me, as best you remember?",
  "What's a moment you realised we were a we?",
  "What's the funniest thing that's happened to us?",
  "What's a meal we shared that you still think about?",
  "When did I make you laugh the hardest?",
  "What was the first song that felt like ours?",
  "What's a day with me you'd happily live again?",
  "What did you think was going to go wrong at the beginning?",
  "What was the first thing you noticed about me?",
  "Which message from me do you remember best?",
  "What's a place that now reminds you of me?",
  "What's a little ritual we've fallen into without planning it?",
  "What did I do on our first date that you never told me you liked?",
  "What's a time I surprised you?",
  "What was the nicest thing I did for you without being asked?",
  "Which photo of us is your favourite, and why?",
  "What's something we got wrong at first and are better at now?",
  "What's a rainy-day memory of us?",
  "What's a moment you were nervous around me?",
  "When did you first feel at home with me?",
  "What's something we said that became an inside joke?",
  "What's a moment of ours that nobody else would understand?",
  "What's one thing I said that stuck with you?",
  "What did we do the first time we really had a whole day together?",
  "What's a time we were a good team?",
  "What's your favourite thing we've ever eaten together?",
  "What was the first time you missed me?",
  "What's a memory you'd put in a time capsule for us?",

];

export const SPARKS: readonly string[] = [
  "What's a way I look at you that you notice?",
  "What's your favourite thing about the way I touch your hand?",
  "What would a perfect slow dance with me be like?",
  "What outfit of mine can't you look away from?",
  "When do you feel most drawn to me?",
  "What's something I do that makes your heart skip?",
  "What would you whisper to me right now?",
  "What's the most romantic thing you've imagined for us?",
  "What's a compliment you want to hear more of?",
  "Which of my voices do you like best: sleepy, silly or serious?",
  "What's the best kiss you can remember with me?",
  "What's something about me you find unfairly attractive?",
  "What would a surprise date night with you in charge look like?",
  "Where's a place you'd love to steal a kiss with me?",
  "What's your favourite thing to do with me when it's raining?",
  "What's a small gesture that makes you melt?",
  "What do you want me to do more of, just us two?",
  "Which pet name of mine do you secretly love?",
  "What's the most 'us' way to spend a lazy evening?",
  "What's something you've been thinking about telling me all day?",
  "What does being held by me feel like?",
  "What's your favourite part of getting ready for a date with me?",
  "What would you cook me if I'd had a terrible day?",
  "What's one thing you'd love to try with me this month?",
  "What's the sweetest thing I've ever said to you?",
  "What was the moment you knew you wanted to kiss me?",
  "What's a love song you'd dedicate to me?",
  "What gives you butterflies about us, still?",
  "If you could plan the next hour for just the two of us, what happens?",
  "What's a three-word note you'd leave me?",

];

export const KNOW: readonly string[] = [
  "What do I order when I can't decide?",
  "What's my comfort food?",
  "What's the thing I do when I'm nervous?",
  "What would I save first if the house were on fire?",
  "What do I say when I'm secretly annoyed?",
  "Which of my friends do I talk about the most?",
  "What's my favourite way to relax?",
  "What's my biggest small fear?",
  "What do I do when I wake up first?",
  "What's my favourite season, and why?",
  "What's the song I'd pick for a road trip?",
  "What's my guilty pleasure show?",
  "What's something I'm secretly good at?",
  "What do I always forget?",
  "Which room in a house do I love most?",
  "What's my dream holiday?",
  "What do I need after a bad day?",
  "What's my most used emoji?",
  "What would I wear every day if I could?",
  "What is my favourite thing about myself?",
  "What would I never ever eat?",
  "What's my go-to excuse for being late?",
  "What's a smell that I love?",
  "What's a smell that I can't stand?",
  "What movie do I quote the most?",
  "What did I want to be when I was small?",
  "What's the first thing I do when I get home?",
  "What's a sound that makes me smile?",
  "What's my favourite colour right now?",
  "What do I think about when I can't sleep?",

];

export const LIKELY: readonly string[] = [
  "Who's more likely to cry at a movie?",
  "Who's more likely to get us lost?",
  "Who's more likely to fall asleep first tonight?",
  "Who's more likely to forget where they put their keys?",
  "Who's more likely to plan a surprise?",
  "Who's more likely to say sorry first?",
  "Who's more likely to spend too long choosing a gift?",
  "Who's more likely to start a food fight?",
  "Who's more likely to text first in the morning?",
  "Who's more likely to adopt a stray?",
  "Who's more likely to talk to a stranger on the train?",
  "Who's more likely to burn the toast?",
  "Who's more likely to sing in the shower?",
  "Who's more likely to forget an anniversary?",
  "Who's more likely to eat the last bite?",
  "Who's more likely to win an argument by being silly?",
  "Who's more likely to want a cuddle right now?",
  "Who's more likely to stay up too late on their phone?",
  "Who's more likely to say 'five more minutes'?",
  "Who's more likely to take a hundred photos of the same thing?",
  "Who's more likely to quote a movie in a serious moment?",
  "Who's more likely to cry at a wedding?",
  "Who's more likely to spoil the ending?",
  "Who's more likely to be early?",
  "Who's more likely to ask for directions?",
  "Who's more likely to want to move to another country?",
  "Who's more likely to buy something they don't need?",
  "Who's more likely to make friends with a waiter?",
  "Who's more likely to sleepwalk?",
  "Who's more likely to say 'I love you' first at the end of a call?",

];

export const DECK_SIZES: Record<DeckKey, number> = {
  small: SMALL.length,
  midnight: MIDNIGHT.length,
  either: EITHER.length,
  someday: SOMEDAY.length,
  remember: REMEMBER.length,
  sparks: SPARKS.length,
  know: KNOW.length,
  likely: LIKELY.length,
};

export interface Prompt {
  q: string;
  options?: [string, string];
  /** Both of you pick "Me" or "You" from your own seat, so the partner's pick is flipped when you read it. */
  mirror?: boolean;
}

const WRITE_LISTS: Partial<Record<DeckKey, readonly string[]>> = {
  small: SMALL,
  midnight: MIDNIGHT,
  someday: SOMEDAY,
  remember: REMEMBER,
  sparks: SPARKS,
  know: KNOW,
};

export function cardPrompt(deck: DeckKey, idx: number): Prompt {
  if (deck === "either") {
    const c = EITHER[idx] ?? EITHER[0];
    return { q: c.q, options: [c.a, c.b] };
  }
  if (deck === "likely") return { q: LIKELY[idx] ?? LIKELY[0], options: ["Me", "You"], mirror: true };
  const list = WRITE_LISTS[deck] ?? SMALL;
  return { q: list[idx] ?? list[0] };
}

/** What a pick reads as to the person looking at the card. */
export function pickLabel(prompt: Prompt, choice: number | null | undefined, isMine: boolean): string | null {
  if (!prompt.options || choice == null) return null;
  return prompt.options[prompt.mirror && !isMine ? 1 - choice : choice] ?? null;
}

export const STAMPS = [
  { key: "same", label: "Same!", glyph: "=" },
  { key: "more", label: "Tell me more", glyph: "?" },
  { key: "laugh", label: "Oh", glyph: ":O" },
  { key: "heart", label: "Aww", glyph: "<3" },
] as const;

export type StampKey = (typeof STAMPS)[number]["key"];

export const GOODNIGHTS: readonly string[] = [
  "Goodnight, you two. The lamp will keep.",
  "That was a good one. Sleep well.",
  "The cards will be here next time.",
  "Lamp off. Stay close.",
];
