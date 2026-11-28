import assert from "node:assert/strict";
import { test } from "node:test";
import { countdownText, daysBetween, daysTogether, monthGrid, nextOccurrence, occursOn, ordinal, reminders, upcoming, type CalendarEvent } from "./dates.ts";

const ev = (o: Partial<CalendarEvent>): CalendarEvent => ({ id: "1", title: "x", kind: "event", date: "2026-01-01", time: null, yearly: false, note: null, remindDays: 3, createdBy: null, ...o });

test("daysBetween handles month and year ends", () => {
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
  assert.equal(daysBetween("2026-11-28", "2026-12-25"), 27);
  assert.equal(daysBetween("2028-02-28", "2028-03-01"), 2);
});

test("yearly events roll to the next year and today counts", () => {
  const b = ev({ date: "2000-03-14", yearly: true });
  assert.equal(nextOccurrence(b, "2026-11-28"), "2027-03-14");
  assert.equal(nextOccurrence(b, "2026-03-14"), "2026-03-14");
  assert.equal(nextOccurrence(b, "2026-01-02"), "2026-03-14");
});

test("a yearly event whose first date is in the future starts then", () => {
  assert.equal(nextOccurrence(ev({ date: "2030-05-05", yearly: true }), "2026-11-28"), "2030-05-05");
});

test("Feb 29 falls on Feb 28 in a normal year", () => {
  const leap = ev({ date: "2000-02-29", yearly: true });
  assert.equal(nextOccurrence(leap, "2026-01-01"), "2026-02-28");
  assert.equal(occursOn(leap, "2027-02-28"), true);
  assert.equal(occursOn(leap, "2028-02-29"), true);
});

test("one-off events end", () => {
  assert.equal(nextOccurrence(ev({ date: "2026-05-01" }), "2026-11-28"), null);
  assert.equal(occursOn(ev({ date: "2026-05-01" }), "2026-05-01"), true);
});

test("upcoming is sorted and reminders respect the window", () => {
  const list = [ev({ id: "a", title: "far", date: "2027-01-01" }), ev({ id: "b", title: "soon", date: "2026-12-01", remindDays: 3 }), ev({ id: "c", title: "later", date: "2026-12-20", remindDays: 3 })];
  const up = upcoming(list, "2026-11-28");
  assert.deepEqual(up.map((u) => u.event.id), ["b", "c", "a"]);
  assert.deepEqual(reminders(list, "2026-11-28").map((u) => u.event.id), ["b"]);
});

test("days together counts the first day as day one", () => {
  const a = ev({ kind: "anniversary", date: "2026-11-27", yearly: true });
  assert.equal(daysTogether([a], "2026-11-28"), 2);
  assert.equal(daysTogether([], "2026-11-28"), null);
  assert.equal(daysTogether([ev({ kind: "anniversary", date: "2027-01-01" })], "2026-11-28"), null);
});

test("month grid is six Sunday-first weeks", () => {
  const g = monthGrid(2026, 11);
  assert.equal(g.length, 42);
  assert.equal(g[0].key, "2026-11-01"); // 1 Nov 2026 is a Sunday
  assert.equal(g.filter((d) => d.inMonth).length, 30);
});

test("words", () => {
  assert.equal(ordinal(1), "1st");
  assert.equal(ordinal(12), "12th");
  assert.equal(ordinal(23), "23rd");
  assert.equal(countdownText(0), "Today");
  assert.equal(countdownText(1), "Tomorrow");
  assert.equal(countdownText(5), "In 5 days");
});
