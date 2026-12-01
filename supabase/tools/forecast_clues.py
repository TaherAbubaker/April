#!/usr/bin/env python3
"""Generates the Forecast clue pool (the INSERT statements in migration 0027) and checks it.

Weather codes: S clear, C cloudy, R rain, T storm, N snow, F fog, W breeze, H heat, Z frost, B rainbow.
Each clue lists every weather it is true of ("fits"), generously. A round deals two clues whose fits overlap in exactly the
true weather, so neither player can solve it alone. Usage: python3 forecast_clues.py > out.sql
"""
import random, sys

CODE = {"S": "clear", "C": "cloudy", "R": "rain", "T": "storm", "N": "snow", "F": "fog", "W": "breeze", "H": "heat", "Z": "frost", "B": "rainbow"}

# kind, tier, text, fits, answer
CLUES = []
def add(kind, tier, text, fits, answer=None):
    CLUES.append((kind, tier, text, "".join(sorted(set(fits))), answer))

# ---- scenes -------------------------------------------------------------------------------------
for t, f in [
    ("The whole park is wearing sunglasses and hunting for shade.", "SH"),
    ("The school moves sports day indoors and the corridor smells of wet coats.", "RTN"),
    ("Someone hangs the washing out and it is dry before the kettle boils.", "SHW"),
    ("The ice-cream van is doing a roaring trade.", "SHB"),
    ("Everyone walks with one hand clamped on their hat.", "WT"),
    ("A cyclist wobbles, leaning hard into the air.", "WT"),
    ("Streetlights flicker on at lunchtime.", "TFRN"),
    ("A farmer grins: soft rain, then sunshine, the fields will love it.", "RB"),
    ("Frost sparkles on the car windows and you have to scrape them.", "ZN"),
    ("Cars crawl along with their lights on, the end of the street has vanished.", "FNT"),
    ("A picnic is spread out on the grass with nothing to worry about.", "SCHB"),
    ("Beach day: towels, a cool box and hardly a cloud.", "SH"),
    ("People jump over puddles and splash about.", "RTB"),
    ("The pond has a crust of ice and the pipes are frozen.", "ZN"),
    ("Kids pull on thick mittens and run out giddy.", "NZ"),
    ("A ferry is cancelled and the harbour is a washing machine.", "TW"),
    ("The football pitch is a lake and the match is off.", "RTN"),
    ("The bus driver goes slow and honks at every corner.", "FNT"),
    ("Nobody wants to stand near the tall tree in the field.", "T"),
    ("The market stalls tie everything down twice.", "WT"),
    ("The village fete is a success: bunting, lemonade, a perfect afternoon.", "SCBH"),
    ("The pool is packed and the lifeguard is reapplying sunscreen.", "SH"),
    ("A grandmother wraps a scarf round the dog.", "NZFC"),
    ("Everyone drives with the wipers going.", "RTN"),
    ("Kites crowd the sky above the dunes.", "WSC"),
    ("The air-conditioning shop sells out by noon.", "HT"),
    ("Nobody can sleep: the night is as warm as the day.", "HT"),
    ("The air is thick and sticky and a yellow haze hangs over the roofs.", "HTF"),
    ("Roads shimmer in the distance and a hot wind pushes the dust around.", "HWF"),
    ("Fans spin in every window and the street is empty at noon.", "HT"),
    ("The grass is turning to straw, the hosepipe ban starts tomorrow.", "HW"),
    ("Commuters shuffle on, collars up, breath steaming.", "NZFC"),
    ("A photographer rushes to the hill with a tripod and a huge grin.", "BN"),
    ("The airport delays flights because nobody can see the runway.", "FNT"),
    ("The gardener is happy, the lawn is drinking.", "RB"),
]:
    add("scene", 1, t, f)

# ---- senses -------------------------------------------------------------------------------------
for t, f in [
    ("You smell wet earth and the air feels heavy.", "RTBF"),
    ("Your breath makes little clouds in front of your face.", "NZFC"),
    ("The air is so still the flag hangs limp.", "SHCFZ"),
    ("You squint against a glaring sky.", "SHZ"),
    ("A low rumble rolls through the floor and the windows hum.", "TW"),
    ("Everything sounds muffled, as if the world is stuffed with cotton.", "NFZ"),
    ("Your hair whips across your face and your hat is long gone.", "WT"),
    ("Your shirt is soaked just from walking to the door.", "HS"),
    ("The pavement is sticky-warm under your sandals.", "SH"),
    ("The dry cold bites your cheeks and cracks your lips.", "ZNW"),
    ("You taste salt on the air and hear flags clapping.", "WT"),
    ("A steady drumming on the roof, soft and sleepy.", "RT"),
    ("Everything smells of woodsmoke and pine.", "ZNCF"),
    ("Sun on one cheek, drizzle on the other.", "BR"),
    ("Your shadow is crisp and black on the ground.", "SHZWB"),
    ("You cannot see your own feet in the milky air.", "FN"),
    ("The scent of cut grass and a gentle warmth.", "SCBW"),
    ("The hairs on your arms rise and the air feels electric.", "TZW"),
    ("Frozen puddles crunch under your boots.", "ZN"),
    ("The rain tastes warm on your tongue.", "RTB"),
    ("One huge drop hits your hand, then another.", "RT"),
    ("Colours look washed clean and the air smells brand new.", "RB"),
    ("Church bells sound strangely close.", "FNC"),
    ("A hot breath of air blows over you, like an oven door opened.", "HW"),
]:
    add("sense", 1, t, f)

