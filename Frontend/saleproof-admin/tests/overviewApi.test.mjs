import test from "node:test";
import assert from "node:assert/strict";
import { adsCounts, formatDay, growthSeries, liveCurve, newThisMonth, shopTotal, todayIso } from "../src/lib/overviewApi.ts";

// Dates are built from local time so the tests give the same answer in every time zone.
const NOW = new Date(2026, 11, 20, 12, 0, 0);
const at = (y, m, d) => new Date(y, m, d, 12).toISOString();
const shop = (id, status, createdAt) => ({ id, name: id, city: "-", sub: id, status, created: "-", createdAt });

test("shopTotal adds the three statuses and handles a missing part", () => {
  assert.equal(shopTotal({ live: 3, pending: 2, paused: 1 }), 6);
  assert.equal(shopTotal(undefined), 0);
});

test("formatDay gives a day label and a dash for bad input", () => {
  assert.equal(formatDay("2026-01-05T10:00:00.000Z"), "05 Jan 2026");
  assert.equal(formatDay(null), "-");
  assert.equal(formatDay("nonsense"), "-");
});

test("todayIso is yyyy-mm-dd", () => {
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
});

test("growthSeries counts new shops per month, oldest month first", () => {
  const shops = [shop("a", "live", at(2026, 11, 2)), shop("b", "live", at(2026, 11, 9)), shop("c", "paused", at(2026, 10, 5)), shop("d", "live", null)];
  const g = growthSeries(shops, 3, NOW);
  assert.equal(g.labels.length, 3);
  assert.deepEqual(g.values, [0, 1, 2]);
});

test("liveCurve counts live shops that existed by each month and adds the older ones", () => {
  const shops = [shop("a", "live", at(2026, 11, 2)), shop("b", "live", at(2026, 10, 5)), shop("c", "paused", at(2026, 9, 1))];
  assert.deepEqual(liveCurve(shops, 3, NOW, 2), [0, 1, 2]);
  // 5 live shops in total but only 2 in the list: 3 older shops count in every month
  assert.deepEqual(liveCurve(shops, 3, NOW, 5), [3, 4, 5]);
});

test("newThisMonth only counts shops created in the current month", () => {
  const shops = [shop("a", "live", at(2026, 11, 2)), shop("b", "live", at(2026, 10, 30)), shop("c", "live", null)];
  assert.equal(newThisMonth(shops, NOW), 1);
});

test("adsCounts: live needs switch on and today inside the dates", () => {
  const ads = [
    { active: true, start: "", end: "" },
    { active: true, start: "2026-12-01", end: "2026-12-31" },
    { active: true, start: "2027-01-01", end: "" },
    { active: true, start: "", end: "2026-11-30" },
    { active: false, start: "", end: "" },
  ];
  assert.deepEqual(adsCounts(ads, "2026-12-20"), { live: 2, total: 5 });
  assert.deepEqual(adsCounts([], "2026-12-20"), { live: 0, total: 0 });
});