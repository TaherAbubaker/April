-- April 0042 — The Other Side of the Story, bigger.
--
-- Every case now has NINE suspects and NINE possible reasons, so each of the three tries feels heavy. The evidence narrows it:
-- suspect i sits in group (i div 3) for the first clue and (i mod 3) for the second, so one group of each leaves exactly one suspect.
-- Each player saw one of the two groupings (three groups of three) and overheard three of the nine reasons: the true one and two
-- the partner did not hear. Five cases (three rewritten, two new). Generated from supabase/stories/ (run gen.mjs to rebuild).
--
-- Two modes, picked before the first accusation:
--   Co-op   both lock the same culprit and reason together (three tries, partial feedback), as before.
--   Rival   each accuses alone with two tries; the first right answer wins; a miss is only "not quite". Both hold the same
--           public clues but different private slices, so the question is how much you share, and whether you believe it.
--
-- Old four-suspect cases still open are closed. The story rows are replaced.

update public.game_matches set status = 'abandoned', updated_at = now() where game = 'os' and status = 'active';

insert into public.os_stories (id, data) values
(1, $j$
{
 "title": "The Missing Birthday Cake",
 "scene": 1,
 "intro": "The cake was on the table at nine. At ten past, the table was empty, and the party was about to start. Somebody in this room knows where it went.",
 "suspects": [
  {
   "name": "Lucky",
   "look": "cat",
   "blurb": "The cat. Claims she was asleep. Nobody saw her sleeping."
  },
  {
   "name": "Biscuit",
   "look": "dog",
   "blurb": "The neighbour's dog. Very polite. Very hungry."
  },
  {
   "name": "Pip",
   "look": "kid",
   "blurb": "Seven years old and seven candles' worth of ideas."
  },
  {
   "name": "Auntie Moth",
   "look": "moth",
   "blurb": "Arrived early, stayed by the lamp, says she saw nothing."
  },
  {
   "name": "Rocco",
   "look": "raccoon",
   "blurb": "Came for the party. Has been casing the kitchen since."
  },
  {
   "name": "Gran Olive",
   "look": "elder",
   "blurb": "Baked the last three cakes and has Opinions about this one."
  },
  {
   "name": "The Postman",
   "look": "postie",
   "blurb": "Only meant to drop off a card. Stayed for the sprinkles."
  },
  {
   "name": "Mr Fox",
   "look": "fox",
   "blurb": "Brought a gift. Won't say what is in it."
  },
  {
   "name": "Professor Hoot",
   "look": "owl",
   "blurb": "Gave a speech about cake. It was very long."
  }
 ],
 "a": {
  "where": "By the kitchen door",
  "seen": "You stood by the kitchen door and had a good look at everyone's shoes as they went past.",
  "vals": [
   {
    "label": "Blue frosting on their shoes",
    "ev": "Little footprints lead away from the table. The frosting in them is BLUE."
   },
   {
    "label": "Pink frosting on their shoes",
    "ev": "Little footprints lead away from the table. The frosting in them is PINK."
   },
   {
    "label": "Green frosting on their shoes",
    "ev": "Little footprints lead away from the table. The frosting in them is GREEN."
   }
  ]
 },
 "b": {
  "where": "By the window",
  "seen": "You were by the window and watched who was tangled up in the party ribbons.",
  "vals": [
   {
    "label": "Red ribbon",
    "ev": "A scrap of RED ribbon was left on the cake stand."
   },
   {
    "label": "Gold ribbon",
    "ev": "A scrap of GOLD ribbon was left on the cake stand."
   },
   {
    "label": "White ribbon",
    "ev": "A scrap of WHITE ribbon was left on the cake stand."
   }
  ]
 },
 "motives": [
  {
   "name": "Hunger",
   "text": "Could not wait any longer.",
   "l0": "I heard a stomach growl right before the lights flickered.",
   "l1": "Somebody muttered 'just one tiny bite' in the dark.",
   "confession": "They only meant to take one bite. Then it was two. Then it was a cake-shaped absence."
  },
  {
   "name": "Surprise",
   "text": "Hid it to make the party better.",
   "l0": "There was a whisper: 'Shh, it's a surprise.'",
   "l1": "I heard the cupboard door close very, very gently.",
   "confession": "They hid it in the cupboard to bring it out with sparklers. The sparklers were still in the shop."
  },
  {
   "name": "Left out",
   "text": "Felt left out of the planning.",
   "l0": "Someone sighed and said nobody asked them about the flavour.",
   "l1": "I heard 'Of course I wasn't invited to choose' from the hallway.",
   "confession": "Nobody had asked them what flavour it should be. They took the cake to make a point. The point was lost in the frosting."
  },
  {
   "name": "Mischief",
   "text": "Wanted to see what would happen.",
   "l0": "I heard giggling that did not stop.",
   "l1": "Someone said 'Everyone will freak out' and then tiptoed away.",
   "confession": "They wanted to see what would happen. What happened was a lot of gasping. Worth it, they say."
  },
  {
   "name": "A dare",
   "text": "Someone dared them.",
   "l0": "I heard 'Bet you won't.' Then, 'Bet I will.'",
   "l1": "A whisper: 'Go on then, I dare you.'",
   "confession": "It started as a dare at the snack table. It ended with a missing cake and a very proud, very nervous suspect."
  },
  {
   "name": "Taste test",
   "text": "Wanted to check it was safe.",
   "l0": "Somebody said 'Someone has to try it first.'",
   "l1": "I heard a fork. Just one. Then a thoughtful hum.",
   "confession": "They were being responsible. Somebody had to test it. They tested it thoroughly."
  },
  {
   "name": "Wrong cake",
   "text": "Thought it was theirs.",
   "l0": "'Finally, my cake is here,' somebody said.",
   "l1": "I heard 'It had my name on it!' It did not.",
   "confession": "They had ordered a cake too. It was somewhere else entirely. They were very sorry about the mix-up."
  },
  {
   "name": "The perfect photo",
   "text": "Wanted a better backdrop for it.",
   "l0": "Someone said 'The light is much better outside.'",
   "l1": "I heard a camera click, then 'No, a little to the left.'",
   "confession": "The light was better by the garden gate. They only wanted one good photo. Then the dog arrived."
  },
  {
   "name": "Rescue",
   "text": "Saved it from something.",
   "l0": "Somebody gasped 'Not near the edge of the table!'",
   "l1": "I heard 'I'm just keeping it safe!' from the hallway.",
   "confession": "They saw a wagging tail near the table and panicked. They carried the cake to safety. Nobody told them where."
  }
 ],
 "opinions": [
  "{name}? Wouldn't surprise me. {name} always has a sweet tooth.",
  "I'd look at {name} if I were you. Far too quiet all evening."
 ],
 "epilogue": "It was {culprit}. {confession} The cake was found, slightly shorter. The party went on."
}
$j$::jsonb),
(2, $j$
{
 "title": "The Night the Jukebox Went Quiet",
 "scene": 2,
 "intro": "One minute the jukebox was playing the good song. The next: silence, a click, and a very guilty-feeling hush. Somebody touched it.",
 "suspects": [
  {
   "name": "Old Walter",
   "look": "elder",
   "blurb": "The neighbour. Has opinions about every song."
  },
  {
   "name": "Rocco",
   "look": "raccoon",
   "blurb": "Showed up for the snacks. Stayed for the buttons."
  },
  {
   "name": "Pip",
   "look": "kid",
   "blurb": "Can reach every button. Not allowed to."
  },
  {
   "name": "Mothball",
   "look": "moth",
   "blurb": "Loves anything with a glowing light."
  },
  {
   "name": "DJ Ribbit",
   "look": "frog",
   "blurb": "Says the playlist was their idea. It was not."
  },
  {
   "name": "Biscuit",
   "look": "dog",
   "blurb": "Sat beside the speaker all night, ears up."
  },
  {
   "name": "Mr Fox",
   "look": "fox",
   "blurb": "Very smooth. Very hard to pin down."
  },
  {
   "name": "Lucky",
   "look": "cat",
   "blurb": "Walks on anything with buttons. On purpose."
  },
  {
   "name": "Professor Hoot",
   "look": "owl",
   "blurb": "Insists the jukebox was out of tune. It does not tune."
  }
 ],
 "a": {
  "where": "By the snack table",
  "seen": "You were by the snack table and noticed who had been handling the sticky snacks.",
  "vals": [
   {
    "label": "Greasy fingers",
    "ev": "There is a greasy smudge on the jukebox's back panel. Chip grease."
   },
   {
    "label": "Jammy fingers",
    "ev": "There is a sticky smudge on the jukebox's back panel. Strawberry jam."
   },
   {
    "label": "Chocolatey fingers",
    "ev": "There is a brown smudge on the jukebox's back panel. Chocolate."
   }
  ]
 },
 "b": {
  "where": "By the door",
  "seen": "You were by the door and heard whose pockets or wrists jingled when they walked.",
  "vals": [
   {
    "label": "Keys jingling",
    "ev": "Stuck in the coin slot: the tip of a small key."
   },
   {
    "label": "Coins jingling",
    "ev": "Stuck in the coin slot: a coin that is not a game token."
   },
   {
    "label": "A charm bracelet",
    "ev": "Stuck in the coin slot: a tiny silver charm."
   }
  ]
 },
 "motives": [
  {
   "name": "Silence",
   "text": "Wanted a break from the song.",
   "l0": "Somebody whispered 'Not this song again.'",
   "l1": "I heard a sigh of relief when the music stopped.",
   "confession": "They had heard that song four hundred times. They pulled the plug and enjoyed the quiet for exactly nine seconds."
  },
  {
   "name": "Fixing it",
   "text": "Tried to help and made it worse.",
   "l0": "I heard 'It just needs a little nudge.'",
   "l1": "Something went 'bonk' followed by 'oh no'.",
   "confession": "It had a tiny hiccup. They tried to fix it. Now it has a larger hiccup."
  },
  {
   "name": "Coins",
   "text": "Thought there was money inside.",
   "l0": "Somebody said 'There must be coins in there.'",
   "l1": "I heard shaking. Rattling. More shaking.",
   "confession": "They were sure there was treasure inside. There was a lot of dust and one very old song."
  },
  {
   "name": "Different song",
   "text": "Wanted to play something else.",
   "l0": "Someone muttered 'I have a better one.'",
   "l1": "I heard buttons being pressed in a hopeful rhythm.",
   "confession": "They had a better song. The jukebox had other ideas. The song is, in fairness, better."
  },
  {
   "name": "Dance practice",
   "text": "Needed it quiet to practise a dance.",
   "l0": "I heard slippers shuffling, and counting under a breath.",
   "l1": "Someone said 'One, two, spin... no, quiet, I'm thinking.'",
   "confession": "They were rehearsing a dance for later, and the music kept throwing off their count."
  },
  {
   "name": "Hiding a noise",
   "text": "Covering up another noise.",
   "l0": "Somebody coughed very loudly right before the click.",
   "l1": "I heard a crunch, then 'that was the music, definitely'.",
   "confession": "They had cracked a bag of crisps at the worst moment. Turning the music off seemed like a plan."
  },
  {
   "name": "Nap time",
   "text": "Somebody needed a nap.",
   "l0": "I heard a very long yawn.",
   "l1": "A mumble: 'Just five minutes of quiet.'",
   "confession": "They had been up since dawn. The song was lovely. The nap was lovelier."
  },
  {
   "name": "Prank on the DJ",
   "text": "Wanted to catch the DJ out.",
   "l0": "A snicker: 'Wait for the DJ's face.'",
   "l1": "I heard 'Three, two, one...' and then the click.",
   "confession": "They wanted to see the DJ's face. The DJ's face was well worth it, they say."
  },
  {
   "name": "A secret message",
   "text": "Wanted a moment to say something.",
   "l0": "Someone whispered 'I need everyone to hear this.'",
   "l1": "I heard a shaky breath, as if before a speech.",
   "confession": "They had something kind to say to the room and the song kept drowning it out. It was a lovely speech."
  }
 ],
 "opinions": [
  "I saw {name} hovering near the jukebox earlier. Looked shifty.",
  "If you ask me it's {name}. Always touching things."
 ],
 "epilogue": "It was {culprit}. {confession} The music came back, a little unsure of itself."
}
$j$::jsonb),
(3, $j$
{
 "title": "The Overwatered Fern",
 "scene": 3,
 "intro": "The fern was fine at breakfast. By evening it is soaked, a little offended, and the soil is sloshing. Someone has been very generous with the watering can.",
 "suspects": [
  {
   "name": "Lucky",
   "look": "cat",
   "blurb": "Knocked over exactly one glass this week. Probably unrelated."
  },
  {
   "name": "Gran Olive",
   "look": "elder",
   "blurb": "Believes every plant is thirsty. All the time."
  },
  {
   "name": "The Postman",
   "look": "postie",
   "blurb": "Only meant to leave a parcel. Stayed for the tour."
  },
  {
   "name": "Theo",
   "look": "kid",
   "blurb": "Is convinced fern leaves grow faster with encouragement."
  },
  {
   "name": "Biscuit",
   "look": "dog",
   "blurb": "Loves the sound of water. Any water."
  },
  {
   "name": "Mr Fox",
   "look": "fox",
   "blurb": "Reads gardening books. Has never gardened."
  },
  {
   "name": "Professor Hoot",
   "look": "owl",
   "blurb": "Has a theory about humidity."
  },
  {
   "name": "Mothball",
   "look": "moth",
   "blurb": "Sat on the fern's best leaf all afternoon."
  },
  {
   "name": "Bramble",
   "look": "frog",
   "blurb": "Lives near the pond. Thinks everything wants a swim."
  }
 ],
 "a": {
  "where": "By the door",
  "seen": "You were sitting by the door, where the watering can lives, and saw whose sleeves were wet.",
  "vals": [
   {
    "label": "Soaked sleeves",
    "ev": "The watering can is still dripping. Whoever used it is SOAKED to the elbow."
   },
   {
    "label": "Damp sleeves",
    "ev": "The watering can is still dripping. Whoever used it is a bit DAMP."
   },
   {
    "label": "Dry sleeves",
    "ev": "The watering can is still dripping. Whoever used it kept their sleeves DRY, somehow."
   }
  ]
 },
 "b": {
  "where": "By the sofa",
  "seen": "You were by the sofa and spotted whose shoes left marks as they went out.",
  "vals": [
   {
    "label": "Muddy shoes",
    "ev": "A trail of potting soil leads out of the room. Muddy prints."
   },
   {
    "label": "Leafy shoes",
    "ev": "A trail of torn leaves leads out of the room. Little green flecks."
   },
   {
    "label": "Clean shoes",
    "ev": "A trail of water drops leads out of the room, but no prints. Someone took their shoes off."
   }
  ]
 },
 "motives": [
  {
   "name": "Thirsty fern",
   "text": "Honestly thought it looked thirsty.",
   "l0": "Somebody said 'Poor thing, it looks so dry.'",
   "l1": "I heard the can pouring for a long time, and a hum.",
   "confession": "It looked a bit droopy. They gave it a drink. Then another. Then a third, to be sure."
  },
  {
   "name": "Too much love",
   "text": "Cared a little too much.",
   "l0": "I heard 'You deserve all the water.' Sweet, but concerning.",
   "l1": "Someone was whispering encouragement to the plant.",
   "confession": "They love that fern more than anyone has loved a fern. The fern needed that less than they thought."
  },
  {
   "name": "Growth plan",
   "text": "Wanted it to grow faster.",
   "l0": "I heard 'Let's see you be a tree by Friday.'",
   "l1": "Someone was measuring the leaves with a ruler.",
   "confession": "They had a plan for a bigger fern, quickly. The fern did not read the plan."
  },
  {
   "name": "Covering a spill",
   "text": "Was hiding a different spill.",
   "l0": "Somebody said 'Maybe the fern will drink it up.'",
   "l1": "I heard a clink, a splash and a very quick 'nothing happened'.",
   "confession": "A glass had tipped over, and the fern was the closest thing to blame. Now the fern is the one in trouble."
  },
  {
   "name": "A small pond",
   "text": "Wanted a swamp in the room.",
   "l0": "I heard 'Imagine this, but with ducks.'",
   "l1": "Someone said 'It's basically a tiny lake already.'",
   "confession": "They had always wanted a pond indoors. The fern became the shore. The ducks never arrived."
  },
  {
   "name": "Soil check",
   "text": "Was testing the soil.",
   "l0": "Somebody muttered 'Let's see how deep it goes.'",
   "l1": "I heard a poke, a squelch, and 'hm, still dry.'",
   "confession": "They kept poking the soil to see if it was dry. Each time it wasn't, so they added a little water to check."
  },
  {
   "name": "Cooling it down",
   "text": "Thought the room was too hot.",
   "l0": "I heard 'It's boiling in here, poor thing.'",
   "l1": "A fan clicked on, then somebody said 'And a splash won't hurt.'",
   "confession": "It was a warm afternoon. They watered the fern to cool it. And themselves, a little."
  },
  {
   "name": "Helping out",
   "text": "Meant to do the chore.",
   "l0": "I heard 'It's my turn, I'll do it.'",
   "l1": "Somebody said 'Nobody needs to remind me.'",
   "confession": "It was their turn to water the fern. They had forgotten that someone else already had."
  },
  {
   "name": "Plant talk",
   "text": "Was telling it a long story.",
   "l0": "A very long story, mostly about a pond.",
   "l1": "I heard 'and then the heron said—' pouring all the while.",
   "confession": "They had been telling the fern a story and got carried away. The can pours when the story gets exciting."
  }
 ],
 "opinions": [
  "Honestly? {name}. I just have a feeling.",
  "It's got to be {name}. They looked far too innocent."
 ],
 "epilogue": "It was {culprit}. {confession} The fern is recovering. It would like everyone to leave it alone for a week."
}
$j$::jsonb),
(4, $j$
{
 "title": "The Great Blanket Fort Collapse",
 "scene": 4,
 "intro": "Movie night began under the finest blanket fort in the house. Ten minutes in: a crash, a gasp, and a pile of cushions where the fort used to be. Someone pulled the wrong corner.",
 "suspects": [
  {
   "name": "Pip",
   "look": "kid",
   "blurb": "Built most of it. Claims the credit and the blame belong to others.",
   "pal": {
    "h": "#d8a64a"
   }
  },
  {
   "name": "Lucky",
   "look": "cat",
   "blurb": "Has been circling the fort since four o'clock."
  },
  {
   "name": "Biscuit",
   "look": "dog",
   "blurb": "Tail like a broom. Bad at small spaces."
  },
  {
   "name": "Auntie Moth",
   "look": "moth",
   "blurb": "Crept in for the lantern. Did not creep out."
  },
  {
   "name": "Mr Fox",
   "look": "fox",
   "blurb": "Said the fort was 'structurally unsound'. Before or after?"
  },
  {
   "name": "Gran Olive",
   "look": "elder",
   "blurb": "Brought the good blanket. Would like it back."
  },
  {
   "name": "Rocco",
   "look": "raccoon",
   "blurb": "Eating something in the corner. Won't say what."
  },
  {
   "name": "Theo",
   "look": "kid",
   "blurb": "Insisted on being the doorman. There was no door.",
   "pal": {
    "h": "#2e2a34",
    "c": "#d96a6a"
   }
  },
  {
   "name": "Professor Hoot",
   "look": "owl",
   "blurb": "Gave the fort a lecture on load-bearing cushions."
  }
 ],
 "a": {
  "where": "On the big cushion",
  "seen": "You sat on the big cushion beside the fort and looked at whose clothes were covered in stuffing.",
  "vals": [
   {
    "label": "White feathers",
    "ev": "Feathers are scattered through the pile. White ones."
   },
   {
    "label": "Yellow foam",
    "ev": "Crumbs of foam are scattered through the pile. Yellow ones."
   },
   {
    "label": "Pink glitter",
    "ev": "Glitter is scattered through the pile. Pink."
   }
  ]
 },
 "b": {
  "where": "By the snack bowl",
  "seen": "You were by the snack bowl and noticed whose fingers were dusted with what.",
  "vals": [
   {
    "label": "Salty fingers",
    "ev": "Half the popcorn bowl is on the floor. Salted."
   },
   {
    "label": "Caramel fingers",
    "ev": "Half the popcorn bowl is on the floor. Caramel."
   },
   {
    "label": "Cheese-powder fingers",
    "ev": "Half the popcorn bowl is on the floor. Cheese."
   }
  ]
 },
 "motives": [
  {
   "name": "Reaching for snacks",
   "text": "Went for the popcorn.",
   "l0": "Somebody whispered 'Just a handful, nobody will notice.'",
   "l1": "I heard a stretch, a lurch, then 'oops'.",
   "confession": "They reached across the fort for the popcorn. The fort did not agree with the reaching."
  },
  {
   "name": "A better view",
   "text": "Wanted a better seat.",
   "l0": "'I can't see anything from here,' someone grumbled.",
   "l1": "I heard cushions being shifted, very carefully, and not carefully enough.",
   "confession": "They moved one cushion to see the screen. It was the cushion everything else was leaning on."
  },
  {
   "name": "Dramatic entrance",
   "text": "Wanted to make an entrance.",
   "l0": "Someone said 'Wait for it...' before the crash.",
   "l1": "I heard a drum roll made with fingers on a cushion.",
   "confession": "They wanted to burst in grandly. They did. The fort burst along with them."
  },
  {
   "name": "Tidying up",
   "text": "Tried to straighten it.",
   "l0": "I heard 'It is lopsided, I'll just fix it.'",
   "l1": "A tutting sound, and a very small tug.",
   "confession": "One corner looked crooked. They tugged. It was the corner that held the rest."
  },
  {
   "name": "Scared of the film",
   "text": "Got spooked.",
   "l0": "A little yelp, then 'I'm fine, it's fine'.",
   "l1": "Somebody whispered 'Is that the scary part?'",
   "confession": "The scary part arrived early. They jumped, and the fort jumped with them."
  },
  {
   "name": "Hide and seek",
   "text": "Was hiding from someone.",
   "l0": "I heard 'Shh, they're coming.'",
   "l1": "A whisper: 'Don't tell them I'm in here.'",
   "confession": "They were in the middle of a game of hide and seek nobody else knew they were playing."
  },
  {
   "name": "Making room",
   "text": "Wanted more space.",
   "l0": "'It's a bit tight in here,' someone said, three times.",
   "l1": "I heard 'Let me just push it out a little.'",
   "confession": "The fort had been getting smaller all night. They pushed one wall out. The wall pushed back."
  },
  {
   "name": "Rescuing a toy",
   "text": "Went in after something.",
   "l0": "Somebody said 'It's in there, I saw it!'",
   "l1": "I heard a scrabble, and 'I've almost got it...'",
   "confession": "A favourite toy had rolled under the fort. They went in to rescue it. The rescue worked. The fort did not."
  },
  {
   "name": "A sneeze",
   "text": "It was an accident.",
   "l0": "I heard a long wind-up: 'ah... ah...'",
   "l1": "Somebody said 'bless you' a second too late.",
   "confession": "It was a very big sneeze. It was a very small fort."
  }
 ],
 "opinions": [
  "It was {name}. I saw them wobbling the second pole.",
  "Funny, {name} is always the one who says 'I told you so'."
 ],
 "epilogue": "It was {culprit}. {confession} The fort was rebuilt, a little lower and a lot stronger."
}
$j$::jsonb),
(5, $j$
{
 "title": "Who Rearranged the Bookshelf?",
 "scene": 5,
 "intro": "In the morning, every book on the shelf was in a new place. Sorted by colour, by height, by mood. Nobody admits to anything. Somebody was up very late.",
 "suspects": [
  {
   "name": "Gran Olive",
   "look": "elder",
   "blurb": "Believes books should be in order. Her order."
  },
  {
   "name": "Professor Hoot",
   "look": "owl",
   "blurb": "Stayed up late reading. Says he saw nothing."
  },
  {
   "name": "Theo",
   "look": "kid",
   "blurb": "Loves rainbows. Loves sorting. Loves both.",
   "pal": {
    "h": "#2e2a34",
    "c": "#d96a6a"
   }
  },
  {
   "name": "Mothball",
   "look": "moth",
   "blurb": "Sleeps inside a dictionary."
  },
  {
   "name": "Lucky",
   "look": "cat",
   "blurb": "Sat on the top shelf for three hours."
  },
  {
   "name": "Mr Fox",
   "look": "fox",
   "blurb": "Says the shelf had no 'flow'."
  },
  {
   "name": "The Postman",
   "look": "postie",
   "blurb": "Delivered a parcel of books. Asked where they go."
  },
  {
   "name": "DJ Ribbit",
   "look": "frog",
   "blurb": "Says it was a mix, not a mess."
  },
  {
   "name": "Rocco",
   "look": "raccoon",
   "blurb": "Looking for something shiny in the spines."
  }
 ],
 "a": {
  "where": "In the armchair",
  "seen": "You sat in the armchair and looked at who had ink on their hands.",
  "vals": [
   {
    "label": "Blue ink",
    "ev": "There is a smudge of ink on the spine of the middle book. BLUE ink."
   },
   {
    "label": "Black ink",
    "ev": "There is a smudge of ink on the spine of the middle book. BLACK ink."
   },
   {
    "label": "Red ink",
    "ev": "There is a smudge of ink on the spine of the middle book. RED ink."
   }
  ]
 },
 "b": {
  "where": "On the ladder",
  "seen": "You were on the little ladder and saw whose sleeves were dusty from the top shelf.",
  "vals": [
   {
    "label": "Grey dust",
    "ev": "A trail of dust leads along the shelf. GREY dust."
   },
   {
    "label": "Golden dust",
    "ev": "A trail of dust leads along the shelf. GOLDEN dust, like old paper."
   },
   {
    "label": "White dust",
    "ev": "A trail of dust leads along the shelf. WHITE dust, like chalk."
   }
  ]
 },
 "motives": [
  {
   "name": "Tidiness",
   "text": "Could not bear the mess.",
   "l0": "I heard 'Honestly, who shelves like this?'",
   "l1": "Somebody muttered 'A to Z, and not a minute later.'",
   "confession": "It had been bothering them for weeks. They started with one book. By two in the morning it was a system."
  },
  {
   "name": "Hiding a book",
   "text": "Needed to hide one book.",
   "l0": "Somebody whispered 'Nobody will look here.'",
   "l1": "I heard a book slide into a very tight space.",
   "confession": "They had borrowed a book and not returned it. Moving everything made the missing one less obvious."
  },
  {
   "name": "A secret gift",
   "text": "Looking for a hiding place.",
   "l0": "Someone said 'This will do for the surprise.'",
   "l1": "I heard paper rustle behind the books.",
   "confession": "They wanted a hiding place for a gift. Their plan involved the whole shelf. The gift was a bookmark."
  },
  {
   "name": "Boredom",
   "text": "Could not sleep.",
   "l0": "A yawn that went on and on, then 'what now?'",
   "l1": "I heard pacing in the dark.",
   "confession": "They could not sleep. The bookshelf was awake. Hours passed."
  },
  {
   "name": "A colour rainbow",
   "text": "Wanted a rainbow.",
   "l0": "Somebody said 'Red, orange, yellow...' over and over.",
   "l1": "I heard a whisper: 'And the blue ones go here.'",
   "confession": "They had always wanted a rainbow shelf. The rainbow took until sunrise."
  },
  {
   "name": "Looking for something",
   "text": "Searching for a lost thing.",
   "l0": "'I know it's in here somewhere,' someone muttered.",
   "l1": "I heard flipping, flipping, and a sigh.",
   "confession": "They were looking for a lost recipe card. They found it at the very last book. Then they left the books like that."
  },
  {
   "name": "A prank",
   "text": "Wanted to see who'd notice.",
   "l0": "A snicker: 'They'll think it's ghosts.'",
   "l1": "I heard 'Everything backwards. Perfect.'",
   "confession": "They arranged everything by title, in reverse. They watched all morning for the first confused face."
  },
  {
   "name": "Reading in order",
   "text": "Wanted to start at the beginning.",
   "l0": "Somebody said 'Series should be together.'",
   "l1": "I heard 'Book one, book two, where is book three?'",
   "confession": "The shelf had a series scattered across five shelves. They could not stand it. Now it is one shelf of one story."
  },
  {
   "name": "Making space",
   "text": "Needed room for something new.",
   "l0": "Someone said 'Where will this one go?'",
   "l1": "I heard 'If I move these here, then this fits.'",
   "confession": "A new book needed a home. Making room meant moving every other book. The new book looks very pleased."
  }
 ],
 "opinions": [
  "Ink on the hands says {name}. Obviously.",
  "If you ask me, {name}. They kept looking at the shelf all week."
 ],
 "epilogue": "It was {culprit}. {confession} The shelf is now very beautiful, and nobody can find anything."
}
$j$::jsonb)
on conflict (id) do update set data = excluded.data;