# ---- critters -----------------------------------------------------------------------------------
for t, f in [
    ("The frogs are singing like crazy and worms crawl onto the path.", "RBT"),
    ("Birds huddle low on the wires, silent.", "TRC"),
    ("The cat curls up by the radiator, refusing to go out.", "RTNZ"),
    ("The dog pants in the shade, tongue out.", "HS"),
    ("Seagulls all face one way, feathers ruffled.", "WT"),
    ("Bees are busy in the flowers, buzzing everywhere.", "SHB"),
    ("The dog hides under the bed and shakes.", "TW"),
    ("Spiderwebs sparkle with tiny beads.", "FZB"),
    ("Ducks waddle about as if nothing is wrong.", "RBF"),
    ("Snails come out in dozens.", "RBF"),
    ("Birds fluff themselves to twice their size.", "ZNC"),
    ("Butterflies flutter across the lavender.", "SHB"),
    ("A robin hops on the hard ground, puffed up.", "ZNF"),
    ("Ants march in long lines carrying crumbs.", "SHC"),
    ("The horse stamps, its mane streaming sideways.", "WT"),
    ("A heron stands motionless at the pond.", "FCZ"),
    ("Dozens of kites, and every dog wants to chase them.", "WS"),
    ("The squirrel is hoarding nuts as if it is the end of the world.", "NZC"),
    ("The lizards bask on the rocks and will not budge.", "SH"),
    ("The sheep crowd under the hedge with their backs to the sky.", "RTNW"),
]:
    add("critter", 1, t, f)

# ---- emoji --------------------------------------------------------------------------------------
for t, f in [
    ("🕶️ 🍦 🏖️", "SHB"),
    ("🧣 🧤 ☕", "NZF"),
    ("☔ 🐸 👢", "RTB"),
    ("🪁 🍂 🧢", "WC"),
    ("🌫️ 🔦 🚗", "FN"),
    ("🌡️ 🥵 🧊", "HS"),
    ("⛄ 🛷 🍫", "NZ"),
    ("🌱 🌈 🧺", "RB"),
    ("🧺 👕 ☀️", "SHW"),
    ("🌂 🥾 🫖", "RT"),
    ("🕯️ 🎲 🛋️", "TRNZ"),
    ("🛶 🌫️ 🦆", "FC"),
    ("🔥 🍉 🌴", "HS"),
    ("🧥 🍵 🍂", "CWZ"),
    ("💨 🎩 🏃", "WT"),
    ("🔌 🐕 🙈", "TW"),
    ("🌤️ 🌧️ 🚶", "BRC"),
    ("🧊 🪟 🪞", "ZN"),
]:
    add("emoji", 1, t, f)

# ---- riddles (tier 2). The last ones name a single weather and are only used as the bonus hint ----
for t, f, a in [
    ("I am a blanket nobody knitted; I make the ground soft and the buses late.", "NF", "snow or mist"),
    ("I hold no water yet I am full of it, and I sit on the hills like a sleeping beast.", "FC", "fog"),
    ("I am invisible, yet I bend the trees and steal your hat.", "WT", "wind"),
    ("I have no wings but I fly, no tail but kites chase me.", "WT", "wind"),
    ("I need a sky that is both cloudy and bright to exist.", "BR", "sun and rain"),
    ("The more of me there is, the less you see.", "FNT", "fog, snow or storm"),
    ("A thousand tiny mirrors on the grass at dawn, gone by lunch.", "ZF", "frost or dew"),
    ("I am grey but I'm not sad; I'm a lid on the day.", "CRFT", "overcast sky"),
    ("I make the sidewalk shine and the sparrows complain.", "RTB", "rain"),
    ("You can ride me but you cannot hold me, and I whistle through the keyhole.", "WT", "wind"),
    ("Cold enough to make the lake a floor, and bright enough to make you squint.", "ZN", "frost or snow"),
    ("I come in drops, in sheets, in buckets, but never in a bottle.", "RT", "rain"),
    ("Wear a hat and drink water; I make the asphalt soft.", "HS", "heat"),
    ("I sit on a still lake and paint the whole morning white.", "FZ", "mist or frost"),
    ("I flash, I roar, I'm gone: you count between my two halves.", "T", "storm"),
    ("Seven colours, no paint, and nobody has ever reached my end.", "B", "rainbow"),
    ("I fall in flakes but never twice the same.", "N", "snow"),
    ("I lay silver lace on the window and you can write in me with a finger.", "Z", "frost"),
    ("The tarmac shimmers and the shade is the only place to be.", "H", "heat"),
    ("The ice in my glass gives up before I finish, even at midnight.", "HT", "muggy heat"),
    ("I make the air so heavy you could cut it, then something breaks the spell.", "HT", "sticky heat or storm"),
    ("I bake the roofs and bend the horizon, and the wind only brings more of me.", "HW", "hot wind"),
    ("Pea soup, they call me, and the lighthouse needs a horn for me.", "F", "fog"),
]:
    add("riddle", 2, t, f, a)

