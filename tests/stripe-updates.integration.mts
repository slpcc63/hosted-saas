// Stripe updates end to end against a real (local, throwaway) database and a fake Stripe:
// signed message -> webhook route -> subscriptions row -> the shared access check.
//   BILLING_TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/billing_test
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test, { after, beforeEach } from "node:test";

const databaseUrl = process.env.BILLING_TEST_DATABASE_URL;
const skip = databaseUrl ? false : "BILLING_TEST_DATABASE_URL is not configured";

if (databaseUrl) {
  const parsed = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "local database only");
  assert.match(parsed.pathname.slice(1), /^billing_test/);
}

for (const key of ["DATABASE_URL_UNPOOLED", "SLPCC63_PRODUCT_RUNTIME", "TCM_QA_HOST", "TCM_QA_APP_ORIGIN", "TCM_QA_DATABASE_URL"]) {
  delete process.env[key];
}
process.env.DATABASE_URL = databaseUrl ?? "postgres://unused@127.0.0.1:1/unused";
process.env.STRIPE_SECRET_KEY = "sk_test_fake";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_fake";

type FakeSubscription = Record<string, unknown> & { id: string };
const stripe = new Map<string, FakeSubscription>();
const requests: string[] = [];

globalThis.fetch = (async (input: unknown) => {
  const url = String(input);
  requests.push(url);
  const id = url.match(/^https:\/\/api\.stripe\.com\/v1\/subscriptions\/(\w+)$/)?.[1];
  const found = id ? stripe.get(id) : undefined;
  return found ? Response.json(found) : new Response("not found", { status: 404 });
}) as typeof fetch;

const { db } = await import("@/lib/db");
const { POST } = await import("@/app/api/webhooks/stripe/route");
const { getActiveSubscriptionForProduct } = await import("@/packages/billing/subscriptions");

const customer = "11111111-1111-4111-8111-111111111111";
const product = "33333333-3333-4333-8333-333333333333";
const plans = {
  free: "44444444-4444-4444-8444-444444444440",
  basic: "44444444-4444-4444-8444-444444444441",
  plus: "44444444-4444-4444-8444-444444444442"
};
const inDays = (days: number) => Math.floor(Date.now() / 1000) + days * 86_400;

function setStripe(id: string, change: Record<string, unknown> = {}, lookupKey = "basic_monthly") {
  stripe.set(id, {
    cancel_at: null,
    cancel_at_period_end: false,
    customer: "cus_1",
    items: { data: [{ current_period_end: inDays(30), price: { lookup_key: lookupKey } }] },
    metadata: {},
    status: "active",
    ...change,
    id
  });
}

async function send(id: string, type = "customer.subscription.updated", secret = "whsec_fake") {
  const body = JSON.stringify({ data: { object: { id } }, id: "evt_1", type });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return POST(new Request("http://localhost/api/webhooks/stripe", {
    body, headers: { "stripe-signature": `t=${t},v1=${v1}` }, method: "POST"
  }));
}

const access = () => getActiveSubscriptionForProduct({ customerId: customer, productSlug: "example" });
const rows = async () => (await db.query(`select * from public.subscriptions order by created_at`)).rows;

after(async () => {
  await db.end();
});

beforeEach(async () => {
  if (skip) return;
  stripe.clear();
  requests.length = 0;
  await db.query(`truncate public.subscriptions, public.plans, public.products, public.customer_profiles cascade`);
  await db.query(`insert into public.customer_profiles (id, user_id, email, stripe_customer_id) values ($1, 'user-1', 'owner@example.test', 'cus_1')`, [customer]);
  await db.query(`insert into public.products (id, title, slug, category, pricing_model) values ($1, 'Example', 'example', 'x', 'subscription')`, [product]);
  await db.query(
    `insert into public.plans (id, product_id, name, price, billing_interval, stripe_price_lookup_key, is_active) values
       ($2, $1, 'Free', 0, 'monthly', null, false), ($3, $1, 'Basic', 10, 'monthly', 'basic_monthly', true), ($4, $1, 'Plus', 20, 'monthly', 'plus_monthly', true)`,
    [product, plans.free, plans.basic, plans.plus]
  );
});

test("start, fail, recover, schedule a cancel, end", { skip }, async () => {
  setStripe("sub_1");
  assert.equal((await send("sub_1", "customer.subscription.created")).status, 200);
  assert.equal((await access())?.planName, "Basic");

  setStripe("sub_1", { status: "past_due" });
  await send("sub_1");
  assert.equal((await access())?.status, "past_due", "keeps access during the grace period");
  const since = (await rows())[0].past_due_since;
  await send("sub_1");
  assert.deepEqual((await rows())[0].past_due_since, since, "a repeated message doesn't restart the grace period");

  await db.query(`update public.subscriptions set past_due_since = now() - interval '60 days'`);
  assert.equal(await access(), null, "access stops after the grace period with no further message");

  setStripe("sub_1");
  await send("sub_1");
  assert.equal((await access())?.status, "active", "paying switches it back on");
  assert.equal((await rows())[0].past_due_since, null);

  setStripe("sub_1", { cancel_at: inDays(10) });
  await send("sub_1");
  assert.equal((await access())?.autoRenew, false, "still on until the paid period ends");

  setStripe("sub_1", { canceled_at: inDays(0), status: "canceled" });
  await send("sub_1", "customer.subscription.deleted");
  assert.equal(await access(), null);
  assert.equal((await rows()).length, 1);
});

