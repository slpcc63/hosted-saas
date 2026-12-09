import assert from "node:assert/strict";
import test from "node:test";

import { dateColumnToText } from "../lib/time-card-date-column.ts";

test("a date column read as a Date object becomes YYYY-MM-DD, not 'Wed Dec 02'", () => {
  // node-postgres builds `date` values with the local-time constructor.
  assert.equal(dateColumnToText(new Date(2026, 11, 2)), "2026-12-02");
  assert.equal(dateColumnToText(new Date(2026, 0, 31)), "2026-01-31");
  assert.notEqual(String(new Date(2026, 11, 2)).slice(0, 10), "2026-12-02", "the old conversion was wrong");
});

test("text dates and timestamps keep their first ten characters", () => {
  assert.equal(dateColumnToText("2026-12-02"), "2026-12-02");
  assert.equal(dateColumnToText("2026-12-02T00:00:00.000Z"), "2026-12-02");
});

test("an invalid Date is refused", () => {
  assert.throws(() => dateColumnToText(new Date("nope")), /Invalid date value/);
});
