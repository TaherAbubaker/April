-- April 0050 — Dungeon Tales (game 30): a written co-op campaign.
--
--   dg  Dungeon Tales  you pick a class each (knight, rogue, mage, bard) and walk a hand-written story together.
--                      Hearts and items are shared. Most scenes: you both choose in secret; if you differ, a d20
--                      each decides. Some scenes: one of you leads, then the other. Checks roll a d20 on the server.
--                      Every story has several endings; the ones you find are kept for the Museum.
--
-- The stories live in dg_stories (public content, seeded below by scripts/dev/gen-dungeon-migration.mjs from
-- src/features/arcade/dungeon/stories/*.json). All dice, hearts, items and endings are decided here.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg'));

create or replace function public.arcade_game_count()
returns integer
language sql
immutable
set search_path = ''
as $$ select 30 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.dg_stories (
  key     text primary key,
  title   text not null,
  blurb   text not null,
  minutes integer not null,
  sort    integer not null default 0,
  data    jsonb not null
);
alter table public.dg_stories enable row level security;
revoke all on public.dg_stories from public, anon, authenticated;
grant select on public.dg_stories to authenticated;
create policy dg_stories_select on public.dg_stories for select to authenticated using (true);

create table public.dg_endings (
  room_id  uuid not null references public.shared_rooms (id) on delete cascade,
  story    text not null,
  ending   text not null,
  kind     text not null,
  title    text not null,
  found_at timestamptz not null default now(),
  primary key (room_id, story, ending)
);
alter table public.dg_endings enable row level security;
revoke all on public.dg_endings from public, anon, authenticated;
grant select on public.dg_endings to authenticated;
create policy dg_endings_select on public.dg_endings for select to authenticated using (public.is_room_member(room_id));

-- Secret votes. No client access at all.
create table public.dg_votes (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  user_id  uuid not null,
  choice   text not null,
  primary key (match_id, user_id)
);
alter table public.dg_votes enable row level security;
revoke all on public.dg_votes from public, anon, authenticated;

-- @stories-begin
insert into public.dg_stories (key, title, blurb, minutes, sort, data) values ('karrow-deep', 'The Lantern of Karrow Deep', 'A grey fog eats the village of Karrow every dusk. Somewhere in the flooded dungeon under the old chapel, the Sun Lantern has gone dark.', 18, 0, $j${"key":"karrow-deep","title":"The Lantern of Karrow Deep","blurb":"A grey fog eats the village of Karrow every dusk. Somewhere in the flooded dungeon under the old chapel, the Sun Lantern has gone dark.","minutes":18,"art":"village","start":"gate","defeat":"drown","scenes":{"gate":{"title":"The Gate of Karrow","art":"village","text":["Dusk. Grey fog slides between the cottages like a slow tide, and every lit window you pass goes dim. An old lamp-keeper waits at the gate with a flask in one hand and a face that has forgotten how to smile.","\"The Sun Lantern kept the fog away for three hundred years,\" she says. \"Last winter it went out. Now the fog takes a little more each night. Names. Songs. Last week, my husband's face. Please. Go down into Karrow Deep and light it again.\""],"choices":[{"id":"oil","text":"Take her flask of lantern oil and go.","to":"chapel","fx":{"give":["oil"]}},{"id":"ask","text":"Ask her what the fog really is.","to":"fogtalk"},{"id":"sneak","text":"Slip into her cottage while she talks and look for clues. (Wits)","need":{"class":"rogue"},"check":{"stat":"wits","dc":10,"pass":{"to":"cottage"},"fail":{"to":"chapel","fx":{"hp":-1}}}}]},"fogtalk":{"title":"What the Fog Remembers","art":"village","text":["She hesitates. \"The old songs say the lantern did not make light from oil. It burned something else. Something that has to go somewhere now that the flame is gone.\"","She presses the flask into your hands anyway. Behind her, the fog gathers at the edge of the lamplight, listening."],"choices":[{"id":"oil","text":"Take the oil and head for the old chapel.","to":"chapel","fx":{"give":["oil"]}},{"id":"read","text":"Reach into the fog and listen to it. (Magic)","need":{"class":"mage"},"check":{"stat":"magic","dc":11,"pass":{"to":"fogread","fx":{"set":["knows_grief"]}},"fail":{"to":"chapel","fx":{"hp":-1,"give":["oil"]}}}}]},"fogread":{"title":"A Voice in the Grey","art":"village","text":["The fog is not hungry. It is grieving. Under the cold you hear a thousand small sounds: a lullaby, a quarrel, a laugh cut short. It is all of it, still, waiting to be set down.","You pull your hand back, shaking. Whatever waits below, it needs mercy more than it needs a sword."],"choices":[{"id":"go","text":"Take the lamp-keeper's oil and go to the chapel.","to":"chapel","fx":{"give":["oil"]}}]},"cottage":{"title":"The Keeper's Cottage","art":"village","text":["Her cottage is full of drawings of the same man, again and again, each a little more wrong. On the table you find an iron key tagged Chapel, trapdoor, and a note in a steady hand: The fog is not a monster. It is what the Lantern was holding.","You pocket both, and the flask of oil by the door, before she turns round."],"fx":{"give":["key","oil"],"set":["knows_grief"]},"choices":[{"id":"go","text":"Hurry to the chapel.","to":"chapel"}]},"chapel":{"title":"The Ruined Chapel","art":"ruins","text":["The roof has fallen in and the fog fills the nave like milk. Behind the altar, an iron trapdoor lies chained shut. Cold air breathes out of its edges, smelling of wet stone and old candles."],"choices":[{"id":"key","text":"Unlock the chain with the iron key.","need":{"item":"key"},"to":"stairs"},{"id":"smash","text":"Break the chain with your weapon. (Might)","need":{"class":"knight"},"to":"stairs"},{"id":"heave","text":"Haul the trapdoor open by main strength. (Might)","check":{"stat":"might","dc":11,"pass":{"to":"stairs"},"fail":{"to":"stairs","fx":{"hp":-1}}}}]},"stairs":{"title":"Down the Spiral","art":"cave","mode":"lead","text":["A spiral stair, slick with damp, winds down into the dark. At the bottom the passage splits. To the left, water laps in a flooded corridor. To the right, something is humming, a dry, rattling song that carries no tune at all."],"choices":[{"id":"left","text":"Take the flooded corridor on the left.","to":"flood"},{"id":"right","text":"Follow the rattling song on the right.","to":"bonehall"}]},"flood":{"title":"The Drowned Corridor","art":"sea","text":["Black water fills the passage to the ceiling's edge. Far down it, a pale light moves, as slow and patient as a lantern carried by someone who has all the time there is."],"choices":[{"id":"swim","text":"Swim for it. (Might)","check":{"stat":"might","dc":12,"pass":{"to":"sunken"},"fail":{"to":"sunken","fx":{"hp":-1}}}},{"id":"part","text":"Command the water to fall back and make a dry path.","need":{"class":"mage"},"to":"sunken","fx":{"set":["calm_water"]}},{"id":"back","text":"Turn back and try the humming passage instead.","to":"bonehall"}]},"bonehall":{"title":"The Choir of Bones","art":"cave","text":["A hall of skeletons in rotted robes stands in rows, jaws clacking in a rhythm that is almost a hymn. They turn their empty faces toward you together. The nearest lifts a bony finger and points at the far door."],"choices":[{"id":"fight","text":"Cut your way through. (Might)","check":{"stat":"might","dc":13,"pass":{"to":"crypt"},"fail":{"to":"crypt","fx":{"hp":-2}}}},{"id":"sing","text":"Hum along and walk through the choir. (Charm)","check":{"stat":"charm","dc":10,"pass":{"to":"crypt","fx":{"set":["choir_friend"]}},"fail":{"to":"crypt","fx":{"hp":-1}}}},{"id":"lead","text":"Take up their song and lead the whole choir.","need":{"class":"bard"},"to":"crypt","fx":{"set":["choir_friend"]}}]},"sunken":{"title":"The Sunken Library","art":"ruins","text":["You surface in a vaulted library, half drowned, its shelves furred with green. On a reading desk above the waterline lies a warden's journal. By the far wall hangs a pale, flickering shape: a small boy, translucent, who beckons and then ducks behind a shelf."],"choices":[{"id":"journal","text":"Read the warden's journal. (Wits)","check":{"stat":"wits","dc":10,"pass":{"to":"journal"},"fail":{"to":"ghostboy","fx":{"hp":-1}}}},{"id":"boy","text":"Follow the little ghost.","to":"ghostboy"}]},"journal":{"title":"The Warden's Journal","art":"ruins","text":["The last page is dated three hundred years ago. The first Warden writes that the Lantern burns the grief of Karrow, every sorrow the village could not carry. \"It does not destroy it,\" he writes. \"It holds it. Someday someone must set it down, or the Lantern will break.\"","Below, in a different hand, one line: Do not let them sell it."],"fx":{"set":["knows_truth"]},"choices":[{"id":"boy","text":"A small shape peers round the shelf. Follow it.","to":"ghostboy"}]},"ghostboy":{"title":"Pip","art":"ruins","text":["The ghost boy's name is Pip. He cannot say much, but he points: to a carved door behind the shelves, then to his own chest, then to a tiny pair of wooden boots on the floor. He drowned down here a long time ago, and somebody never came back for him.","He takes your hand. It is like holding a cold breath."],"choices":[{"id":"boots","text":"Pick up the boots and put them in your pack for him.","to":"crypt","fx":{"set":["pip_friend"],"give":["boots"]}},{"id":"door","text":"Thank him gently and slip through the carved door.","to":"crypt"}]},"crypt":{"title":"The Wardens' Crypt","art":"cave","text":["Stone coffins line the walls, each carved with a lantern. Fresh boot prints cross the dust, and there are voices ahead, arguing, with the clink of steel. Someone else is down here. You are not the first to come for the Lantern."],"choices":[{"id":"camp","text":"Rest a moment in the crypt first.","to":"camp"},{"id":"on","text":"Press on toward the voices.","to":"rivals"}]},"camp":{"title":"A Moment's Rest","art":"cave","text":["You sit among the dead and let your heartbeat slow. Whatever the fog is, it is quiet here. You tie a bandage, share a heel of bread, and listen to the dripping dark. A little strength comes back."],"fx":{"hp":1},"choices":[{"id":"on","text":"Stand and go on.","to":"rivals"}]},"rivals":{"title":"The Ashen Hands","art":"cave","text":["Four armed thieves in ash-grey cloaks crowd the passage to the Warden's door. Their leader, a woman called Sable, a scar through one eyebrow, turns with a smile like a drawn knife.","\"Two more treasure hunters. Lovely. The Lantern's worth a duke's ransom, and I need hands that don't flinch. Work with me, and you get a fair cut. Get in my way, and I get a dozen ways to be rid of you.\""],"choices":[{"id":"deal","text":"Take her deal and walk on with her crew.","to":"rivals_deal","fx":{"set":["sable_deal"]}},{"id":"fight","text":"Refuse and fight. (Might)","check":{"stat":"might","dc":14,"pass":{"to":"warden","fx":{"set":["sable_beaten"]}},"fail":{"to":"warden","fx":{"hp":-2}}}},{"id":"talk","text":"Tell her what the Lantern really holds. (Charm)","check":{"stat":"charm","dc":13,"aid":"boots","pass":{"to":"warden","fx":{"set":["sable_shaken"]}},"fail":{"to":"rivals_deal","fx":{"set":["sable_deal"]}}}},{"id":"slip","text":"Slip past in the shadows while they argue. (Wits)","need":{"class":"rogue"},"check":{"stat":"wits","dc":12,"pass":{"to":"warden"},"fail":{"to":"warden","fx":{"hp":-1}}}}]},"rivals_deal":{"title":"A Fair Cut","art":"cave","text":["Sable claps your shoulder, a little too hard. \"Wise. Stay close, do what I say, and keep your hands where I can see them.\" The Ashen Hands fall in around you, and you walk toward the Warden's door with a knife at your back that nobody has quite mentioned."],"choices":[{"id":"on","text":"Walk on.","to":"warden"}]},"warden":{"title":"The Drowned Warden","art":"cave","text":["The door opens on a hall of black water. Standing in it, tall as a doorway, is the last Warden: a suit of rusted armour wrapped in weed, a lantern-shaped hole where his heart should be. He raises a pitted sword.","\"Three hundred years I have kept this place,\" he says, in a voice like water in a well. \"None take the Lantern. None.\""],"choices":[{"id":"fight","text":"Draw steel and fight him. (Might)","check":{"stat":"might","dc":14,"pass":{"to":"warden_down"},"fail":{"to":"warden_down","fx":{"hp":-2}}}},{"id":"truth","text":"Tell him you know what the Lantern holds, and that you mean to set it down.","need":{"flag":"knows_truth"},"to":"warden_talk"},{"id":"grief","text":"Tell him the fog is grieving, and that you came to help.","need":{"flag":"knows_grief"},"to":"warden_talk"},{"id":"boots","text":"Show him the little boots and ask for Pip's sake to let you pass.","need":{"item":"boots"},"to":"warden_talk"},{"id":"charm","text":"Bow, and ask him humbly to let you by. (Charm)","check":{"stat":"charm","dc":14,"pass":{"to":"warden_talk"},"fail":{"to":"warden_down","fx":{"hp":-2}}}}]},"warden_talk":{"title":"The Warden Lowers His Sword","art":"cave","text":["The old armour goes still. Water runs from its joints like slow tears. \"Someone remembers,\" he says. \"The boy was mine to keep, you know. I could not carry him up. I could not put the Lantern down. I was only ever so tired.\"","He steps aside. Behind him, the chamber glows a faint, sorry grey."],"fx":{"set":["warden_peace"]},"choices":[{"id":"on","text":"Walk into the Lantern chamber.","to":"chamber"}]},"warden_down":{"title":"The Warden Falls","art":"cave","text":["He goes down in a clatter of old iron and does not rise. For a heartbeat the water in the hall turns perfectly still. Then, somewhere above you, a tiny voice you almost know whispers, Why? and the fog on the stairs thickens.","The way to the chamber is open."],"fx":{"set":["warden_slain"]},"choices":[{"id":"on","text":"Go on, shaken, into the Lantern chamber.","to":"chamber"}]},"chamber":{"title":"The Lantern","art":"night","text":["On a stone plinth in the centre of a round, silent room stands the Sun Lantern: a cage of old gold, dark and cold, and inside it something grey that moves like smoke. All of Karrow's grief, folded small. You can hear it, faint and many-voiced.","Everything you have done tonight has led to this. Light it, seal it away, or take it."],"choices":[{"id":"light","text":"Pour in the lamp-keeper's oil and try to relight it.","need":{"item":"oil"},"to":"light_route"},{"id":"seal","text":"Seal the grief back into the deep with the old rite. (Magic)","check":{"stat":"magic","dc":11,"pass":{"to":"seal"},"fail":{"to":"seal","fx":{"hp":-1}}}},{"id":"sell","text":"Hand it to Sable and take your cut.","need":{"flag":"sable_deal"},"to":"sell"},{"id":"walk","text":"Turn away and leave it. This is not yours to decide.","to":"end_stay"}]},"light_route":{"route":[{"if":{"flags":["pip_friend","knows_truth"]},"to":"end_light"},{"if":{"flag":"warden_peace"},"to":"end_light"},{"to":"relight"}]},"relight":{"title":"The Flame That Will Not Catch","art":"night","text":["The oil pools in the cage, but the flame catches and gutters again and again. The grey inside the Lantern pushes against the gold, and you feel it all at once, every sorrow the village never set down, pressing on your chest.","It needs more than oil. It needs someone willing to let it out."],"choices":[{"id":"open","text":"Open the cage and let the grief go. (Magic)","check":{"stat":"magic","dc":13,"pass":{"to":"end_light"},"fail":{"to":"end_stay","fx":{"hp":-1}}}},{"id":"give","text":"Give up and seal it back instead.","to":"seal"}]},"seal":{"title":"The Old Rite","art":"night","text":["You say the words from the Warden's journal, or the words as near as you can guess. Stone grinds. The plinth sinks, and the Lantern goes with it, down and down into the deep, dark water. The grey goes with it, quiet, as if relieved."],"choices":[{"id":"up","text":"Climb back to the surface.","to":"end_stay"}]},"sell":{"title":"The Price","art":"cave","text":["Sable weighs the Lantern in her hands and grins like a winter moon. \"Pleasure doing business.\" She tosses you a purse. It is heavy. The Ashen Hands vanish up the stairs. Behind you the grey inside the cage turns, slowly, to look at you."],"choices":[{"id":"up","text":"Follow them up, and do not look back.","to":"end_sold"}]},"end_light":{"title":"The Sun Lantern Burns","end":{"kind":"good","title":"The Sun Lantern Burns"},"art":"village","text":["The grey rises out of the cage like a flock of birds, and for one long moment every grief of Karrow is simply allowed to exist. Then, one by one, they go: up the stair, through the chapel roof, into the open sky. The Lantern catches, clean and gold.","At dawn, the fog is gone. The lamp-keeper opens her door and a small voice in her memory says her husband's name, and she weeps and laughs and cannot stop. Far below, the ghost of a small boy finally puts on his boots. You did what the Warden never could. You set it down."]},"end_stay":{"title":"The Quiet Deep","end":{"kind":"bittersweet","title":"The Quiet Deep"},"art":"village","text":["The Lantern lies dark in its deep, and the fog does not rise again. But nor does the old light. Karrow learns to live with long dusks and lamp-lit windows, and with the things the fog took, which do not come back.","The keeper presses your hands and says it is enough. It is not what the old songs promised. But the village is alive, and the dark is only dark, and you carry the weight of it home between you."]},"end_sold":{"title":"A Fair Cut","end":{"kind":"bad","title":"A Fair Cut"},"art":"night","text":["The Ashen Hands sell the Lantern to a duke who does not ask what the grey smoke inside is. In a week, the fog takes Karrow entirely, and then the road, and then the next town. You have gold. You cannot remember, quite, what it was for.","Somewhere, a tiny voice you almost know says Why? And the fog keeps on."]},"drown":{"title":"Under the Black Water","end":{"kind":"bad","title":"Under the Black Water"},"art":"sea","text":["Your strength gives out, and the dark water closes over your head, soft as a blanket. Karrow Deep keeps what it takes. Above you, up in the fog, the lamp-keeper waits at her gate with her lantern lit, and nobody comes."]}}}$j$::jsonb)
  on conflict (key) do update set title = excluded.title, blurb = excluded.blurb, minutes = excluded.minutes, sort = excluded.sort, data = excluded.data;
insert into public.dg_stories (key, title, blurb, minutes, sort, data) values ('ash-pass', 'The Ash Pass', 'Two valleys are one rumour away from war, and both swear the dragon Vesk hoards their stolen Truce Stone. You are the queen''s envoys. Climb the pass and ask her yourselves.', 18, 1, $j${"key":"ash-pass","title":"The Ash Pass","blurb":"Two valleys are one rumour away from war, and both swear the dragon Vesk hoards their stolen Truce Stone. You are the queen's envoys. Climb the pass and ask her yourselves.","minutes":18,"art":"mountain","start":"hall","defeat":"burned","scenes":{"hall":{"title":"The Queen's Hall","art":"castle","text":["Queen Alder of Highmere looks tired enough to sleep standing. On the map table, red pins crowd the border with Dunrow. \"At midsummer, my generals march. Dunrow says we stole the Truce Stone from them. We say they stole it from us. Both say the dragon Vesk keeps it on her hoard.\"","\"Go up the Ash Pass. Speak to her. If there is any way to this without a war, find it. I can give you a letter under my seal and nothing else.\""],"choices":[{"id":"letter","text":"Take the Queen's sealed letter and set out.","to":"road","fx":{"give":["letter"]}},{"id":"spy","text":"Ask her spymaster what is really known about the dragon.","to":"spy"},{"id":"song","text":"Offer the court a ballad about the Truce Stone's history. Perhaps it holds a clue.","need":{"class":"bard"},"to":"ballad"}]},"spy":{"title":"The Spymaster's Whisper","art":"castle","text":["The spymaster pulls a scrap from his sleeve. \"Our scouts say Vesk has not left her cave in fifty years. Herders on the pass say the mountain smells of warm stone at night, and that she sings. Dragons do not sing. And the hoard? Nobody who has seen it has come down to tell us what is in it.\""],"fx":{"set":["knows_song"]},"choices":[{"id":"go","text":"Take the letter and go.","to":"road","fx":{"give":["letter"]}}]},"ballad":{"title":"The Ballad of the Warm Stone","art":"castle","text":["As you sing, an old harper in the corner stops her tuning. \"That verse is wrong,\" she says. \"My grandmother sang it: the stone is no treasure, it is a hearth. It was never taken to be sold. It was taken from someone who needed it.\"","The Queen looks up. Nobody speaks. You file the line away."],"fx":{"set":["knows_hearth"],"give":["letter"]},"choices":[{"id":"go","text":"Set out for the Pass.","to":"road"}]},"road":{"title":"The Foot of the Pass","art":"mountain","mode":"lead","text":["The road forks at a weathered signpost where the pines give way to bare rock. The left path is the old trade bridge, fast but guarded. The right winds through the forest to a hermit's monastery, slower, and out of the wind."],"choices":[{"id":"bridge","text":"Cross by the old trade bridge.","to":"bridge"},{"id":"forest","text":"Take the forest trail to the monastery.","to":"monastery"}]},"bridge":{"title":"The Toll Troll","art":"mountain","text":["A bridge of rope and rotten planks, and under it, climbing up with a groan, a troll the size of a haystack, wearing a toll collector's hat that is three sizes too small. \"One gold or one riddle,\" he rumbles. \"I like riddles. I have not had a good one in a hundred years.\""],"choices":[{"id":"riddle","text":"Answer his riddle. (Wits)","check":{"stat":"wits","dc":11,"pass":{"to":"bridge_ok"},"fail":{"to":"bridge_ok","fx":{"hp":-1}}}},{"id":"fight","text":"Knock him off the bridge. (Might)","check":{"stat":"might","dc":12,"pass":{"to":"bridge_ok"},"fail":{"to":"bridge_ok","fx":{"hp":-2}}}},{"id":"song","text":"Sing the troll a song to earn passage.","need":{"class":"bard"},"to":"bridge_ok"}]},"bridge_ok":{"title":"Across","art":"mountain","text":["The bridge sways and swings and holds. On the far side, snow begins in earnest, and the road bends toward a pass the colour of old coals. Behind you the troll waves a hand the size of a cartwheel."],"choices":[{"id":"up","text":"Climb on.","to":"avalanche"}]},"monastery":{"title":"The Hermit of the Pass","art":"ruins","text":["A small stone chapel, snow on its roof, a candle in every window. Brother Wick, who is perhaps ninety and perhaps a hundred and thirty, brings you soup and does not ask who you are. \"You are going to Vesk,\" he says. \"I can tell by the boots.\"","\"She does not hoard. She keeps vigil. Take this: an ember charm. It will keep the fire off you, once, if you are brave when you hold it.\""],"fx":{"give":["charm"],"set":["knows_vigil"],"hp":1},"choices":[{"id":"on","text":"Thank him and climb.","to":"avalanche"}]},"avalanche":{"title":"The Rumbling Slope","art":"mountain","text":["A crack like a cannon, and the slope above begins to move. A wall of snow and splintered rock comes down toward the narrow ledge where you stand. There is no time to argue; there is only time to choose."],"choices":[{"id":"dash","text":"Run for the rock overhang. (Wits)","check":{"stat":"wits","dc":12,"pass":{"to":"ridge"},"fail":{"to":"ridge","fx":{"hp":-2}}}},{"id":"hold","text":"Brace a shield of will and stone above you both. (Magic)","check":{"stat":"magic","dc":12,"pass":{"to":"ridge"},"fail":{"to":"ridge","fx":{"hp":-1}}}},{"id":"dig","text":"Throw yourselves flat and dig in.","to":"ridge","fx":{"hp":-1}}]},"ridge":{"title":"The High Ridge","art":"mountain","text":["Above the clouds, the world is very quiet. The cave of Vesk gapes ahead, a mouth of black rock rimmed with old soot. But smoke rises from the ridge to your left, and a banner of Dunrow flies from a tent: a company of soldiers, camped at the dragon's door."],"choices":[{"id":"camp","text":"Rest a while in a hollow out of sight.","to":"rest"},{"id":"harl","text":"Walk up to the Dunrow camp openly.","to":"harl"},{"id":"cave","text":"Go straight to the cave and skip the camp.","to":"slip"}]},"rest":{"title":"A Hollow in the Rock","art":"mountain","text":["You find a warm patch of ground, oddly warm, as if the mountain's heart is near. You sleep an hour. A sound drifts up in your dreams: a low, slow humming, like a kettle on a faraway stove."],"fx":{"hp":1},"choices":[{"id":"on","text":"Wake and go on.","to":"ridge2"}]},"ridge2":{"title":"The Dunrow Camp","art":"mountain","text":["The camp's banner snaps in the wind. Dunrow soldiers sharpen spears around a fire. At the largest tent a tall woman in a captain's cloak watches you come, hand on her sword hilt."],"choices":[{"id":"harl","text":"Greet her.","to":"harl"},{"id":"slip","text":"Avoid the camp and go straight on.","to":"slip"}]},"harl":{"title":"Captain Harl","art":"mountain","text":["\"Highmere envoys,\" Captain Harl says, reading your cloaks. \"Come to talk, or to steal the Stone before we do? Never mind. I'm done with talking. The dragon is old and the Stone is ours. By dawn, she will be dead and I will carry that Stone home.\"","Her soldiers rise, quiet and ready."],"choices":[{"id":"letter","text":"Show her the Queen's letter and ask for a day's grace.","need":{"item":"letter"},"check":{"stat":"charm","dc":12,"pass":{"to":"harl_wait","fx":{"set":["harl_waits"]}},"fail":{"to":"harl_fight","fx":{"hp":-1}}}},{"id":"vigil","text":"Tell her the dragon keeps vigil, not a hoard. (Charm)","need":{"flag":"knows_vigil"},"check":{"stat":"charm","dc":11,"pass":{"to":"harl_wait","fx":{"set":["harl_waits"]}},"fail":{"to":"harl_fight","fx":{"hp":-1}}}},{"id":"fight","text":"Stop her by force. (Might)","check":{"stat":"might","dc":14,"pass":{"to":"harl_beaten"},"fail":{"to":"harl_fight","fx":{"hp":-2}}}},{"id":"join","text":"Join her. A dead dragon means a settled Stone.","to":"harl_join","fx":{"set":["with_harl"]}}]},"harl_wait":{"title":"A Day's Grace","art":"mountain","text":["Harl studies you a long moment. \"A day,\" she says finally. \"If you are not out of that cave by nightfall, we are coming in. Go.\" Her soldiers lower their spears, but they do not sit."],"choices":[{"id":"cave","text":"Go to the cave.","to":"slip"}]},"harl_fight":{"title":"Spears and Sparks","art":"mountain","text":["It is a short, ugly scuffle on a cold ridge. Someone shouts that you are traitors, and someone else that you are spies, and in the confusion you break through to the cave mouth while the soldiers recover. Harl's voice follows you in. \"Then we go in together, whether you like it or not.\""],"fx":{"set":["harl_hostile"]},"choices":[{"id":"in","text":"Run into the cave.","to":"slip"}]},"harl_beaten":{"title":"Harl Yields","art":"mountain","text":["Harl goes down hard, spits snow, and laughs. \"Well. I did not expect that.\" She stays on one knee. \"I'll hold my people until dusk. After that I will not stop you from hurting me twice.\""],"fx":{"set":["harl_waits"]},"choices":[{"id":"cave","text":"Go to the cave.","to":"slip"}]},"harl_join":{"title":"Marching With Dunrow","art":"mountain","text":["You fall in with the soldiers, spears at your shoulder, and march up to the cave mouth together. Nobody talks. You are not sure, afterwards, why you did this."],"choices":[{"id":"in","text":"Step into the dark.","to":"slip"}]},"slip":{"title":"The Mouth of the Cave","art":"cave","text":["Heat rolls out of the cave. Inside, a great hall of glassy black rock glitters with a hundred smoked-glass shards, the melted remains of fires from long ago. And in the dark at the far end, a heartbeat the size of a drum, slow and calm, and the faint, strange sound of humming."],"choices":[{"id":"in","text":"Walk in openly.","to":"vesk"},{"id":"sneak","text":"Creep along the wall, looking for the Stone. (Wits)","need":{"class":"rogue"},"check":{"stat":"wits","dc":12,"pass":{"to":"nest_peek","fx":{"set":["saw_nest"]}},"fail":{"to":"vesk","fx":{"hp":-1}}}}]},"nest_peek":{"title":"The Hoard","art":"cave","text":["There is no gold. No jewels, no cursed swords. In a ring of warmed stones sits a single pale egg the size of a cartwheel, wrapped in a knitted blanket. Beside it sits a heap of warm black rocks, and in the middle, glowing faintly red, the Truce Stone: a smooth round hearthstone, wrapped in ash.","A vast shadow stirs. Two golden eyes open in the dark."],"choices":[{"id":"stay","text":"Stand still and let her see you.","to":"vesk"}]},"vesk":{"title":"Vesk","art":"cave","text":["Vesk uncoils from the shadows like a river of black iron. Her scales are scorched grey at the edges with age and her left wing trails a little. She does not roar. She looks at you for a long moment, and the room fills with heat and the smell of warm bread.","\"Little ones,\" she says, in a voice like deep coals. \"You are not the first. You will not be the last. Tell me what you want, before I decide what to do with you.\""],"choices":[{"id":"ask","text":"Tell her the valleys are on the brink of war over the Truce Stone, and ask for the truth.","to":"vesk_talk"},{"id":"heat","text":"Hold the ember charm out in front of you and face her without flinching.","need":{"item":"charm"},"to":"vesk_charm"},{"id":"fight","text":"Attack. This ends here. (Might)","check":{"stat":"might","dc":16,"pass":{"to":"vesk_slain"},"fail":{"to":"vesk_fire","fx":{"hp":-3}}}},{"id":"lullaby","text":"Sing the lullaby you heard on the wind.","need":{"class":"bard"},"to":"vesk_talk","fx":{"set":["sang_lullaby"]}}]},"vesk_charm":{"title":"The Ember Charm","art":"cave","text":["The charm in your fist warms until it almost burns. Vesk's eyes narrow, and a little gold comes into them. \"Wick's charm,\" she murmurs. \"He still climbs these slopes in his dreams. Very well. I will hear you.\""],"fx":{"set":["vesk_trusts"]},"choices":[{"id":"ask","text":"Tell her why you came.","to":"vesk_talk"}]},"vesk_fire":{"title":"Dragonfire","art":"cave","text":["A wall of orange light fills the world and you throw yourselves aside. The charm, or luck, or fear, keeps you alive. Vesk rears up, wings half-spread, and for a moment you see in her eyes only grief, and then the fire is there again."],"choices":[{"id":"mercy","text":"Drop your weapons and plead.","to":"vesk_talk"},{"id":"again","text":"Strike again. (Might)","check":{"stat":"might","dc":16,"pass":{"to":"vesk_slain"},"fail":{"to":"burned"}}}]},"vesk_talk":{"title":"The Truth of the Stone","art":"cave","text":["She listens without moving. When you are done, she lies down slowly, the great head lowering until she is eye to eye with you. \"Three hundred winters ago, my mate died keeping this mountain warm. Before he died, he gave me an egg, and the Stone to keep it warm. Men from both valleys came up one night and took it. Then, afraid, they left it in the snow. I found it. It has been cooling ever since.\"","\"I cannot leave the egg to take the Stone back from your kings. And I cannot keep it warm without the Stone. For three hundred years, I have kept this vigil with my own heat, and I am tired.\""],"fx":{"set":["knows_egg"]},"choices":[{"id":"stone","text":"Offer to carry the Stone to the nest, and warm the egg together.","to":"nest"},{"id":"harl","text":"Tell her that soldiers of Dunrow wait outside, and plead for her help.","to":"treaty_route"},{"id":"egg","text":"Ask to look at the egg, and, quietly, to take it. A dragon's egg would end the war.","to":"greed"}]},"nest":{"title":"The Warm Stone","art":"cave","text":["You lift the Truce Stone. It is the weight of a loaf of bread, and it glows in your hands like a small red sun. You set it in the ring of rocks beside the egg, and wrap the blanket round them both. The egg shivers. Somewhere inside it, something taps three times."],"fx":{"set":["egg_warm"]},"choices":[{"id":"wait","text":"Wait beside her through the night.","to":"treaty_route"}]},"treaty_route":{"route":[{"if":{"flags":["egg_warm","harl_waits"]},"to":"end_peace"},{"if":{"flag":"egg_warm"},"to":"dusk"},{"if":{"flag":"harl_hostile"},"to":"battle"},{"to":"dusk"}]},"dusk":{"title":"Dusk on the Ridge","art":"mountain","text":["Captain Harl's soldiers have formed up at the mouth of the cave. Their spears glitter red in the sinking sun. You step out between them and the dragon, hands raised, and you will have to find something to say to a hundred armed people who have had the same rumour all their lives."],"choices":[{"id":"truth","text":"Tell them the truth: there is no hoard, only an egg that needs the Stone. (Charm)","check":{"stat":"charm","dc":12,"aid":"letter","pass":{"to":"end_peace"},"fail":{"to":"battle","fx":{"hp":-1}}}},{"id":"stand","text":"Say nothing, stand your ground, and let Vesk speak for herself.","need":{"flag":"vesk_trusts"},"to":"end_peace"},{"id":"fight","text":"Prepare to defend the nest.","to":"battle"}]},"battle":{"title":"The Battle at the Cave Mouth","art":"mountain","text":["Spears. Fire. Shouting. A wing of black iron sweeps the ridge, and men scatter. You fight to keep the soldiers from the nest, and the nest from burning, and the dragon from killing anyone. It is the worst hour of your lives."],"choices":[{"id":"hold","text":"Stand between them and end it. (Might)","check":{"stat":"might","dc":14,"pass":{"to":"end_toll"},"fail":{"to":"burned"}}},{"id":"plead","text":"Throw yourselves at Vesk's feet and beg her to stop. (Spirit)","check":{"stat":"charm","dc":13,"pass":{"to":"end_peace"},"fail":{"to":"end_toll","fx":{"hp":-2}}}}]},"greed":{"title":"The Egg","art":"cave","text":["She lets you look, because she is old and lonely and has forgotten how not to trust. You study the egg, and you study the Stone, and you think about the war that would stop if you walked out with one of them in your arms. Vesk is watching you. She has already guessed.","\"Ah,\" she says, very softly."],"choices":[{"id":"grab","text":"Take the Stone and run. (Wits)","check":{"stat":"wits","dc":14,"pass":{"to":"end_theft"},"fail":{"to":"vesk_fire","fx":{"hp":-2}}}},{"id":"shame","text":"Put it down. You cannot do this. Tell her you are sorry.","to":"nest"}]},"vesk_slain":{"title":"The Last Blow","art":"cave","text":["She is vast, and old, and tired of grief, and she goes down at last in a long slow sigh of warm air. Her golden eyes dim. The egg, in its ring of stones, goes very quiet. There is no cheering."],"choices":[{"id":"stone","text":"Pick up the Truce Stone and leave.","to":"end_war"}]},"end_peace":{"title":"The Hearth and the Hatching","end":{"kind":"good","title":"The Hearth and the Hatching"},"art":"mountain","text":["In the grey hour before dawn, the egg cracks. Out of it staggers something the size of a dog, golden-eyed, surprised, and furious. Vesk's roar of joy rolls down both valleys. Soldiers drop their spears. Harl takes off her helmet and cries into it.","Highmere and Dunrow sign a treaty at the foot of the Ash Pass, with the little dragon asleep in the Queen's lap. The Stone goes back to the nest, and every winter since, travellers on the pass leave a log at the cave mouth. Nobody ever called it a hoard again."]},"end_toll":{"title":"The Cost of the Ridge","end":{"kind":"bittersweet","title":"The Cost of the Ridge"},"art":"mountain","text":["It ends in smoke and ash and a lot of silence. Vesk lives, and so does the egg, but the ridge is burned and the soldiers who came up it are not all coming down. The valleys are sobered, and the treaty, when it comes, is signed by tired people who remember too much.","You carry two things home: the knowledge that the war is over, and the memory of what it cost to make it so."]},"end_war":{"title":"A Hollow Victory","end":{"kind":"bittersweet","title":"A Hollow Victory"},"art":"castle","text":["You carry the Truce Stone down the pass, and the valleys, sure the dragon is dead, put down their swords and fight over who gets to hold it. The treaty takes three years. Nobody hatches anything in the cave, and nobody ever finds the egg you left behind, going cold in its blanket.","You are heroes. Sometimes at night, you can hear a faint humming on the wind."]},"end_theft":{"title":"The Thief's Road","end":{"kind":"bad","title":"The Thief's Road"},"art":"night","text":["You run down the pass with the Stone burning your hands, and Vesk's cry follows you the whole long way, grief and fury and betrayal in one note. The Stone buys a throne for someone, and a war for everyone. The egg never hatches.","You are not sure which of the dragon's two cries is worse, the one on the mountain, or the quiet that follows."]},"burned":{"title":"Fire on the Ash Pass","end":{"kind":"bad","title":"Fire on the Ash Pass"},"art":"cave","text":["The fire takes you, and the pass keeps your names. Below, in the valleys, a war begins on schedule at midsummer, and nobody ever learns that the thing on the mountain was only a mother, still waiting for her child to be warm."]}}}$j$::jsonb)
  on conflict (key) do update set title = excluded.title, blurb = excluded.blurb, minutes = excluded.minutes, sort = excluded.sort, data = excluded.data;
insert into public.dg_stories (key, title, blurb, minutes, sort, data) values ('marrow-ship', 'The Ship Called Marrow', 'Your cog is lost in a storm, and a black ship with no lights drifts out of the fog to find you. Its crew has not spoken in a hundred years. Someone has to find out why.', 17, 2, $j${"key":"marrow-ship","title":"The Ship Called Marrow","blurb":"Your cog is lost in a storm, and a black ship with no lights drifts out of the fog to find you. Its crew has not spoken in a hundred years. Someone has to find out why.","minutes":17,"art":"sea","start":"lifeboat","defeat":"sunk","scenes":{"lifeboat":{"title":"The Last Lifeboat","art":"sea","text":["The storm took your ship an hour ago, and the sea has gone strangely flat. Fog presses down on the lifeboat like a lid. You are cold, wet, and drifting, and you have been counting the stars you cannot see.","Then a bell tolls, low and slow, somewhere in the white. A huge dark shape slides out of the fog: a three-masted ship with torn black sails and not a single lantern lit."],"choices":[{"id":"hail","text":"Shout up to the ship for help.","to":"hail"},{"id":"row","text":"Row away from it as hard as you can.","to":"hail_fail","fx":{"hp":-1}},{"id":"peer","text":"Hold up your hand and sense what is aboard. (Magic)","need":{"class":"mage"},"check":{"stat":"magic","dc":11,"pass":{"to":"hail","fx":{"set":["senses_dead"]}},"fail":{"to":"hail"}}}]},"hail":{"title":"The Rope Ladder","art":"sea","text":["Nobody answers your hail. But a rope ladder unrolls from the rail, slowly, as if by habit, and unrolls again, and again, patient as a tide. On the black hull, gilt letters you can barely read: MARROW."],"choices":[{"id":"climb","text":"Climb aboard.","to":"deck"}]},"hail_fail":{"title":"No Way Out","art":"sea","text":["The oars bite water that does not move, and your arms burn for it. However hard you row, the black hull stays exactly as close. A rope ladder drops quietly into the boat, as if it had been waiting, and the lifeboat bumps gently against the Marrow's side."],"choices":[{"id":"climb","text":"Fine. Climb aboard.","to":"deck"}]},"deck":{"title":"The Silent Deck","art":"sea","mode":"lead","text":["The deck is crowded with sailors, and every one is a ghost. They scrub, haul rope, mend sails, and turn their pale faces to you without a word, and go back to work. Not one makes a sound. A faint cold light seems to come out of the planks themselves.","A dim hatch leads below to the galley. A door under the quarterdeck is carved with a captain's crest. Both hum with a faint tune you almost know."],"choices":[{"id":"galley","text":"Go below to the galley.","to":"galley"},{"id":"cabin","text":"Try the captain's cabin.","to":"cabin"}]},"galley":{"title":"The Galley","art":"ruins","text":["The cook, a stout ghost in a stained apron, stirs a pot that has not held soup in a century. When you step close, his hand stops. He points to a shelf of oil flasks, then to the pot, then, helplessly, at his own mouth, and mimes the word help.","Pinned above the stove is a torn page: the night of the storm, the cook's own writing. They promised us safe harbour. Now none of us can leave."],"choices":[{"id":"oil","text":"Take a flask of lamp oil, and the page.","to":"deck2","fx":{"give":["oil"],"set":["knows_promise"]}},{"id":"cook","text":"Ask the cook to tell you more. (Charm)","check":{"stat":"charm","dc":11,"pass":{"to":"deck2","fx":{"give":["oil"],"set":["knows_promise","cook_trust"]}},"fail":{"to":"deck2","fx":{"give":["oil"]}}}}]},"cabin":{"title":"The Captain's Cabin","art":"ruins","text":["The cabin is warm, which is more than wrong. A huge table of charts. A bed unmade for a hundred years. On a lectern lies the Captain's log, open to a page headed in a hurried hand: The Bargain. Next to it, a thick ledger sealed with black wax, and a small brass key."],"choices":[{"id":"log","text":"Read the log. (Wits)","check":{"stat":"wits","dc":11,"pass":{"to":"deck2","fx":{"set":["knows_bargain"],"give":["key"]}},"fail":{"to":"deck2","fx":{"give":["key"]}}}},{"id":"pick","text":"Pick the ledger's lock and read what it holds.","need":{"class":"rogue"},"to":"deck2","fx":{"set":["knows_bargain","knows_promise"],"give":["key"]}}]},"deck2":{"title":"Bell at Midnight","art":"sea","mode":"lead","text":["The ship's bell tolls twice. Every ghost on deck stops, as if listening. Then the work begins again, slower, and one by one they all look down the long length of the ship toward the stern.","Two more places call to you: the cargo hold, where something knocks from beneath the planks, and the wheel, where a lone figure stands rigid, back to you, steering a ship that has no wind."],"choices":[{"id":"hold","text":"Go down to the cargo hold.","to":"hold"},{"id":"wheel","text":"Go up to the helmsman at the wheel.","to":"wheel"}]},"hold":{"title":"The Cargo Hold","art":"cave","text":["The hold smells of salt and old rope. At the back, among the crates, a small shrine of shells and wet stones. Seaweed coils in the shape of a woman's hand around a green glass token, and the whole place thrums as if something very large were listening.","A voice, wet and amused, curls out of the dark: \"Have you come to bargain, little ones?\""],"choices":[{"id":"token","text":"Take the sea-glass token from the shrine. (Wits)","check":{"stat":"wits","dc":12,"pass":{"to":"stern","fx":{"give":["token"]}},"fail":{"to":"stern","fx":{"hp":-2,"give":["token"]}}}},{"id":"speak","text":"Speak to the voice, and ask what the Bargain was. (Charm)","check":{"stat":"charm","dc":13,"pass":{"to":"stern","fx":{"give":["token"],"set":["knows_bargain"]}},"fail":{"to":"stern","fx":{"hp":-1}}}},{"id":"leave","text":"Say nothing, take nothing, and get out.","to":"stern"}]},"wheel":{"title":"The Helmsman","art":"sea","text":["The helmsman turns at last. It is a woman in a first mate's coat, her face weathered and fierce, with a rope-burn scar from throat to ear. She looks at you with the first living expression on the whole ship. \"Orla,\" she says, rusty as a hinge. \"First mate. I was the one who said no.\"","She presses a battered brass compass into your hand. \"It still points at the captain.\""],"fx":{"give":["compass"],"set":["orla_ally"]},"choices":[{"id":"on","text":"Follow the compass.","to":"stern"}]},"stern":{"title":"The Stern Cabin","art":"castle","text":["The compass needle spins, steadies, and points at the great doors of the stern. You open them to find a long, grand cabin lit by a hundred drowned candles. At the far end, in a throne carved of black ship's timber, sits Captain Dray, as solid as any living man, with the ledger open on his knee.","\"Guests,\" he says, with a smile that has been practised for a hundred years. \"Do sit. I am so very tired of talking to the dead.\""],"choices":[{"id":"talk","text":"Sit and hear him out.","to":"dray_talk"},{"id":"ledger","text":"Demand to see the ledger.","to":"dray_ledger"},{"id":"fight","text":"Draw steel. (Might)","check":{"stat":"might","dc":15,"pass":{"to":"dray_down"},"fail":{"to":"dray_down","fx":{"hp":-2}}}}]},"dray_talk":{"title":"The Captain's Story","art":"castle","text":["\"There was a storm,\" Dray says, \"and a hundred and one souls aboard, and I had a choice. I made a bargain with something that lives under the sea. Safe harbour for my ship, and in return, they would stay with me forever. Forever, you see, is a very long time to be loved. I did not think of that.\"","\"Orla found the ledger, and refused. I'm afraid I had her hanged.\" He looks at his hands. \"You could sign for them. Take their place. I would so love to be released.\""],"choices":[{"id":"ledger","text":"Ask to see the ledger.","to":"dray_ledger"},{"id":"sign","text":"Pick up the quill and consider signing.","to":"end_sign"},{"id":"orla","text":"Tell him Orla is standing behind you.","need":{"flag":"orla_ally"},"to":"orla_stands"}]},"dray_ledger":{"title":"The Ledger of Hands","art":"castle","text":["He passes it over, almost eagerly. The pages are written in a hundred different hands, the signatures of a crew who never signed anything, forged by someone who knew exactly what he was doing. The last line is blank. A quill lies beside it, slicked with something dark."],"choices":[{"id":"burn","text":"Pour the lamp oil on it and burn it.","need":{"item":"oil"},"to":"burn_route"},{"id":"token","text":"Press the sea-glass token to the page and break the bargain.","need":{"item":"token"},"to":"burn_route"},{"id":"song","text":"Sing the sailors' farewell, and give the crew back their voices.","need":{"class":"bard"},"to":"end_free"},{"id":"tear","text":"Rip it apart by hand. (Magic)","check":{"stat":"magic","dc":14,"pass":{"to":"end_free"},"fail":{"to":"dray_down","fx":{"hp":-2}}}}]},"burn_route":{"route":[{"if":{"flags":["knows_bargain","knows_promise"]},"to":"end_free"},{"if":{"flag":"orla_ally"},"to":"end_free"},{"to":"burn_fail"}]},"burn_fail":{"title":"The Ledger Refuses","art":"castle","text":["The oil catches, and the flames die at once, drowned by a sound like a deep cold laugh. The ledger lies unburned. Dray sighs. \"It will not take, you see, unless you know whose it is. Whose debt it truly is.\"","You hold the ledger, and a hundred faces look up at you out of the planks."],"choices":[{"id":"orla","text":"Call to Orla, and ask her what the truth is.","to":"orla_stands"},{"id":"rest","text":"Try again, with the quill, and write the captain's name in the last line. (Wits)","check":{"stat":"wits","dc":13,"pass":{"to":"end_free"},"fail":{"to":"dray_down","fx":{"hp":-1}}}}]},"orla_stands":{"title":"Orla Speaks","art":"castle","text":["Orla walks the length of the cabin in a slow, hard step, and stands in front of her captain. \"You owe us every year,\" she says. \"Not the sea. You.\" She takes the quill from his hand, and the whole room shivers like a struck bell.","\"Now,\" she says, to you. \"Choose what the ship is for.\""],"fx":{"set":["orla_speaks"]},"choices":[{"id":"free","text":"Burn the ledger and let them all go.","to":"end_free"},{"id":"helm","text":"Ask Orla and the crew to sail you home, and keep the Marrow as yours.","need":{"item":"compass"},"to":"end_helm"}]},"dray_down":{"title":"The Captain Falls","art":"castle","text":["Dray goes down in a rush of cold air and dies, if you can call it that, laughing. The candles gutter. The ledger skitters across the floor. The whole ship groans, as if it had been holding its breath for a century and did not know what to do with the next one."],"choices":[{"id":"ledger","text":"Reach for the ledger.","to":"dray_ledger"},{"id":"helm","text":"Take the wheel before the ship goes under.","need":{"item":"compass"},"to":"end_helm"}]},"end_free":{"title":"Dawn Over Quiet Water","end":{"kind":"good","title":"Dawn Over Quiet Water"},"art":"sea","text":["The ledger burns green and then gold, and from every plank and rope and rail a hundred pale shapes lift up into the dawn. The cook is weeping and laughing both. Orla stops, last of all, at the rail, and takes off her coat and folds it neatly on the deck. \"Thank you,\" she says, as plain as bread.","The Marrow sinks slow and gentle, like a long sigh out. You float in the lifeboat, and in the morning, a fishing boat finds you, singing. The fisherman says the sea has been unusually kind of late."]},"end_helm":{"title":"The Marrow Sails Again","end":{"kind":"bittersweet","title":"The Marrow Sails Again"},"art":"sea","text":["Orla at the wheel, you at the rail, and a hundred silent sailors, not free but no longer alone. The ledger is closed, not burned. The ship sails into a harbour you can name, under black sails, in broad daylight, and no one will ever quite believe you.","It is a strange life. The crew is loyal. The sea is kind. And in the long watch at night you wonder whether you have saved them, or kept them."]},"end_sign":{"title":"Fair Winds, Fair Price","end":{"kind":"bad","title":"Fair Winds, Fair Price"},"art":"night","text":["The quill is warm in your hand. You write your name, and the sea goes still, and the Captain laughs for the first time in a hundred years as he fades from his throne. The new crew is you.","The Marrow drifts out of the fog and finds the next lifeboat, and the next, and the next. You are so very tired of talking to the dead."]},"sunk":{"title":"Down With the Ship","end":{"kind":"bad","title":"Down With the Ship"},"art":"sea","text":["The cold takes you slowly, then all at once. The last thing you see is the black hull passing above, and a long line of pale faces looking down, patient, as if they had been waiting for exactly this. A rope ladder drops. It is much too late."]}}}$j$::jsonb)
  on conflict (key) do update set title = excluded.title, blurb = excluded.blurb, minutes = excluded.minutes, sort = excluded.sort, data = excluded.data;
-- @stories-end

-- Does a condition ({flag, flags, notflag, item, notitem, class}) hold for this state?
create or replace function public.dg_cond(c jsonb, s jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare f text;
begin
  if c is null then return true; end if;
  if c ? 'flag' and not (s -> 'flags') ? (c ->> 'flag') then return false; end if;
  if c ? 'notflag' and (s -> 'flags') ? (c ->> 'notflag') then return false; end if;
  if c ? 'item' and not (s -> 'items') ? (c ->> 'item') then return false; end if;
  if c ? 'notitem' and (s -> 'items') ? (c ->> 'notitem') then return false; end if;
  if c ? 'flags' then
    for f in select jsonb_array_elements_text(c -> 'flags') loop
      if not (s -> 'flags') ? f then return false; end if;
    end loop;
  end if;
  if c ? 'class' and not exists (select 1 from jsonb_each_text(s -> 'cls') e where e.value = c ->> 'class') then return false; end if;
  return true;
end;
$$;

create or replace function public.dg_fx(s jsonb, fx jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare x text;
begin
  if fx is null then return s; end if;
  if fx ? 'hp' then
    s := jsonb_set(s, '{hp}', to_jsonb(greatest(0, least((s ->> 'max')::int, (s ->> 'hp')::int + (fx ->> 'hp')::int))));
  end if;
  if fx ? 'give' then
    for x in select jsonb_array_elements_text(fx -> 'give') loop
      if not (s -> 'items') ? x then s := jsonb_set(s, '{items}', (s -> 'items') || to_jsonb(x)); end if;
    end loop;
  end if;
  if fx ? 'take' then
    for x in select jsonb_array_elements_text(fx -> 'take') loop
      s := jsonb_set(s, '{items}', coalesce((select jsonb_agg(i) from jsonb_array_elements_text(s -> 'items') i where i <> x), '[]'::jsonb));
    end loop;
  end if;
  if fx ? 'set' then
    for x in select jsonb_array_elements_text(fx -> 'set') loop
      if not (s -> 'flags') ? x then s := jsonb_set(s, '{flags}', (s -> 'flags') || to_jsonb(x)); end if;
    end loop;
  end if;
  return s;
end;
$$;

-- Walk into a scene: apply its effects, follow automatic routes, fall to the defeat scene at 0 hearts, stop at an ending.
create or replace function public.dg_enter(s jsonb, data jsonb, p_scene text)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_id text := p_scene;
  sc   jsonb;
  r    jsonb;
  v_to text;
  n    integer := 0;
begin
  loop
    n := n + 1;
    if n > 16 then raise exception 'story_loop' using errcode = 'P0001'; end if;
    sc := data -> 'scenes' -> v_id;
    if sc is null then raise exception 'bad_scene' using errcode = 'P0001'; end if;
    s := jsonb_set(s, '{scene}', to_jsonb(v_id));
    s := jsonb_set(s, '{path}', (s -> 'path') || to_jsonb(v_id));
    s := public.dg_fx(s, sc -> 'fx');
    if not sc ? 'end' and (s ->> 'hp')::int <= 0 then v_id := data ->> 'defeat'; continue; end if;
    if sc ? 'end' then
      return s || jsonb_build_object('phase', 'done', 'ending', v_id, 'voted', '{}'::jsonb);
    end if;
    if sc ? 'route' then
      v_to := null;
      for r in select jsonb_array_elements(sc -> 'route') loop
        if public.dg_cond(r -> 'if', s) then v_to := r ->> 'to'; exit; end if;
      end loop;
      if v_to is null then raise exception 'bad_route' using errcode = 'P0001'; end if;
      v_id := v_to;
      continue;
    end if;
    return jsonb_set(s, '{voted}', '{}'::jsonb);
  end loop;
end;
$$;

create or replace function public.dg_bonus(s jsonb, p_stat text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(max(case
    when e.value = 'knight' and p_stat = 'might' then 3 when e.value = 'knight' and p_stat = 'charm' then 1
    when e.value = 'rogue'  and p_stat = 'wits'  then 3 when e.value = 'rogue'  and p_stat = 'might' then 1
    when e.value = 'mage'   and p_stat = 'magic' then 3 when e.value = 'mage'   and p_stat = 'wits'  then 1
    when e.value = 'bard'   and p_stat = 'charm' then 3 when e.value = 'bard'   and p_stat = 'magic' then 1
    else 0 end), 0)
  from jsonb_each_text(s -> 'cls') e
$$;

-- Take a chosen option: roll its check if it has one, then walk to wherever it leads.
create or replace function public.dg_resolve(s jsonb, data jsonb, ch jsonb)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  k     jsonb := ch -> 'check';
  v_roll integer;
  v_bon  integer;
  v_tot  integer;
  v_ok   boolean;
  b      jsonb;
begin
  if k is null then
    s := public.dg_fx(s, ch -> 'fx');
    s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'move', 'text', ch ->> 'text'));
    return public.dg_enter(s, data, ch ->> 'to');
  end if;
  v_roll := 1 + floor(random() * 20)::int;
  v_bon := public.dg_bonus(s, k ->> 'stat') + case when k ? 'aid' and (s -> 'items') ? (k ->> 'aid') then 2 else 0 end;
  v_tot := v_roll + v_bon;
  v_ok := v_roll = 20 or (v_roll > 1 and v_tot >= (k ->> 'dc')::int);
  b := case when v_ok then k -> 'pass' else k -> 'fail' end;
  s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'check', 'text', ch ->> 'text', 'stat', k ->> 'stat', 'dc', (k ->> 'dc')::int,
                                                  'roll', v_roll, 'bonus', v_bon, 'total', v_tot, 'ok', v_ok));
  s := public.dg_fx(s, b -> 'fx');
  return public.dg_enter(s, data, b ->> 'to');
end;
$$;

create or replace function public.dg_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'dg', p_a, p_b, null,
          jsonb_build_object('phase', 'party', 'story', (select key from public.dg_stories order by sort, key limit 1),
                             'cls', '{}'::jsonb, 'scene', null, 'hp', 6, 'max', 6, 'items', '[]'::jsonb, 'flags', '[]'::jsonb,
                             'voted', '{}'::jsonb, 'lead', p_a, 'last', null, 'path', '[]'::jsonb, 'ending', null))
  returning id into v_id;
  return v_id;
end;
$$;

-- Used by the invite: the story picked on the lounge card.
create or replace function public.dg_set_story(p_match uuid, p_story text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.dg_stories where key = p_story) then return; end if;
  update public.game_matches set state = jsonb_set(state, '{story}', to_jsonb(p_story)), seq = seq + 1, updated_at = now()
   where id = p_match and game = 'dg' and status = 'active' and state ->> 'phase' = 'party';
end;
$$;

-- Pick your class. When you both have, the story begins.
create or replace function public.dg_class(p_match uuid, p_class text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'dg');
  v_me uuid := (select auth.uid());
  s jsonb := m.state;
  d jsonb;
begin
  if s ->> 'phase' <> 'party' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  if p_class not in ('knight', 'rogue', 'mage', 'bard') then raise exception 'bad_class' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_each_text(s -> 'cls') e where e.value = p_class and e.key <> v_me::text) then
    raise exception 'class_taken' using errcode = 'P0001';
  end if;
  s := jsonb_set(s, '{cls}', (s -> 'cls') || jsonb_build_object(v_me::text, p_class));
  if (s -> 'cls') ? m.player_a::text and (s -> 'cls') ? m.player_b::text then
    select data into d from public.dg_stories where key = s ->> 'story';
    s := s || jsonb_build_object('phase', 'play');
    s := public.dg_enter(s, d, d ->> 'start');
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

-- Choose an option in the current scene.
create or replace function public.dg_choose(p_match uuid, p_choice text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'dg');
  v_me uuid := (select auth.uid());
  s jsonb := m.state;
  d jsonb;
  sc jsonb;
  ch jsonb;
  v_n integer;
  v_other uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_ca text; v_cb text;
  v_ra integer; v_rb integer;
  v_tie jsonb;
  e jsonb;
begin
  if s ->> 'phase' <> 'play' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  select data into d from public.dg_stories where key = s ->> 'story';
  sc := d -> 'scenes' -> (s ->> 'scene');
  select c into ch from jsonb_array_elements(sc -> 'choices') c where c ->> 'id' = p_choice;
  if ch is null then raise exception 'bad_choice' using errcode = 'P0001'; end if;
  if not public.dg_cond(ch -> 'need', s) then raise exception 'locked' using errcode = 'P0001'; end if;
  select count(*) into v_n from jsonb_array_elements(sc -> 'choices') c where public.dg_cond(c -> 'need', s);

  if v_n = 1 and not ch ? 'check' then
    s := public.dg_resolve(s, d, ch);
  elsif sc ->> 'mode' = 'lead' then
    if (s ->> 'lead')::uuid <> v_me then raise exception 'not_your_call' using errcode = 'P0001'; end if;
    s := public.dg_resolve(s, d, ch);
    s := jsonb_set(s, '{lead}', to_jsonb(v_other));
  else
    insert into public.dg_votes (match_id, user_id, choice) values (p_match, v_me, p_choice)
      on conflict (match_id, user_id) do update set choice = excluded.choice;
    s := jsonb_set(s, '{voted}', (s -> 'voted') || jsonb_build_object(v_me::text, true));
    select choice into v_ca from public.dg_votes where match_id = p_match and user_id = m.player_a;
    select choice into v_cb from public.dg_votes where match_id = p_match and user_id = m.player_b;
    if v_ca is null or v_cb is null then
      perform public.gm_set(p_match, s);
      return;
    end if;
    if v_ca = v_cb then
      s := public.dg_resolve(s, d, ch);
      s := jsonb_set(s, '{last}', (s -> 'last') || jsonb_build_object('agreed', true));
    else
      loop
        v_ra := 1 + floor(random() * 20)::int;
        v_rb := 1 + floor(random() * 20)::int;
        exit when v_ra <> v_rb;
      end loop;
      select c into ch from jsonb_array_elements(sc -> 'choices') c where c ->> 'id' = case when v_ra > v_rb then v_ca else v_cb end;
      v_tie := jsonb_build_object('a', m.player_a, 'b', m.player_b, 'ca', v_ca, 'cb', v_cb, 'ra', v_ra, 'rb', v_rb,
        'ta', (select c ->> 'text' from jsonb_array_elements(sc -> 'choices') c where c ->> 'id' = v_ca),
        'tb', (select c ->> 'text' from jsonb_array_elements(sc -> 'choices') c where c ->> 'id' = v_cb));
      s := public.dg_resolve(s, d, ch);
      s := jsonb_set(s, '{last}', (s -> 'last') || jsonb_build_object('tie', v_tie));
    end if;
    delete from public.dg_votes where match_id = p_match;
  end if;

  if s ->> 'phase' = 'done' then
    e := d -> 'scenes' -> (s ->> 'ending') -> 'end';
    insert into public.dg_endings (room_id, story, ending, kind, title)
    values (m.room_id, s ->> 'story', s ->> 'ending', e ->> 'kind', e ->> 'title')
    on conflict do nothing;
    perform public.coop_finish(p_match, s, e ->> 'kind' <> 'bad');
  else
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, '''mp'', ''hu'')', '''mp'', ''hu'', ''dg'')');
  v_def := replace(v_def, 'if v_game = ''hu'' then return public.hu_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''hu'' then return public.hu_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''dg'' then return public.dg_create(r.room_id, r.from_user, v_uid); end if;');
  if position('dg_create' in v_def) = 0 or position('''dg'')' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

create or replace function public.game_accept_invite(p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game  text;
  v_mode  text;
  v_story text;
  v_id    uuid;
begin
  select payload ->> 'game', payload ->> 'mode', payload ->> 'story' into v_game, v_mode, v_story
    from public.requests where id = p_request;
  v_id := public.game_accept_invite_base(p_request);
  if v_game = 'pl' and v_mode = 'april' then
    perform public.pl_set_mode(v_id, 'april');
  elsif v_game = 'os' and v_mode = 'rival' then
    perform public.os_set_mode(v_id, 'rival');
  elsif v_game = 'dg' and v_story is not null then
    perform public.dg_set_story(v_id, v_story);
  end if;
  return v_id;
end;
$$;

revoke all on function public.dg_cond(jsonb, jsonb), public.dg_fx(jsonb, jsonb), public.dg_enter(jsonb, jsonb, text),
  public.dg_bonus(jsonb, text), public.dg_resolve(jsonb, jsonb, jsonb), public.dg_create(uuid, uuid, uuid),
  public.dg_set_story(uuid, text), public.game_accept_invite_base(uuid) from public, anon, authenticated;
revoke all on function public.dg_class(uuid, text), public.dg_choose(uuid, text), public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.dg_class(uuid, text), public.dg_choose(uuid, text), public.game_accept_invite(uuid) to authenticated;