test("an old message arriving late can't switch a cancelled plan back on", { skip }, async () => {
  setStripe("sub_1");
  await send("sub_1");
  setStripe("sub_1", { status: "canceled" });
  await send("sub_1", "customer.subscription.deleted");
  await send("sub_1", "customer.subscription.created");
  assert.equal(await access(), null);
});

test("messages arriving at the same moment create one subscription", { skip }, async () => {
  setStripe("sub_1");
  const answers = await Promise.all(Array.from({ length: 6 }, () => send("sub_1")));
  assert.deepEqual(answers.map((answer) => answer.status), [200, 200, 200, 200, 200, 200]);
  assert.equal((await rows()).length, 1);
});

test("changing plan in Stripe changes the plan here", { skip }, async () => {
  setStripe("sub_1");
  await send("sub_1");
  setStripe("sub_1", {}, "plus_monthly");
  await send("sub_1");
  assert.equal((await access())?.planName, "Plus");
  setStripe("sub_1", {}, "retired_price");
  await send("sub_1");
  assert.equal((await access())?.planName, "Plus", "an unknown price keeps the plan they had");
});

test("a free level becomes the paid plan and keeps its settings", { skip }, async () => {
  await db.query(
    `insert into public.subscriptions (customer_id, product_id, plan_id, billing_status, auto_renew, access_ends_at, custom_settings)
     values ($1, $2, $3, 'complimentary', false, now() - interval '1 day', '{"sender":"team","testAccess":true}')`,
    [customer, product, plans.free]
  );
  assert.equal(await access(), null, "the free month is over");

  setStripe("sub_1", { status: "incomplete" });
  await send("sub_1", "customer.subscription.created");
  assert.equal((await rows())[0].stripe_subscription_id, null, "an unpaid checkout changes nothing");

  setStripe("sub_1");
  await send("sub_1");
  const active = await access();
  assert.equal(active?.planName, "Basic");
  assert.equal(active?.accessEndsAt, null);
  assert.deepEqual(active?.customSettings, { sender: "team" });
  assert.equal((await rows()).length, 1);
});

test("a cancelled customer who comes back gets a new subscription with their old settings", { skip }, async () => {
  setStripe("sub_1", { status: "active" });
  await send("sub_1");
  await db.query(`update public.subscriptions set custom_settings = '{"sender":"team"}'`);
  setStripe("sub_1", { status: "canceled" });
  await send("sub_1", "customer.subscription.deleted");

  setStripe("sub_2");
  await send("sub_2", "customer.subscription.created");
  await send("sub_1", "customer.subscription.deleted");
  assert.equal((await access())?.stripeSubscriptionId, "sub_2");
  assert.deepEqual((await access())?.customSettings, { sender: "team" });
});

test("a paid subscription wins over a newer free one, and the free one still works if it lapses", { skip }, async () => {
  setStripe("sub_1");
  await send("sub_1");
  await db.query(`insert into public.subscriptions (customer_id, product_id, plan_id) values ($1, $2, $3)`, [customer, product, plans.free]);
  assert.equal((await access())?.planName, "Basic");
  setStripe("sub_1", { status: "unpaid" });
  await send("sub_1");
  assert.equal((await access())?.planName, "Free");
});

test("bad signatures, strangers, unused events and Stripe errors change nothing", { skip }, async () => {
  setStripe("sub_1");
  assert.equal((await send("sub_1", undefined, "whsec_wrong")).status, 400);
  assert.equal(requests.length, 0, "Stripe isn't even asked");
  assert.equal((await send("sub_1", "invoice.paid")).status, 200);

  setStripe("sub_other", { customer: "cus_stranger" });
  assert.deepEqual(await (await send("sub_other")).json(), { outcome: "ignored", reason: "unknown_customer" });

  assert.equal((await send("sub_missing")).status, 500, "Stripe will retry");
  setStripe("sub_2", {}, "no_such_price");
  assert.equal((await send("sub_2")).status, 500, "a paying customer without a plan is never silently dropped");
  assert.equal((await rows()).length, 0);
});

test("without the signing secret the address refuses everything", { skip }, async () => {
  delete process.env.STRIPE_WEBHOOK_SECRET;
  try {
    assert.equal((await send("sub_1")).status, 503);
  } finally {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_fake";
  }
});
