import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { getPublishedSeedMarketingProducts, seedProducts } from "../lib/catalog-data.ts";
import { freeLevelFromPlan, freeLevelPlanNames } from "../packages/billing/free-levels.ts";

const root = new URL("../", import.meta.url);

function sourceFiles(folder: string): string[] {
  return readdirSync(new URL(folder, root), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sourceFiles(`${folder}${entry.name}/`)
      : /\.tsx?$/.test(entry.name) ? [`${folder}${entry.name}`] : []
  );
}

test("only the approved files can send a real email or text", () => {
  const allowed: Record<string, string[]> = {
    // Everything Sentinel sends goes through here, where Dry Run is checked.
    "lib/sentinel-delivery.ts": ["sendTransactionalEmail", "sendTwilioMessage"],
    "lib/email.ts": ["sendTransactionalEmail", "api.resend.com"],
    "lib/twilio.ts": ["sendTwilioMessage", "api.twilio.com"],
    // Not Sentinel: Cadence feed emails and password resets.
    "lib/square-calendar-sink-delivery.ts": ["sendTransactionalEmail"],
    "packages/identity/auth-recovery.ts": ["sendTransactionalEmail"]
  };
  const found: Record<string, string[]> = {};
  for (const file of ["lib/", "app/", "packages/", "components/", "products/"].flatMap(sourceFiles)) {
    const source = readFileSync(new URL(file, root), "utf8");
    const uses = ["sendTransactionalEmail", "sendTwilioMessage", "api.resend.com", "api.twilio.com"].filter((name) => source.includes(name));
    if (uses.length) found[file] = uses.sort();
  }
  assert.deepEqual(found, Object.fromEntries(Object.entries(allowed).map(([file, uses]) => [file, uses.sort()])));
});

test("the free levels exist in the catalog, cost nothing and can't be bought or advertised", () => {
  const sentinel = seedProducts.find((product) => product.slug === "square-time-card-manager")!;
  for (const name of Object.values(freeLevelPlanNames)) {
    const plan = sentinel.plans!.find((entry) => entry.name === name);
    assert.ok(plan, `${name} is missing from the catalog`);
    assert.equal(plan.price, 0);
    assert.equal(plan.isActive, false);
    assert.equal(plan.stripePriceLookupKey, null);
    assert.equal(plan.textingEnabled, true);
  }
  const published = getPublishedSeedMarketingProducts().find((product) => product.slug === sentinel.slug)!;
  assert.equal(published.planCount, 2);
  assert.equal(published.monthlyStartingPrice, 79);
});

test("only the two free plans count as a free level", () => {
  assert.equal(freeLevelFromPlan("Dry Run"), "dry_run");
  assert.equal(freeLevelFromPlan("Preview"), "preview");
  for (const name of ["Operations", "Scale", "", null, undefined]) assert.equal(freeLevelFromPlan(name), null);
});
