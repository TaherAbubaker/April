/** Pixel boats, 16 wide and 10 tall. Letters are palette keys, "." is empty. */
export const SHIP_W = 16;
export const SHIP_H = 10;

export const SHIP_PALETTE: Record<string, string> = {
  h: "#8a5a3c", // wood
  d: "#5c3a26", // dark wood
  w: "#f4efe6", // white
  r: "#d8504a", // red
  y: "#f2c36b", // yellow
  b: "#3f6fb0", // blue
  k: "#2b2233", // ink
  g: "#5a9a62", // green
  o: "#e8883a", // orange
  s: "#f1e1b8", // sail
  c: "#7fd0d8", // glass
};

export const SHIP_SPRITES: string[][] = [
  // 0 fishing boat: little wooden boat, mast, a net, orange cabin
  [
    ".......k........",
    ".......k........",
    ".......k.oo.....",
    "..y....k.oo.....",
    "..yy...koooo....",
    "...yy..koooo....",
    "..hhhhhhhhhhhh..",
    "..hhhhhhhhhhhhh.",
    "...ddhhhhhhhhh..",
    "....ddddddddd...",
  ],
  // 1 ferry: long white boat, blue windows, red funnel
  [
    ".......r........",
    ".......r........",
    "..wwwwwwwwwww...",
    "..wbwbwbwbwbw...",
    "..wwwwwwwwwwww..",
    ".wwwwwwwwwwwwww.",
    ".bbbbbbbbbbbbbb.",
    "..bbbbbbbbbbbb..",
    "...kkkkkkkkkk...",
    "................",
  ],
  // 2 cargo ship: stacked containers and a bridge
  [
    "..........w.....",
    ".rrggbb..www....",
    ".rrggbb..wcw....",
    ".bbrrgg..www....",
    ".bbrrgggwwwww...",
    ".kkkkkkkkkkkkk..",
    ".kkkkkkkkkkkkkk.",
    "..kkkkkkkkkkkk..",
    "...kkkkkkkkkk...",
    "................",
  ],
  // 3 yacht: sleek white motor yacht with a glass deck
  [
    "...........y....",
    "...........k....",
    "......wwww.k....",
    ".....wcccww.....",
    "....wwcccwww....",
    "..wwwwwwwwwwww..",
    ".wwwwwwwwwwwwww.",
    "..bbbbbbbbbbbb..",
    "...wwwwwwwwww...",
    "................",
  ],
  // 4 lifeboat: bright orange with a white ring
  [
    "................",
    "......kk........",
    ".....kwwk.......",
    "....kwooowk.....",
    "..oooowwwoooo...",
    ".oooooooooooooo.",
    ".owowowowowowoo.",
    "..oooooooooooo..",
    "...oooooooooo...",
    "................",
  ],
  // 5 sailing barge: broad hull and a big tan sail
  [
    ".....k..........",
    "....kss.........",
    "...kssss........",
    "..kssssss.......",
    ".kssssssss......",
    ".kssssssssss....",
    "dddddddddddddd..",
    "hhhhhhhhhhhhhhh.",
    ".hhhhhhhhhhhhh..",
    "..ddddddddddd...",
  ],
];