drop function if exists public.os_pair(jsonb, integer, integer);

-- ---------------------------------------------------------------------------
-- A new case: 9 suspects, 9 reasons, and a mode (Co-op or Rival).
-- ---------------------------------------------------------------------------
-- Suspect i belongs to group (i div 3) for the first clue and group (i mod 3) for the second, so one group of each
-- always leaves exactly one suspect. Each player saw one of the two groupings and overheard three of the nine reasons:
-- the true one and two others that the partner did not hear.

create or replace function public.os_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_story integer;
  v_data  jsonb;
  v_k     integer := floor(random() * 9)::integer;
  v_mk    integer := floor(random() * 9)::integer;
  v_others integer[];
  v_aw    uuid := case when random() < 0.5 then p_a else p_b end;
  v_oa    integer;
  v_ob    integer;
  v_id    uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  -- the story this room has seen least; ties at random
  select st.id into v_story
    from public.os_stories st
    left join (select (state ->> 'story')::integer as sid, count(*) as n from public.game_matches
                where room_id = p_room and game = 'os' group by 1) c on c.sid = st.id
   order by coalesce(c.n, 0), random() limit 1;
  select data into v_data from public.os_stories where id = v_story;
  -- four other reasons, two for each player to have overheard
  select array_agg(i) into v_others from (select i from generate_series(0, 8) i where i <> v_mk order by random() limit 4) q;
  -- each player's hunch points at an innocent suspect inside their own group of three
  select i into v_oa from generate_series((v_k / 3) * 3, (v_k / 3) * 3 + 2) i where i <> v_k order by random() limit 1;
  select i into v_ob from generate_series(0, 8) i where i % 3 = v_k % 3 and i <> v_k order by random() limit 1;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'os', p_a, p_b, null,
          jsonb_build_object('v', 2, 'mode', 'coop', 'story', v_story, 'title', v_data ->> 'title', 'intro', v_data ->> 'intro', 'suspects', v_data -> 'suspects',
                             'motives', (select jsonb_agg(jsonb_build_object('name', x ->> 'name', 'text', x ->> 'text')) from jsonb_array_elements(v_data -> 'motives') x),
                             'evidence', jsonb_build_array(v_data -> 'a' -> 'vals' -> (v_k / 3) ->> 'ev', v_data -> 'b' -> 'vals' -> (v_k % 3) ->> 'ev'),
                             'attempt', 0, 'max', 3, 'locked', '{}'::jsonb, 'tries', '{}'::jsonb, 'history', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  insert into public.os_secrets (match_id, truth)
  values (v_id, jsonb_build_object('k', v_k, 'mk', v_mk, 'aw', v_aw, 'ma', jsonb_build_array(v_others[1], v_others[2]), 'mb', jsonb_build_array(v_others[3], v_others[4]),
                                   'oa', v_oa, 'ob', v_ob));
  return v_id;
end;
$$;

-- Co-op or Rival, until somebody has made a first accusation.
create or replace function public.os_set_mode(p_match uuid, p_mode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'os');
begin
  if p_mode not in ('coop', 'rival') then raise exception 'bad_mode' using errcode = 'P0001'; end if;
  if (m.state ->> 'attempt')::integer <> 0 or m.state -> 'locked' <> '{}'::jsonb or coalesce(m.state -> 'tries', '{}'::jsonb) <> '{}'::jsonb then
    raise exception 'already_started' using errcode = 'P0001';
  end if;
  update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
  perform public.gm_set(p_match, m.state || jsonb_build_object('mode', p_mode, 'max', case when p_mode = 'rival' then 2 else 3 end));
end;
$$;

-- Your own slice of the story. Nobody else's.
create or replace function public.os_view(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m    public.game_matches;
  t    jsonb;
  d    jsonb;
  v_me uuid := (select auth.uid());
  v_a  boolean;
  v_at jsonb;
  v_groups jsonb;
  v_heard jsonb;
  v_op integer;
  v_ids jsonb;
begin
  select * into m from public.game_matches where id = p_match and game = 'os';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if (m.state ->> 'v') is distinct from '2' then raise exception 'old_case' using errcode = 'P0001'; end if;
  select truth into t from public.os_secrets where match_id = p_match;
  select data into d from public.os_stories where id = (m.state ->> 'story')::integer;
  v_a := (t ->> 'aw')::uuid = v_me;
  v_at := case when v_a then d -> 'a' else d -> 'b' end;
  -- the three groups this player could tell apart
  select jsonb_agg(jsonb_build_object('label', v_at -> 'vals' -> j ->> 'label',
           'idx', (select jsonb_agg(i order by i) from generate_series(0, 8) i where (case when v_a then i / 3 else i % 3 end) = j)) order by j)
    into v_groups from generate_series(0, 2) j;
  v_op := case when v_a then (t ->> 'oa')::integer else (t ->> 'ob')::integer end;
  v_ids := case when v_a then t -> 'ma' else t -> 'mb' end || jsonb_build_array((t ->> 'mk')::integer);
  select jsonb_agg(jsonb_build_object('idx', i, 'line', d -> 'motives' -> i ->> (case when v_a then 'l0' else 'l1' end)) order by random())
    into v_heard from jsonb_array_elements_text(v_ids) e(i2), lateral (select i2::integer as i) q;
  return jsonb_build_object(
    'where', v_at ->> 'where',
    'seen', v_at ->> 'seen',
    'groups', v_groups,
    'think', replace(d -> 'opinions' ->> (case when v_a then 0 else 1 end), '{name}', d -> 'suspects' -> v_op ->> 'name'),
    'heard', v_heard);
end;
$$;

-- Co-op: lock in an accusation. When both locks are in and match, the case is judged; if they differ, both are told and unlocked.
-- Rival: each player accuses alone, with two tries. The first right answer wins; a miss is only a "not quite".
create or replace function public.os_accuse(p_match uuid, p_culprit integer, p_motive integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'os');
  s    jsonb := m.state;
  t    jsonb;
  pk   jsonb;
  v_me uuid := (select auth.uid());
  v_o  uuid;
  v_ca integer;
  v_ma integer;
  v_cok boolean;
  v_mok boolean;
  v_n  integer;
  v_done boolean;
  d    jsonb;
begin
  if p_culprit not between 0 and 8 or p_motive not between 0 and 8 then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  v_o := case when v_me = m.player_a then m.player_b else m.player_a end;
  select truth, picks into t, pk from public.os_secrets where match_id = p_match for update;
  select data into d from public.os_stories where id = (s ->> 'story')::integer;

  if coalesce(s ->> 'mode', 'coop') = 'rival' then
    v_n := coalesce((s -> 'tries' ->> v_me::text)::integer, 0);
    if v_n >= (s ->> 'max')::integer then raise exception 'no_tries' using errcode = 'P0001'; end if;
    v_cok := p_culprit = (t ->> 'k')::integer;
    v_mok := p_motive = (t ->> 'mk')::integer;
    s := s || jsonb_build_object('attempt', (s ->> 'attempt')::integer + 1,
                                 'tries', coalesce(s -> 'tries', '{}'::jsonb) || jsonb_build_object(v_me::text, v_n + 1),
                                 'last', jsonb_build_object('kind', case when v_cok and v_mok then 'solved' else 'miss' end, 'by', v_me));
    v_done := (v_cok and v_mok)
      or ((s -> 'tries' ->> v_me::text)::integer >= (s ->> 'max')::integer and coalesce((s -> 'tries' ->> v_o::text)::integer, 0) >= (s ->> 'max')::integer);
    if v_done then
      s := s || jsonb_build_object('phase', 'done', 'ok', v_cok and v_mok, 'reveal', jsonb_build_object(
        'culprit', (t ->> 'k')::integer, 'motive', (t ->> 'mk')::integer,
        'text', replace(replace(d ->> 'epilogue', '{culprit}', d -> 'suspects' -> (t ->> 'k')::integer ->> 'name'),
                        '{confession}', d -> 'motives' -> (t ->> 'mk')::integer ->> 'confession')));
      perform public.game_finish(p_match, case when v_cok and v_mok then v_me else null end, s);
    else
      perform public.gm_set(p_match, s);
    end if;
    return;
  end if;

  pk := pk || jsonb_build_object(v_me::text, jsonb_build_object('c', p_culprit, 'm', p_motive));
  s := jsonb_set(s, array['locked', v_me::text], 'true'::jsonb);
  if pk -> v_o::text is null then
    update public.os_secrets set picks = pk where match_id = p_match;
    perform public.gm_set(p_match, s || jsonb_build_object('last', jsonb_build_object('kind', 'lock', 'by', v_me)));
    return;
  end if;
  v_ca := (pk -> v_me::text ->> 'c')::integer;
  v_ma := (pk -> v_me::text ->> 'm')::integer;
  if v_ca <> (pk -> v_o::text ->> 'c')::integer or v_ma <> (pk -> v_o::text ->> 'm')::integer then
    update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
    perform public.gm_set(p_match, (s || jsonb_build_object('locked', '{}'::jsonb))
      || jsonb_build_object('last', jsonb_build_object('kind', 'disagree', 'picks', pk)));
    return;
  end if;
  v_cok := v_ca = (t ->> 'k')::integer;
  v_mok := v_ma = (t ->> 'mk')::integer;
  update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
  s := s || jsonb_build_object('attempt', (s ->> 'attempt')::integer + 1, 'locked', '{}'::jsonb,
                               'history', (s -> 'history') || jsonb_build_array(jsonb_build_object('c', v_ca, 'm', v_ma, 'cok', v_cok, 'mok', v_mok)),
                               'last', jsonb_build_object('kind', case when v_cok and v_mok then 'solved' else 'wrong' end));
  if (v_cok and v_mok) or (s ->> 'attempt')::integer >= (s ->> 'max')::integer then
    s := s || jsonb_build_object('phase', 'done', 'reveal', jsonb_build_object(
      'culprit', (t ->> 'k')::integer, 'motive', (t ->> 'mk')::integer,
      'text', replace(replace(d ->> 'epilogue', '{culprit}', d -> 'suspects' -> (t ->> 'k')::integer ->> 'name'),
                      '{confession}', d -> 'motives' -> (t ->> 'mk')::integer ->> 'confession')));
    perform public.coop_finish(p_match, s, v_cok and v_mok);
  else
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

revoke all on function public.os_create(uuid, uuid, uuid), public.os_view(uuid), public.os_accuse(uuid, integer, integer), public.os_set_mode(uuid, text) from public, anon, authenticated;
grant execute on function public.os_view(uuid), public.os_accuse(uuid, integer, integer), public.os_set_mode(uuid, text) to authenticated;
