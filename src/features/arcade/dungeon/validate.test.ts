import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { validate, type Story } from "./validate.ts";

const dir = new URL("./stories/", import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  test(`story ${f} is well formed`, () => {
    const st = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as Story;
    assert.deepEqual(validate(st), []);
    assert.equal(st.key + ".json", f);
  });
}
