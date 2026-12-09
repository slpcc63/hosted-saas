// QA test access against a real (local, throwaway) database: a grant makes
// Sentinel's own access check pass, removal makes it fail again, and paid
// subscriptions can never be removed through it.
//   SENTINEL_CHAR_DATABASE_URL=postgres://postgres@127.0.0.1:5432/sentinel_char
//   SENTINEL_CHAR_CONFIRM_DATABASE=sentinel_char
import assert from "node:assert/strict";
import test, { after, beforeEach } from "node:test";

const databaseUrl = process.env.SENTINEL_CHAR_DATABASE_URL;
const skip = databaseUrl ? false : "SENTINEL_CHAR_DATABASE_URL is not configured";

if (databaseUrl) {
  const parsed = new URL(databaseUrl);
  const name = parsed.pathname.slice(1);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "local database only");
  assert.match(name, /^sentinel_char/);
  assert.equal(process.env.SENTINEL_CHAR_CONFIRM_DATABASE, name);
}

for (const key of ["DATABASE_URL_UNPOOLED", "SLPCC63_PRODUCT_RUNTIME", "TCM_QA_HOST", "TCM_QA_APP_ORIGIN", "TCM_QA_DATABASE_URL"]) {
  delete process.env[key];
}
process.env.DATABASE_URL = databaseUrl ?? "postgres://unused@127.0.0.1:1/unused";

const { db } = await import("@/lib/db");
const access = await import("@/packages/billing/complimentary-access");
const { getTimeCardManagerEntitlement } = await import("@/lib/square-time-card-manager");

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const qa = { VERCEL_ENV: "preview" };
const ids = {
  customer: "11111111-1111-4111-8111-111111111111",
  product: "33333333-3333-4333-8333-333333333333",
  plan: "44444444-4444-4444-8444-444444444444"
};

after(async () => {
  await db.end();
});

beforeEach(async () => {
  if (skip) return;
  await db.query(`truncate public.subscriptions, public.plans, public.products, public.customer_profiles cascade`);
  await db.query(
    `insert into public.customer_profiles (id, user_id, email, company_name, status)
     values ($1, 'user-1', 'Owner@Example.test', 'Corner Cafe', 'active')`, [ids.customer]
  );
  await db.query(
    `insert into public.products (id, title, slug, category, pricing_model, status, published)
     values ($1, 'Sentinel', 'square-time-card-manager', 'square_plugin', 'subscription', 'active', true)`, [ids.product]
  );
  await db.query(
    `insert into public.plans (id, product_id, name, price, billing_interval, texting_enabled, monthly_text_limit)
     values ($1, $2, 'Scale', 149, 'monthly', true, 500)`, [ids.plan, ids.product]
  );
});

test("a grant switches Sentinel on; removing it switches Sentinel off", { skip }, async () => {
  assert.equal(await getTimeCardManagerEntitlement(ids.customer), null, "no access before the grant");

  const granted = await access.grantTestAccess(query, { customerEmail: " owner@example.TEST ", grantedByUserId: "admin-1", planId: ids.plan }, qa);
  assert.equal(granted.created, true);
  assert.equal(granted.customerId, ids.customer);

  const entitlement = await getTimeCardManagerEntitlement(ids.customer);
  assert.ok(entitlement, "Sentinel's own access check now passes");
  assert.equal(entitlement.packageName, "Scale");
  assert.equal(entitlement.textingEnabled, true);

  const row = (await db.query(
    `select status, billing_status, stripe_subscription_id, auto_renew, custom_settings ->> 'testAccess' as test_access,
            custom_settings ->> 'grantedByUserId' as granted_by
     from public.subscriptions where id = $1`, [granted.subscriptionId]
  )).rows[0];
  assert.deepEqual(row, { status: "active", billing_status: "complimentary", stripe_subscription_id: null, auto_renew: false, test_access: "true", granted_by: "admin-1" });

  const again = await access.grantTestAccess(query, { customerEmail: "owner@example.test", grantedByUserId: "admin-1", planId: ids.plan }, qa);
  assert.deepEqual(again, { created: false, customerId: ids.customer, subscriptionId: granted.subscriptionId });

  const listed = await access.listTestAccessGrants(query);
  assert.equal(listed.length, 1);
  assert.equal(listed[0]!.email, "Owner@Example.test");

  assert.deepEqual(await access.revokeTestAccess(query, { subscriptionId: granted.subscriptionId }, qa), { revoked: true });
  assert.equal(await getTimeCardManagerEntitlement(ids.customer), null, "access is gone after removal");
  assert.deepEqual(await access.revokeTestAccess(query, { subscriptionId: granted.subscriptionId }, qa), { revoked: false });
  assert.equal((await access.listTestAccessGrants(query)).length, 0);
});

test("a paid (Stripe) subscription is never removed through test access", { skip }, async () => {
  const paid = (await db.query(
    `insert into public.subscriptions (customer_id, product_id, plan_id, status, stripe_subscription_id)
     values ($1, $2, $3, 'active', 'sub_paid') returning id`, [ids.customer, ids.product, ids.plan]
  )).rows[0]!.id;

  const granted = await access.grantTestAccess(query, { customerEmail: "owner@example.test", grantedByUserId: "admin-1", planId: ids.plan }, qa);
  assert.deepEqual(granted, { created: false, customerId: ids.customer, subscriptionId: String(paid) });

  assert.deepEqual(await access.revokeTestAccess(query, { subscriptionId: String(paid) }, qa), { revoked: false });
  const status = (await db.query(`select status from public.subscriptions where id = $1`, [paid])).rows[0]!.status;
  assert.equal(status, "active");
  assert.equal((await access.listTestAccessGrants(query)).length, 0, "paid subscriptions are not listed as test access");
});

test("grant errors are plain", { skip }, async () => {
  await assert.rejects(
    access.grantTestAccess(query, { customerEmail: "nobody@example.test", grantedByUserId: "a", planId: ids.plan }, qa),
    /No account uses that email/
  );
  await assert.rejects(
    access.grantTestAccess(query, { customerEmail: "owner@example.test", grantedByUserId: "a", planId: "00000000-0000-4000-8000-000000000000" }, qa),
    /That plan was not found/
  );
  assert.equal((await db.query(`select count(*)::int as n from public.subscriptions`)).rows[0]!.n, 0);
});
