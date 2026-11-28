import assert from "node:assert/strict";
import { test } from "node:test";
import type { AvatarConfig } from "./types.ts";
import { DUA_LOOK, TAHER_LOOK, configAllowed } from "./wardrobe.ts";

const base: AvatarConfig = { skin: "#F2C9A0", hairStyle: "short", hair: "#3A2A22", shirt: "#7FB7D9", beard: "none", mustache: false, outfit: "tee", accessory: "none" };

test("the two starting looks are wearable from level 1", () => {
  assert.equal(configAllowed({ ...base, ...TAHER_LOOK }, 1), true);
  assert.equal(configAllowed({ ...base, ...DUA_LOOK }, 1), true);
});

test("higher pieces need their level", () => {
  const hoodie: AvatarConfig = { ...base, outfit: "hoodie" };
  assert.equal(configAllowed(hoodie, 2), false);
  assert.equal(configAllowed(hoodie, 3), true);
  const crown: AvatarConfig = { ...base, accessory: "crown" };
  assert.equal(configAllowed(crown, 8), false);
  assert.equal(configAllowed(crown, 9), true);
  assert.equal(configAllowed({ ...base, shirt: "#C9584A" }, 4), false);
  assert.equal(configAllowed({ ...base, shirt: "#c9584a" }, 5), true);
});
