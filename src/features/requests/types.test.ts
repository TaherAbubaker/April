import test from "node:test";
import assert from "node:assert/strict";
import { isOpen, upsertRequest, type AppRequest } from "./types.ts";

const r = (id: string, over: Partial<AppRequest> = {}): AppRequest => ({
  id, fromUser: "u", kind: "nudge", payload: {}, status: "pending",
  createdAt: "2026-01-01T00:00:00Z", expiresAt: "2026-01-01T00:02:00Z", ...over,
});

test("open means pending and not expired", () => {
  const t = Date.parse("2026-01-01T00:01:00Z");
  assert.equal(isOpen(r("a"), t), true);
  assert.equal(isOpen(r("a", { status: "accepted" }), t), false);
  assert.equal(isOpen(r("a"), Date.parse("2026-01-01T00:03:00Z")), false);
});

test("upsert replaces by id and keeps time order", () => {
  const out = upsertRequest([r("a", { createdAt: "2026-01-01T00:00:01Z" }), r("b", { createdAt: "2026-01-01T00:00:02Z" })], r("a", { status: "accepted", createdAt: "2026-01-01T00:00:01Z" }));
  assert.deepEqual(out.map((x) => x.id), ["a", "b"]);
  assert.equal(out[0].status, "accepted");
});
