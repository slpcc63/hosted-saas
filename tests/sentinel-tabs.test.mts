import assert from "node:assert/strict";
import test from "node:test";

import { pickSentinelTab, sentinelTabs } from "../app/app/time-card-manager/sentinel-tabs.ts";

test("Sentinel opens on the Inbox by default", () => {
  assert.equal(pickSentinelTab({}), "inbox");
});

test("an explicit ?tab= wins; an unknown one falls back", () => {
  for (const tab of sentinelTabs) assert.equal(pickSentinelTab({ tab: tab.id, saved: "sender" }), tab.id);
  assert.equal(pickSentinelTab({ tab: "nope" }), "inbox");
});

test("after saving a form you land on the tab that form lives on", () => {
  assert.equal(pickSentinelTab({ saved: "approved" }), "inbox");
  assert.equal(pickSentinelTab({ saved: "employees_synced" }), "team");
  assert.equal(pickSentinelTab({ error: "employee_sync_failed" }), "team");
  assert.equal(pickSentinelTab({ saved: "confirmation_settings" }), "rules");
  assert.equal(pickSentinelTab({ saved: "schedule" }), "rules");
  assert.equal(pickSentinelTab({ saved: "settings_manual_only" }), "rules");
  assert.equal(pickSentinelTab({ saved: "sender" }), "settings");
  assert.equal(pickSentinelTab({ error: "square_scan_missing_scopes" }), "settings");
  assert.equal(pickSentinelTab({ error: "square_authorization_failed" }), "settings");
  assert.equal(pickSentinelTab({ error: "test_email_failed" }), "settings");
});

test("report filters open the Reports tab", () => {
  assert.equal(pickSentinelTab({ employee: "Sam" }), "reports");
  assert.equal(pickSentinelTab({ status: "approved" }), "reports");
});
