import assert from "node:assert/strict";
import test from "node:test";

import {
  grantTestAccess,
  isTestAccessAllowed,
  revokeTestAccess
} from "../packages/billing/complimentary-access.ts";

test("test access is allowed in QA (Vercel preview) and local development only", () => {
  assert.equal(isTestAccessAllowed({ VERCEL_ENV: "preview" }), true);
  assert.equal(isTestAccessAllowed({ NODE_ENV: "development" }), true);
  assert.equal(isTestAccessAllowed({ VERCEL_ENV: "production" }), false);
  assert.equal(isTestAccessAllowed({ VERCEL_ENV: "production", NODE_ENV: "development" }), false);
  assert.equal(isTestAccessAllowed({ VERCEL_ENV: "development", NODE_ENV: "development" }), false);
  assert.equal(isTestAccessAllowed({ NODE_ENV: "production" }), false);
  assert.equal(isTestAccessAllowed({}), false);
});

test("grant and revoke refuse in production before touching the database", async () => {
  const calls: string[] = [];
  const query = async (statement: string) => {
    calls.push(statement);
    return { rows: [] };
  };
  const production = { VERCEL_ENV: "production" };

  await assert.rejects(
    grantTestAccess(query, { customerEmail: "a@example.test", grantedByUserId: "u", planId: "p" }, production),
    /only be granted in QA or local development/
  );
  await assert.rejects(
    revokeTestAccess(query, { subscriptionId: "s" }, production),
    /only be granted in QA or local development/
  );
  assert.equal(calls.length, 0);
});