# ---- cipher words (tier 2): unscramble, then think where the word turns up -----------------------
rnd = random.Random(2701)
def scramble(w):
    for _ in range(50):
        l = list(w); rnd.shuffle(l); s = "".join(l)
        if s != w: return s
    return w[::-1]
for w, f in [
    ("CLOUD", "CRTN"), ("UMBRELLA", "RTB"), ("SCARF", "NZFC"), ("SUNHAT", "SH"), ("KITE", "WSC"), ("SLEET", "NZR"),
    ("PUDDLE", "RTB"), ("PARASOL", "SH"), ("MITTENS", "NZ"), ("RAINCOAT", "RT"), ("WELLIES", "RTB"), ("SANDALS", "SHB"),
    ("SHADE", "SH"), ("WINDSOCK", "WT"), ("SLED", "NZ"), ("LANTERN", "FTN"), ("MIST", "FC"), ("DEW", "FZB"),
    ("ICICLE", "ZN"), ("SPRINKLER", "SH"), ("PICNIC", "SCBH"), ("JUMPER", "CWZNR"), ("FOGHORN", "FC"), ("SNOWPLOUGH", "NZ"),
    ("SUNSCREEN", "SH"), ("THUNDER", "T"), ("FROSTBITE", "Z"), ("DOUBLE ARC", "B"),
]:
    word = w.replace(" ", "")
    add("cipher", 2, f"Unscramble this word, then think where it turns up: {scramble(word)}", f, w.title())

# ---- thermometer sums (tier 2): the temperature picks the candidates ----------------------------
RANGE = {"S": (20, 28), "C": (8, 18), "R": (6, 16), "T": (18, 32), "N": (-8, 1), "F": (2, 9), "W": (8, 20), "H": (27, 40), "Z": (-10, -1), "B": (12, 22)}
def fits_for(t): return "".join(k for k, (lo, hi) in RANGE.items() if lo <= t <= hi)
def sum_for(t):
    for _ in range(200):
        k = rnd.randint(0, 3)
        if k == 0:
            a, b = rnd.randint(2, 9), rnd.randint(2, 9); c = t - a * b; e = f"{a} × {b} {'+' if c >= 0 else '−'} {abs(c)}"
        elif k == 1:
            a = rnd.randint(2, 9); c = rnd.randint(2, 9)
            if (t + c) % a: continue
            e = f"({t + c} − {c}) ÷ 1" if False else f"{t + c} − {c}"
        elif k == 2:
            a = rnd.randint(2, 6); b = rnd.randint(2, 6); c = t - (a + b) * 2; e = f"2 × ({a} + {b}) {'+' if c >= 0 else '−'} {abs(c)}"
        else:
            a = rnd.randint(10, 40); b = a - t; e = f"{a} − {b}" if b >= 0 else f"{a} + {abs(b)}"
        return e
    return f"{t} + 0"
for code, (lo, hi) in RANGE.items():
    for i in range(7):
        t = lo + round((hi - lo) * i / 6)
        f = fits_for(t)
        if 2 <= len(f) <= 6 and code in f:
            add("math", 2, f"The thermometer reads {sum_for(t)} degrees.", f, f"{t}°")

# ---------------------------------------------------------------------------------------------------
def validate():
    ok = True
    for w in CODE:
        n = sum(1 for c in CLUES if w in c[3])
        pairs = {1: 0, 2: 0}
        for a in CLUES:
            for b in CLUES:
                if a is b or a[0] == b[0] or w not in a[3] or w not in b[3]: continue
                if not (2 <= len(a[3]) <= 6 and 2 <= len(b[3]) <= 6): continue
                if len(set(a[3]) & set(b[3])) != 1: continue
                if a[1] == 1 and b[1] == 1: pairs[1] += 1
                if a[1] == 2 and b[1] == 2: pairs[2] += 1
        sys.stderr.write(f"{CODE[w]:8} clues {n:3}  easy pairs {pairs[1]:4}  hard pairs {pairs[2]:4}\n")
        if pairs[1] < 30 or pairs[2] < 20: ok = False
    sys.stderr.write(f"total clues {len(CLUES)}\n")
    return ok

def q(s): return "'" + s.replace("'", "''") + "'"
def main():
    ok = validate()
    rows = ",\n".join(f"  ({q(k)}, {t}, {q(x)}, array[{', '.join(q(CODE[c]) for c in f)}]::text[], {q(a) if a else 'null'})" for k, t, x, f, a in CLUES)
    print("insert into public.fs_clues (kind, tier, body, fits, answer) values\n" + rows + ";")
    if not ok: sys.stderr.write("POOL TOO THIN\n"); sys.exit(1)
main()
