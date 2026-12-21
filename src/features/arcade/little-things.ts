/** The thirty little pixel objects. Each is an 8 x 8 picture; letters are colours from PAL, "." is see-through. */
export const PAL: Record<string, string> = {
  r: "#e0627a", p: "#f0a3b5", y: "#f2c24f", o: "#e8955a", g: "#6fb27c", d: "#4a8a5c", b: "#6fa8d6", n: "#3d5a8a",
  w: "#fff7ea", k: "#8a5a3c", t: "#d9b88a", s: "#9aa5b1", v: "#9a82c9", x: "#3a2c3f",
};

export interface LittleObject { key: string; name: string; rows: string[] }

export const OBJECTS: LittleObject[] = [
  { key: "heart", name: "Heart", rows: ["........", ".rr..rr.", "rrrrrrrr", "rrrrrrrr", ".rrrrrr.", "..rrrr..", "...rr...", "........"] },
  { key: "star", name: "Star", rows: ["...yy...", "...yy...", "yyyyyyyy", ".yyyyyy.", "..yyyy..", ".yyyyyy.", ".yy..yy.", "........"] },
  { key: "moon", name: "Moon", rows: ["..yyyy..", ".yyy....", "yyy.....", "yyy.....", "yyy.....", ".yyy....", "..yyyy..", "........"] },
  { key: "sun", name: "Sun", rows: ["y..yy..y", ".y.yy.y.", "..yyyy..", "yyyyyyyy", "yyyyyyyy", "..yyyy..", ".y.yy.y.", "y..yy..y"] },
  { key: "cloud", name: "Cloud", rows: ["........", "...ww...", "..wwww..", ".wwwwwww", "wwwwwwww", "wwwwwwww", ".wwwwww.", "........"] },
  { key: "umbrella", name: "Umbrella", rows: ["...rr...", ".rrrrrr.", "rrwrrwrr", "rrrrrrrr", "...kk...", "...kk...", "...kk...", ".kkk...."] },
  { key: "flower", name: "Flower", rows: ["..p..p..", ".pppppp.", "..pyyp..", ".pppppp.", "..p..p..", "...gg...", ".g.gg...", "..gggg.."] },
  { key: "leaf", name: "Leaf", rows: ["......gg", ".....ggg", "....gggg", "..ggggd.", ".ggggd..", "gggd....", "gd......", "d......."] },
  { key: "teacup", name: "Tea cup", rows: ["..s..s..", "........", "tttttt..", "tttttttt", "tttttt.t", "tttttt.t", "ttttttt.", ".tttt..."] },
  { key: "cake", name: "Cake", rows: ["...y....", "...w....", ".wwwwww.", "pppppppp", "wwwwwwww", "pppppppp", "pppppppp", "........"] },
  { key: "cookie", name: "Cookie", rows: ["..tttt..", ".ttktkt.", "tttttttt", "tkttttkt", "tttktttt", "ttttkttt", ".tttttt.", "..tttt.."] },
  { key: "apple", name: "Apple", rows: ["....g...", "...kg...", ".rrr.rr.", "rrrrrrrr", "rrrrrrrr", "rrrrrrrr", ".rrrrrr.", "..rr.rr."] },
  { key: "book", name: "Book", rows: ["xxxxxxxx", "xbbbbbbx", "xbwwwwbx", "xbbbbbbx", "xbwwwwbx", "xbbbbbbx", "xxxxxxxx", "wwwwwww."] },
  { key: "key", name: "Key", rows: ["..yyy...", ".y...y..", ".y...y..", "..yyy...", "...y....", "...yy...", "...y....", "...yy..."] },
  { key: "lamp", name: "Lamp", rows: ["..yyyy..", ".yyyyyy.", "yyyyyyyy", "..yyyy..", "...kk...", "...kk...", "...kk...", ".kkkkkk."] },
  { key: "candle", name: "Candle", rows: ["...y....", "..yoy...", "..ooy...", "..www...", "..www...", "..www...", "..www...", ".kkkkk.."] },
  { key: "letter", name: "Letter", rows: ["........", "wwwwwwww", "wxwwwwxw", "wwxwwxww", "wwwxxwww", "wwwwwwww", "wwwwwwww", "........"] },
  { key: "camera", name: "Camera", rows: ["..ssss..", "ssssssss", "ssxxxxss", "ssxbbxss", "ssxbbxss", "ssxxxxss", "ssssssss", "........"] },
  { key: "headphones", name: "Headphones", rows: ["..vvvv..", ".v....v.", "v......v", "v......v", "vvv..vvv", "vvv..vvv", "vvv..vvv", "........"] },
  { key: "note", name: "Music note", rows: ["...yyyy.", "...y..y.", "...y..y.", "...y..y.", "yy.y.yy.", "yy.y.yy.", "........", "........"] },
  { key: "kite", name: "Kite", rows: ["...bb...", "..bbbb..", ".bbbbbb.", "bbbbbbbb", ".bbbbbb.", "..bbbb..", "...bb...", "...k...."] },
  { key: "boat", name: "Little boat", rows: ["....w...", "...ww...", "..www...", ".wwww...", "..kk....", "kkkkkkkk", ".kkkkkk.", "bbbbbbbb"] },
  { key: "mitten", name: "Mitten", rows: ["..rrrr..", ".rrrrrr.", "rrrrrrrr", "rrrrrrrr", "rrrrrrr.", "rrrrrr..", "wwwwww..", "wwwwww.."] },
  { key: "sock", name: "Warm sock", rows: ["..rrrr..", "..rrrr..", "..wwww..", "..rrrr..", "..rrrr..", "rrrrrr..", "rrrrrrr.", ".rrrrrr."] },
  { key: "paw", name: "Paw print", rows: [".p.pp.p.", "pp.pp.pp", ".p.pp.p.", "..pppp..", ".pppppp.", "pppppppp", ".pppppp.", "..pppp.."] },
  { key: "feather", name: "Feather", rows: ["......vv", ".....vvv", "....vvv.", "...vvv..", "..vvv...", ".vvv....", "vv......", "k......."] },
  { key: "shell", name: "Seashell", rows: ["..pppp..", ".pwpwpp.", "pwpwpwpp", "pwpwpwpp", "pppppppp", ".pppppp.", "..pppp..", "...tt..."] },
  { key: "balloon", name: "Balloon", rows: [".rrrr...", "rrrrrr..", "rrwrrr..", "rrrrrr..", ".rrrr...", "..rr....", "..x.....", "..x....."] },
  { key: "ring", name: "Ring", rows: ["...bb...", "..bbbb..", "...bb...", ".yyyyyy.", "yy....yy", "y......y", "yy....yy", ".yyyyyy."] },
  { key: "snowflake", name: "Snowflake", rows: ["...ww...", "w..ww..w", ".w.ww.w.", "..wwww..", "wwwwwwww", "..wwww..", ".w.ww.w.", "w..ww..w"] },
];

const BY_KEY = new Map(OBJECTS.map((o) => [o.key, o]));
export const objectOf = (key: string): LittleObject | undefined => BY_KEY.get(key);
export const objectName = (key: string): string => BY_KEY.get(key)?.name ?? "A little thing";
