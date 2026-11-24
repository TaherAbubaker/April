import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { timeAgo } from "./format.ts";

describe("timeAgo", () => {
  const now = Date.parse("2026-11-24T12:00:00Z");
  it("reads naturally", () => {
    assert.equal(timeAgo("2026-11-24T11:59:40Z", now), "just now");
    assert.equal(timeAgo("2026-11-24T11:45:00Z", now), "15 min ago");
    assert.equal(timeAgo("2026-11-24T11:00:00Z", now), "an hour ago");
    assert.equal(timeAgo("2026-11-24T08:00:00Z", now), "4 hours ago");
    assert.equal(timeAgo("2026-11-23T10:00:00Z", now), "yesterday");
    assert.equal(timeAgo("2026-11-20T12:00:00Z", now), "4 days ago");
  });
});
