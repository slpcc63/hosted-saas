import assert from "node:assert/strict";
import test from "node:test";

import { adjacentDay, managerDate, managerProgress, managerStatus } from "../packages/closeout-core/index.ts";

test("only a single real calendar date replaces today", () => {
  const today = "2026-12-28";
  assert.equal(managerDate("2024-02-29", today), "2024-02-29");
  for (const input of [undefined, "", ["2026-01-01"], "2026-2-03", "2026-02-31", "2025-02-29", "2026-13-01", "0000-01-01"]) {
    assert.equal(managerDate(input, today), today);
  }
});

test("day links cross month and year boundaries in both directions", () => {
  for (const [first, second] of [["2024-02-29", "2024-03-01"], ["2026-12-31", "2027-01-01"]]) {
    assert.equal(adjacentDay(first, 1), second);
    assert.equal(adjacentDay(second, -1), first);
  }
});

test("checklist statuses use the owner's labels", () => {
  assert.deepEqual(managerStatus, { open: "In progress", complete: "Finished", clocked_out: "Clocked out" });
});

test("progress includes items left with a note", () => {
  assert.equal(managerProgress([]), "0 of 0 done");
  assert.equal(managerProgress([{ status: "done" }, { status: "not_done" }, { status: "open" }]), "2 of 3 done");
});
