import test from "node:test";
import assert from "node:assert/strict";
import { mergeMessages, type ChatMessage } from "./types.ts";

const m = (clientId: string, createdAt: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: extra.id ?? clientId, clientId, senderId: "a", body: clientId, createdAt, kind: "text", ...extra,
});

test("optimistic message is replaced by the confirmed one, not duplicated", () => {
  const pending = m("c1", "2026-01-01T00:00:01.000Z", { id: "tmp", state: "sending" });
  const confirmed = m("c1", "2026-01-01T00:00:02.000Z", { id: "real" });
  const out = mergeMessages([pending], [confirmed]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "real");
  assert.equal(out[0].state, undefined);
});

test("sorts by time and tolerates duplicates and out-of-order arrival", () => {
  const out = mergeMessages([m("b", "2026-01-01T00:00:02Z")], [m("a", "2026-01-01T00:00:01Z"), m("b", "2026-01-01T00:00:02Z")]);
  assert.deepEqual(out.map((x) => x.clientId), ["a", "b"]);
});
