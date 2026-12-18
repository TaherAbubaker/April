import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapCapsules, shelfCapsules, whenText, type Capsule } from "./capsules.ts";

const cap = (over: Partial<Capsule>): Capsule => ({ id: "x", title: "t", unlockOn: "2027-01-01", createdAt: "", createdBy: null, openedAt: null, memoryId: null, state: "sealed", daysLeft: 5, notes: 0, mine: 0, items: [], ...over });

describe("capsules", () => {
  it("maps the database shape and tolerates junk", () => {
    assert.deepEqual(mapCapsules(null), []);
    const [c] = mapCapsules([{ id: "1", title: "A", unlock_on: "2027-01-01", created_at: "now", created_by: null, opened_at: null, memory_id: null, state: "weird", days_left: "3", notes: 2, mine: 1, items: null }]);
    assert.equal(c.state, "sealed");
    assert.equal(c.daysLeft, 3);
    assert.deepEqual(c.items, []);
  });
  it("words the wait", () => {
    assert.equal(whenText(cap({ daysLeft: 1 })), "Opens tomorrow");
    assert.equal(whenText(cap({ daysLeft: 9 })), "Opens in 9 days");
    assert.equal(whenText(cap({ state: "ready" })), "Ready to open");
  });
  it("orders the shelf: ready, nearest sealed, then opened; five at most", () => {
    const list = [
      cap({ id: "o", state: "opened", openedAt: "2026-01-01" }),
      cap({ id: "far", unlockOn: "2028-01-01" }),
      cap({ id: "near", unlockOn: "2027-01-01" }),
      cap({ id: "rdy", state: "ready" }),
      ...["a", "b", "c"].map((id) => cap({ id, unlockOn: "2029-01-01" })),
    ];
    const ids = shelfCapsules(list).map((c) => c.id);
    assert.deepEqual(ids.slice(0, 3), ["rdy", "near", "far"]);
    assert.equal(ids.length, 5);
  });
});
