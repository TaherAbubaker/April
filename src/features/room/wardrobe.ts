/** What can be worn, and the room level that unlocks each piece. Framework-free so it can be tested. */
import type { AvatarConfig } from "./types";

export interface WardrobeItem<T extends string = string> {
  key: T;
  label: string;
  minLevel: number;
}

export const HAIR_STYLE_ITEMS: WardrobeItem<AvatarConfig["hairStyle"]>[] = [
  { key: "short", label: "Short", minLevel: 1 },
  { key: "long", label: "Long", minLevel: 1 },
  { key: "curly", label: "Curly", minLevel: 1 },
  { key: "curlyLong", label: "Long curls", minLevel: 1 },
];

export const BEARD_ITEMS: WardrobeItem<AvatarConfig["beard"]>[] = [
  { key: "none", label: "Clean", minLevel: 1 },
  { key: "stubble", label: "Stubble", minLevel: 1 },
  { key: "full", label: "Full beard", minLevel: 1 },
];

export const OUTFIT_ITEMS: WardrobeItem<AvatarConfig["outfit"]>[] = [
  { key: "tee", label: "T-shirt", minLevel: 1 },
  { key: "stripes", label: "Striped sweater", minLevel: 1 },
  { key: "cardigan", label: "Cardigan", minLevel: 1 },
  { key: "hoodie", label: "Hoodie", minLevel: 3 },
  { key: "pajamas", label: "Pyjamas", minLevel: 5 },
  { key: "dressy", label: "Dressy", minLevel: 8 },
  { key: "knit", label: "Cosy knit", minLevel: 12 },
];

export const ACCESSORY_ITEMS: WardrobeItem<AvatarConfig["accessory"]>[] = [
  { key: "none", label: "Nothing", minLevel: 1 },
  { key: "glasses", label: "Glasses", minLevel: 1 },
  { key: "flower", label: "Flower necklace", minLevel: 1 },
  { key: "scarf", label: "Scarf", minLevel: 4 },
  { key: "beanie", label: "Beanie", minLevel: 6 },
  { key: "crown", label: "Flower crown", minLevel: 9 },
  { key: "shades", label: "Sunglasses", minLevel: 12 },
];

export interface Swatch {
  color: string;
  label: string;
  minLevel: number;
}

export const SHIRT_COLORS: Swatch[] = [
  { color: "#7FB7D9", label: "Sky", minLevel: 1 },
  { color: "#F2A7B8", label: "Blossom", minLevel: 1 },
  { color: "#7c8a54", label: "Olive", minLevel: 1 },
  { color: "#2f3a56", label: "Midnight", minLevel: 1 },
  { color: "#E8C468", label: "Honey", minLevel: 2 },
  { color: "#9B86C9", label: "Lilac", minLevel: 2 },
  { color: "#C9584A", label: "Brick", minLevel: 5 },
  { color: "#5E9C8C", label: "Teal", minLevel: 5 },
  { color: "#f3ead9", label: "Cream", minLevel: 8 },
  { color: "#3b2c30", label: "Ink", minLevel: 10 },
];

export const HAIR_COLORS: Swatch[] = [
  { color: "#2b1d18", label: "Espresso", minLevel: 1 },
  { color: "#3A2A22", label: "Dark brown", minLevel: 1 },
  { color: "#6b4a35", label: "Brown", minLevel: 1 },
  { color: "#a9703f", label: "Caramel", minLevel: 1 },
  { color: "#d9b56a", label: "Blonde", minLevel: 2 },
  { color: "#b5503c", label: "Ginger", minLevel: 3 },
  { color: "#8f8fa3", label: "Silver", minLevel: 6 },
  { color: "#d98aa8", label: "Rose", minLevel: 8 },
];

export const SKIN_COLORS: Swatch[] = [
  { color: "#F6D9BC", label: "Light", minLevel: 1 },
  { color: "#F2C9A0", label: "Fair", minLevel: 1 },
  { color: "#E5B88F", label: "Warm", minLevel: 1 },
  { color: "#C98E62", label: "Tan", minLevel: 1 },
  { color: "#9A6440", label: "Brown", minLevel: 1 },
  { color: "#6B4129", label: "Deep", minLevel: 1 },
];

export const isUnlocked = (minLevel: number, level: number): boolean => level >= minLevel;

/** True when everything in `cfg` is available at `level`. */
export function configAllowed(cfg: AvatarConfig, level: number): boolean {
  const need = (items: ReadonlyArray<{ key: string; minLevel: number }>, key: string) =>
    items.find((i) => i.key === key)?.minLevel ?? 99;
  const needColor = (items: Swatch[], color: string) =>
    items.find((i) => i.color.toLowerCase() === color.toLowerCase())?.minLevel ?? 1; // custom colours from older saves stay allowed
  return (
    level >= need(HAIR_STYLE_ITEMS, cfg.hairStyle) &&
    level >= need(BEARD_ITEMS, cfg.beard) &&
    level >= need(OUTFIT_ITEMS, cfg.outfit) &&
    level >= need(ACCESSORY_ITEMS, cfg.accessory) &&
    level >= needColor(SHIRT_COLORS, cfg.shirt) &&
    level >= needColor(HAIR_COLORS, cfg.hair)
  );
}

/** The two starting looks (matching the photo, in April's own pixel style). */
export const TAHER_LOOK: Partial<AvatarConfig> = {
  skin: "#E5B88F",
  hairStyle: "curly",
  hair: "#2b1d18",
  shirt: "#2f3a56",
  beard: "full",
  mustache: true,
  outfit: "stripes",
  accessory: "none",
};
export const DUA_LOOK: Partial<AvatarConfig> = {
  skin: "#E8B98F",
  hairStyle: "curlyLong",
  hair: "#6b4a35",
  shirt: "#7c8a54",
  beard: "none",
  mustache: false,
  outfit: "cardigan",
  accessory: "flower",
};
