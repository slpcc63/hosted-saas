import assert from "node:assert/strict";
import test from "node:test";

import { buildCadenceDashboardSummary } from "../lib/cadence-dashboard-summary.ts";

const appPath = (path: string) => `/app${path}`;

test("Cadence card asks to connect Square when it isn't connected", () => {
  const summary = buildCadenceDashboardSummary({ squareConnected: false, calendarsTotal: 0, calendarsActive: 0 }, { appPath });
  assert.equal(summary.card.title, "Cadence");
  assert.equal(summary.card.statusLabel, "Square not connected");
  assert.deepEqual(summary.card.stats, []);
  assert.deepEqual(summary.card.actions, [{ label: "Connect Square", href: "/app/calendar-sink", primary: true }]);
});

test("Cadence card points to setup when connected with no calendars", () => {
  const summary = buildCadenceDashboardSummary({ squareConnected: true, calendarsTotal: 0, calendarsActive: 0 }, { appPath: (p) => p });
  assert.equal(summary.card.statusLabel, "Set up");
  assert.deepEqual(summary.card.actions, [{ label: "Set up calendars", href: "/calendar-sink", primary: true }]);
});

test("Cadence card counts live and paused calendars", () => {
  const summary = buildCadenceDashboardSummary({ squareConnected: true, calendarsTotal: 3, calendarsActive: 2 }, { appPath });
  assert.equal(summary.card.statusLabel, "Calendars live");
  assert.deepEqual(summary.card.stats, [
    { label: "Calendars live", value: "2" },
    { label: "Paused", value: "1" }
  ]);
  assert.equal(summary.card.actions[0].label, "Open Cadence");
});

test("no old product names on the Cadence card", () => {
  for (const facts of [
    { squareConnected: false, calendarsTotal: 0, calendarsActive: 0 },
    { squareConnected: true, calendarsTotal: 2, calendarsActive: 1 }
  ]) {
    const text = JSON.stringify(buildCadenceDashboardSummary(facts, { appPath }));
    assert.doesNotMatch(text, /Calendar Sync|Calendar Sink|SLPCC63/);
  }
});
