import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { CHARACTERS, QUESTIONS } from "./characters.ts";

describe("Guess the Person roster", () => {
  it("has 24 people with distinct trait sets and ids 0..23", () => {
    assert.equal(CHARACTERS.length, 24);
    CHARACTERS.forEach((c, i) => assert.equal(c.id, i));
    assert.equal(new Set(CHARACTERS.map((c) => [...c.traits].sort().join(","))).size, 24);
  });
  it("only uses traits that can be asked about, and every question splits the group", () => {
    const keys = new Set(QUESTIONS.map((q) => q.key));
    for (const c of CHARACTERS) for (const t of c.traits) assert.ok(keys.has(t), `${c.name}: ${t}`);
    for (const q of QUESTIONS) {
      const n = CHARACTERS.filter((c) => c.traits.includes(q.key)).length;
      assert.ok(n >= 1 && n <= 22, `${q.key} matches ${n}`);
    }
  });
  it("matches the database rows in migration 0017", () => {
    const sql = readFileSync("supabase/migrations/0017_sea_battle_guess.sql", "utf8");
    for (const c of CHARACTERS) assert.ok(sql.includes(`(${c.id}, array[${c.traits.map((t) => `'${t}'`).join(", ")}])`), c.name);
  });
});
