/** 12x10 pixel faces for the suspects in The Other Side of the Story. One letter per colour. */
export const FACE_W = 12;
export const FACE_H = 10;

export interface Face {
  rows: string[];
  palette: Record<string, string>;
}

const INK = "#2b2233";

export const FACES: Record<string, Face> = {
  cat: {
    rows: [".oo......oo.", ".ooo....ooo.", ".oooooooooo.", "ooddooooddoo", "ooKooooooKoo", "oooooppooooo", "oooooooooooo", ".oooooooooo.", "..oooooooo..", "...oooooo..."],
    palette: { o: "#d98a4a", d: "#6a3a28", K: INK, p: "#e0627a" },
  },
  dog: {
    rows: ["..bbbbbbbb..", ".bbbbbbbbbb.", "eebbbbbbbbee", "eebKbbbbKbee", "eebbbbbbbbee", ".ebbmmmmbbe.", "..bmmKKmmb..", "...mmmmmm...", "....mrrm....", "............"],
    palette: { b: "#c9a878", e: "#7a5a3a", m: "#f0e2c8", K: INK, r: "#e0627a" },
  },
  kid: {
    rows: ["...hhhhhh...", "..hhhhhhhh..", "..hhssssshh.", "..sKsssKss..", "..ssssssss..", "..sssmmsss..", "...ssssss...", "..cccccccc..", ".ccccccccccc", ".cc.cccc.cc."],
    palette: { h: "#6a4a30", s: "#f2d0a8", K: INK, m: "#c4524a", c: "#4f8fd0" },
  },
  elder: {
    rows: ["...gggggg...", "..gggggggg..", "..gssssssg..", ".lKlsssslKl.", "..ssssssss..", "..ssgggsss..", "...ssssss...", "..bbbbbbbb..", ".bbbbbbbbbb.", ".bb.bbbb.bb."],
    palette: { g: "#d8d4cc", s: "#eec9a0", l: "#6a5a4a", K: INK, b: "#9a5a7a" },
  },
  moth: {
    rows: [".a........a.", "..a......a..", "...abbbba...", ".ww.bKKb.ww.", "wwwwbbbbwwww", "wwwwwbbwwwww", "wwwwwbbwwwww", ".wwwwbbwwww.", "..www.b.www.", "....w..w...."],
    palette: { a: "#8a7a6a", b: "#7a6a5a", K: INK, w: "#e8dcc4" },
  },
  raccoon: {
    rows: [".gg......gg.", ".ggg....ggg.", ".gggggggggg.", "gggggggggggg", "gkkkggggkkkg", "ggkKkggkKkgg", "ggggwwwwgggg", ".gggwKKwggg.", "..gggwwggg..", "...gggggg..."],
    palette: { g: "#9a9aa6", k: "#3a3440", K: "#f6f0e0", w: "#e8e4dc" },
  },
  fox: {
    rows: ["oo........oo", "ooo......ooo", ".oooooooooo.", "ooKooooooKoo", "oooooooooooo", ".owwoooowwo.", "..wwwKKwww..", "...wwwwww...", "....wwww....", "............"],
    palette: { o: "#e08a3a", w: "#f6ece0", K: INK },
  },
  owl: {
    rows: [".t........t.", ".tt......tt.", ".tttttttttt.", "twwwttttwwwt", "twKwttttwKwt", "twwwtyytwwwt", ".tttttttttt.", ".tbtbtbtbtt.", "..tttttttt..", "...y....y..."],
    palette: { t: "#9a7a58", w: "#f3ecd8", K: INK, y: "#f0b030", b: "#b08e68" },
  },
  frog: {
    rows: [".ggg....ggg.", "gwwwg..gwwwg", "gwKwggggwKwg", "gggggggggggg", "gggggggggggg", "gglllllllllg", "gggggggggggg", ".gggggggggg.", "..gggggggg..", "...gg..gg..."],
    palette: { g: "#6fb86a", w: "#f3f6e0", K: INK, l: "#3f7a4a" },
  },
  postie: {
    rows: ["...cccccc...", "..cccccccc..", ".cccccccccc.", "..yssssssy..", "..sKsssKss..", "..ssssssss..", "..sssmmsss..", "...ssssss...", "..cccyyccc..", ".ccccccccccc"],
    palette: { c: "#3a5aa0", y: "#f2c36b", s: "#f2d0a8", K: INK, m: "#c4524a" },
  },
};

/** A face by name, with an optional recolour (letter -> colour) so one look can be several people. */
export const faceOf = (look: string, pal?: Record<string, string>): Face => {
  const f = FACES[look] ?? FACES.kid;
  return pal ? { rows: f.rows, palette: { ...f.palette, ...pal } } : f;
};
