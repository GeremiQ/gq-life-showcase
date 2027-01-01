import { test } from "node:test";
import assert from "node:assert/strict";
import { sample, plan, days, today, move, add, toggle } from "./demo.ts";
import { ruleMatches, nextRuleDate, planningToday } from "./planner/dates.ts";
import { orderedSlots } from "./planner/order.ts";

const tasks = (s, d, block) =>
  plan(s, d).blocks.find((b) => b.id === block).occurrences;
test("weekend priority beats the default schedule without rewriting Friday", () => {
  const s = sample();
  assert.deepEqual(
    days.map((d) => plan(s, d).versionId),
    ["studio", "studio", "studio", "studio", "studio", "market", "market"],
  );
});
test("date-scoped movement preserves the occurrence and its completion", () => {
  const s = sample(),
    t = tasks(s, today, "wheel")[0];
  move(s, today, t.id, "glaze");
  assert.equal(tasks(s, today, "glaze").find((x) => x.id === t.id).done, true);
  assert.equal(tasks(s, days[3], "wheel")[0].name, t.name);
  assert.equal(tasks(s, days[3], "wheel")[0].done, false);
  assert.throws(() => move(s, today, t.id, "unknown"));
});
test("an unfinished one-off carries into today; completing and undoing re-projects tomorrow", () => {
  const s = sample();
  const carry = (d) => tasks(s, d, "wheel").find((o) => o.carried);
  const id = carry(today).id;
  assert.equal(carry(days[3]).id, id);
  toggle(s, today, id);
  assert.equal(carry(days[3]), undefined);
  assert.equal(tasks(s, days[1], "wheel").find((o) => o.id === id).done, false);
  toggle(s, today, id);
  assert.equal(carry(days[3]).id, id);
});
test("daily independent tasks keep their logical placement across schedule versions", () => {
  const s = sample();
  add(s, today, "Test batch", "wheel", "daily");
  for (const d of days)
    assert.equal(
      tasks(s, d, "wheel").filter((o) => o.name === "Test batch").length,
      Number(d >= today),
    );
});
test("a day-specific task does not appear early; future checkmarks are rejected", () => {
  const s = sample();
  add(s, days[4], "New sign", "opening", "once");
  assert.equal(tasks(s, today, "opening").length, 2);
  const entry = tasks(s, days[4], "opening").at(-1);
  assert.equal(entry.name, "New sign");
  assert.throws(() => toggle(s, days[4], entry.id));
});
test("weekly checkmarks do not leak to the next date; an emptied block is not counted", () => {
  const s = sample();
  add(s, today, "Test tiles", "close", "weekly");
  toggle(s, today, tasks(s, today, "close").at(-1).id);
  assert.equal(tasks(s, days[3], "close").length, 2);
  for (const t of tasks(s, today, "opening")) move(s, today, t.id, "wheel");
  assert.equal(plan(s, today).total, 11);
  assert.equal(plan(s, today).completed, 4);
});
test("monthly rules clamp to February, including leap years and last weekday", () => {
  const r = {
    frequency: "month",
    interval: 1,
    start: "2028-01-31",
    weekdays: [],
    monthDay: 31,
  };
  assert.equal(nextRuleDate(r, "2028-02-01"), "2028-02-29");
  assert.equal(ruleMatches(r, "2029-02-28"), true);
  assert.equal(
    nextRuleDate(
      { ...r, monthWeekday: { ordinal: "last", weekday: 5 } },
      "2028-02-01",
    ),
    "2028-02-25",
  );
});
test("a historical ordering leaves unrelated slots untouched", () => {
  assert.deepEqual(
    orderedSlots(["a", "new", "b"], ["b", "a"], (x) => x),
    ["b", "new", "a"],
  );
});
test("planning date changes at the configured local midnight", () => {
  const instant = new Date("2030-01-02T02:00Z");
  assert.equal(
    planningToday(
      { timezone: "America/Los_Angeles", zoneChanges: [] },
      instant,
    ),
    "2030-01-01",
  );
});
