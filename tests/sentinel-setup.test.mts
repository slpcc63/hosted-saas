import assert from "node:assert/strict";
import test from "node:test";

import { buildSentinelSetup } from "../app/app/time-card-manager/sentinel-setup.ts";

const blank = {
  hasPlan: false,
  squareConnected: false,
  squareMissingScopes: 0,
  activeEmployees: 0,
  employeesWithEmail: 0,
  checkTimes: 0,
  missingPunchRulesOn: false
};

test("a new account starts at step 1 with nothing done", () => {
  const setup = buildSentinelSetup(blank);
  assert.equal(setup.doneCount, 0);
  assert.equal(setup.total, 4);
  assert.equal(setup.complete, false);
  assert.equal(setup.next, "plan");
});

test("Square with missing permissions is not done", () => {
  const setup = buildSentinelSetup({ ...blank, hasPlan: true, squareConnected: true, squareMissingScopes: 1 });
  assert.equal(setup.next, "square");
  assert.equal(setup.steps.find((step) => step.id === "square")?.action.label, "Reconnect Square");
});

test("team step counts people still missing an email", () => {
  const setup = buildSentinelSetup({ ...blank, hasPlan: true, squareConnected: true, activeEmployees: 14, employeesWithEmail: 5 });
  const team = setup.steps.find((step) => step.id === "team");
  assert.equal(team?.done, true);
  assert.match(team?.detail ?? "", /9 still need one/);
  assert.equal(setup.next, "schedule");
});

test("all four required steps done means setup is complete; the test step is optional", () => {
  const setup = buildSentinelSetup({
    ...blank,
    hasPlan: true,
    squareConnected: true,
    activeEmployees: 3,
    employeesWithEmail: 3,
    checkTimes: 1
  });
  assert.equal(setup.complete, true);
  assert.equal(setup.next, null);
  assert.equal(setup.steps.find((step) => step.id === "test")?.optional, true);
});
