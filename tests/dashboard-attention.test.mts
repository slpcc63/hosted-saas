import assert from "node:assert/strict";
import test from "node:test";

import { buildCadenceAttention } from "../lib/cadence-dashboard-attention.ts";
import { buildSentinelAttention } from "../lib/sentinel-dashboard-attention.ts";

const appPath = (path: string) => `/app${path}`;
const sentinelBase = { hasPlan: true, squareConnected: true, squareMissingScopes: 0, answersToReview: 0, activeWithoutEmail: 0 };

test("Sentinel: nothing to show when everything is in place", () => {
  assert.deepEqual(buildSentinelAttention(sentinelBase, { appPath }), []);
});

test("Sentinel: answers to review come first, with a primary button to the inbox", () => {
  const items = buildSentinelAttention({ ...sentinelBase, answersToReview: 3, activeWithoutEmail: 2 }, { appPath });
  assert.equal(items.length, 2);
  assert.match(items[0].message, /3 answers are waiting/);
  assert.deepEqual(items[0].action, { label: "Review", href: "/app/time-card-manager?tab=inbox", primary: true });
  assert.equal(items[1].action.href, "/app/time-card-manager?tab=team");
});

test("Sentinel: without a plan, only answers to review are shown (setup lives on the Sentinel page)", () => {
  assert.deepEqual(buildSentinelAttention({ ...sentinelBase, hasPlan: false, squareConnected: false, activeWithoutEmail: 4 }, { appPath }), []);
});

test("Sentinel: missing Square connection points to Settings", () => {
  const items = buildSentinelAttention({ ...sentinelBase, squareConnected: false }, { appPath });
  assert.deepEqual(items[0].action, { label: "Connect Square", href: "/app/time-card-manager?tab=settings" });
});

test("Cadence: failed emails and missing emails each get a line; nothing before Square is connected", () => {
  const items = buildCadenceAttention({ squareConnected: true, emailsFailed: 1, needsContact: 2 }, { appPath });
  assert.equal(items.length, 2);
  assert.match(items[0].message, /1 calendar setup email didn't go through/);
  assert.match(items[1].message, /2 people have no email/);
  assert.deepEqual(buildCadenceAttention({ squareConnected: false, emailsFailed: 5, needsContact: 5 }, { appPath }), []);
});
