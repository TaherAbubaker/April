import type { Character } from "@/features/guess/characters";

const SKIN = ["#f5d0b0", "#d9a37a", "#8d5a3b"];
const SKIN_SHADE = ["#e2b48f", "#c08a62", "#74472d"];
const HAIR: Record<string, string> = { hair_black: "#2a2230", hair_brown: "#6b4428", hair_blond: "#e8c46a", hair_red: "#c8553d", hair_grey: "#b8b8c4" };
const EYES: Record<string, string> = { eyes_brown: "#3b2a20", eyes_blue: "#4a7fc0", eyes_green: "#4a9a5a" };

/** A pixel portrait drawn from rectangles (16 x 16 grid), built from a character's traits. */
export function Face({ c, className }: { c: Character; className?: string }) {
  const has = (t: string) => c.traits.includes(t);
  const hairKey = c.traits.find((t) => t in HAIR);
  const hair = hairKey ? HAIR[hairKey] : "#4a3a30";
  const eye = EYES[c.traits.find((t) => t in EYES) ?? "eyes_brown"];
  const skin = SKIN[c.skin];
  const shade = SKIN_SHADE[c.skin];
  const R = (x: number, y: number, w: number, h: number, fill: string, k?: string) => <rect key={k ?? `${x}-${y}-${w}-${h}-${fill}`} x={x} y={y} width={w} height={h} fill={fill} />;
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
      {R(0, 0, 16, 16, c.bg)}
      {R(3, 13, 10, 3, c.shirt)}
      {R(7, 12, 2, 1, shade)}
      {/* head and ears */}
      {R(4, 4, 8, 8, skin)}
      {R(5, 3, 6, 1, skin)}
      {R(5, 12, 6, 1, skin)}
      {R(3, 7, 1, 2, skin)}
      {R(12, 7, 1, 2, skin)}
      {/* hair */}
      {has("short") ? [R(4, 2, 8, 3, hair), R(5, 1, 6, 1, hair), R(4, 5, 1, 1, hair), R(11, 5, 1, 1, hair)] : null}
      {has("long") ? [R(4, 2, 8, 3, hair), R(5, 1, 6, 1, hair), R(3, 3, 2, 9, hair), R(11, 3, 2, 9, hair)] : null}
      {has("curly") ? [R(3, 1, 10, 4, hair), R(2, 3, 1, 4, hair), R(13, 3, 1, 4, hair), R(4, 0, 2, 1, hair), R(7, 0, 2, 1, hair), R(10, 0, 2, 1, hair), R(3, 5, 1, 1, hair), R(12, 5, 1, 1, hair)] : null}
      {has("bald") ? R(6, 3, 2, 1, "#ffffff55", "shine") : null}
      {/* brows, eyes, nose */}
      {R(5, 5, 2, 1, hairKey ? hair : "#3a2a22", "brow-l")}
      {R(9, 5, 2, 1, hairKey ? hair : "#3a2a22", "brow-r")}
      {has("glasses") ? [R(5, 7, 1, 2, "#ffffff", "w-l"), R(6, 7, 1, 2, eye, "eye-l"), R(9, 7, 1, 2, eye, "eye-r"), R(10, 7, 1, 2, "#ffffff", "w-r")] : [R(5, 7, 2, 2, eye, "eye-l"), R(9, 7, 2, 2, eye, "eye-r"), R(5, 7, 1, 1, "#ffffff", "hl-l"), R(9, 7, 1, 1, "#ffffff", "hl-r")]}
      {R(7, 9, 2, 1, shade, "nose")}
      {has("freckles") ? [R(5, 10, 1, 1, shade, "f1"), R(10, 10, 1, 1, shade, "f2"), R(4, 9, 1, 1, shade, "f3"), R(11, 9, 1, 1, shade, "f4")] : null}
      {/* beard and moustache sit under the mouth */}
      {has("beard") ? [R(4, 9, 1, 3, hair, "b1"), R(11, 9, 1, 3, hair, "b2"), R(5, 11, 6, 2, hair, "b3")] : null}
      {has("mustache") ? R(6, 10, 4, 1, hair, "must") : null}
      {has("smile") ? [R(6, 10, 1, 1, "#b45a5a", "m1"), R(7, 11, 2, 1, "#b45a5a", "m2"), R(9, 10, 1, 1, "#b45a5a", "m3")] : R(7, 11, 2, 1, "#b45a5a", "m0")}
      {has("scarf") ? [R(5, 12, 6, 2, "#f2c36b", "sc1"), R(5, 13, 2, 3, "#e0a64a", "sc2")] : null}
      {has("earrings") ? [R(3, 9, 1, 1, "#ffd76a", "e1"), R(12, 9, 1, 1, "#ffd76a", "e2")] : null}
      {has("bow") ? [R(10, 2, 3, 2, "#f0a3b5", "bow1"), R(11, 2, 1, 2, "#d9708a", "bow2")] : null}
      {has("hat") ? [R(4, 0, 8, 4, c.shirt, "hat1"), R(2, 4, 12, 1, c.shirt, "hat2"), R(4, 3, 8, 1, "#00000030", "hat3")] : null}
      {has("glasses") ? [R(4, 6, 4, 1, "#d4dae8", "g1"), R(4, 9, 4, 1, "#d4dae8", "g2"), R(4, 6, 1, 4, "#d4dae8", "g3"), R(7, 6, 1, 4, "#d4dae8", "g4"), R(8, 6, 4, 1, "#d4dae8", "g5"), R(8, 9, 4, 1, "#d4dae8", "g6"), R(8, 6, 1, 4, "#d4dae8", "g7"), R(11, 6, 1, 4, "#d4dae8", "g8")] : null}
    </svg>
  );
}
