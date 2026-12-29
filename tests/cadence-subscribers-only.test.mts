// Cadence is for subscribers only. These tests read the source (the app code is server-only),
// matching how the repo's other page/route tests check wiring.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { extensionRegistry } from "../lib/extension-registry.ts";
import { seedProducts } from "../lib/catalog-data.ts";

const source = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the access check asks the shared billing check about Cadence's own product id", async () => {
  const access = await source("lib/cadence-access.ts");
  const cadence = extensionRegistry.definitions.find((definition) => definition.displayName === "Cadence");
  assert.ok(access.includes(`cadenceProductSlug = "${cadence?.productSlug}"`));
  assert.ok(seedProducts.some((product) => product.slug === cadence?.productSlug));
  assert.match(access, /getActiveSubscriptionForProduct\(\{\s*customerId,\s*productSlug: cadenceProductSlug\s*\}\)/);
  // No billing rules of its own: grace periods and cancellations belong to the shared check.
  assert.doesNotMatch(access, /["'](past_due|canceled|cancelled|trialing|active)["']|\.status\b/);
});

test("the feed checks the subscription before any Square call and answers like a paused feed", async () => {
  const sink = await source("lib/square-calendar-sink.ts");
  const feed = sink.slice(sink.indexOf("export async function getSquareCalendarSinkFeed"));
  const gate = feed.indexOf("if (!(await hasCadenceAccess(settings.customerId))) {");
  assert.ok(gate > 0, "feed has the subscription gate");
  assert.match(feed.slice(gate), /^if \(!\(await hasCadenceAccess\(settings\.customerId\)\)\) \{\s*return null;/);
  assert.ok(gate < feed.indexOf("getValidSquareConnection"), "gate runs before the Square connection is used");
});

test("the employee setup page shows the paused wording without a subscription", async () => {
  const page = await source("app/app/calendar-sink/subscribe/[token]/page.tsx");
  assert.match(page, /feedState === "active" && !\(await hasCadenceAccess\(settings\.customerId\)\) \? "paused" : feedState/);
});

test("creating, sending and re-enabling need a plan; pausing, deleting and disconnecting never do", async () => {
  const actions = await source("app/app/calendar-sink/actions.ts");
  const body = (name: string) => {
    const start = actions.indexOf(`export async function ${name}`);
    const next = actions.indexOf("export async function", start + 1);
    return actions.slice(start, next === -1 ? undefined : next);
  };
  for (const name of [
    "createSquareCalendarSinkFeedAction",
    "createMissingSquareCalendarSinkFeedsAction",
    "resendSquareCalendarSinkFeedAction",
    "rotateSquareCalendarSinkFeedAction"
  ]) {
    assert.match(body(name), /await getCalendarSinkActionContext\(\);/, name);
  }
  assert.match(body("setSquareCalendarSinkEnabledAction"), /getCalendarSinkActionContext\(\{ requireSubscription: enabled \}\)/);
  for (const name of ["deleteSquareCalendarSinkFeedAction", "disconnectSquareCalendarSinkAction"]) {
    assert.match(body(name), /getCalendarSinkActionContext\(\{ requireSubscription: false \}\)/, name);
  }
  assert.match(actions, /\(options\.requireSubscription \?\? true\) && !\(await hasCadenceAccess\(customer\.id\)\)/);
  assert.match(actions, /redirect\(`\$\{redirectTo\}\?error=subscription_required`\)/);
});

test("the manager page tells a customer without a plan that calendars are paused", async () => {
  const page = await source("app/app/calendar-sink/manager-page.tsx");
  assert.match(page, /!overview\.hasAccess \?/);
  assert.ok(page.includes("Cadence needs an active plan. Employee calendars are paused until you choose one."));
});
