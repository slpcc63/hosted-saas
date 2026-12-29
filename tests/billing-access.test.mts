import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { blocksNewCheckout, subscriptionGivesAccess, type AccessPolicy } from "../packages/billing/access-rule.ts";
import { readStripeSubscription } from "../packages/billing/stripe-sync.ts";
import { getSubscriptionIdFromEvent, verifyStripeSignature } from "../packages/billing/stripe-webhook.ts";

const now = new Date("2027-01-10T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
const policy: AccessPolicy = { paymentGraceDays: 7, cancelledPlanStops: "at_period_end" };
const paid = { accessEndsAt: null, pastDueSince: null, status: "active", stripeSubscriptionId: "sub_1" };

test("only started, unfinished subscriptions give access", () => {
  for (const status of ["active", "trialing"]) {
    assert.equal(subscriptionGivesAccess({ ...paid, status }, now, policy), true, status);
  }
  for (const status of ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", "something_new"]) {
    assert.equal(subscriptionGivesAccess({ ...paid, status }, now, policy), false, status);
  }
});

test("a failed payment keeps access only for the grace days", () => {
  const failed = (days: number) => ({ ...paid, status: "past_due", pastDueSince: daysAgo(days) });
  assert.equal(subscriptionGivesAccess(failed(6.9), now, policy), true);
  assert.equal(subscriptionGivesAccess(failed(7), now, policy), false);
  assert.equal(subscriptionGivesAccess(failed(0), now, { ...policy, paymentGraceDays: 0 }), false);
  assert.equal(subscriptionGivesAccess(failed(20), now, { ...policy, paymentGraceDays: 30 }), true);
});

test("a cancelled plan runs to its end date, or stops right away if the setting says so", () => {
  const cancelled = { ...paid, accessEndsAt: daysAgo(-3) };
  assert.equal(subscriptionGivesAccess(cancelled, now, policy), true);
  assert.equal(subscriptionGivesAccess({ ...cancelled, accessEndsAt: now }, now, policy), false);
  assert.equal(subscriptionGivesAccess(cancelled, now, { ...policy, cancelledPlanStops: "right_away" }), false);
});

test("a free level follows its own end date, whatever the cancel setting is", () => {
  const free = { ...paid, stripeSubscriptionId: null, accessEndsAt: daysAgo(-3) };
  assert.equal(subscriptionGivesAccess(free, now, { ...policy, cancelledPlanStops: "right_away" }), true);
  assert.equal(subscriptionGivesAccess({ ...free, accessEndsAt: daysAgo(1) }, now, policy), false);
  assert.equal(subscriptionGivesAccess({ ...free, accessEndsAt: null }, now, policy), true);
});

test("free and cancelled customers can buy; open Stripe subscriptions can't be bought twice", () => {
  assert.equal(blocksNewCheckout({ status: "active", stripeSubscriptionId: null }), false);
  assert.equal(blocksNewCheckout({ status: "canceled", stripeSubscriptionId: "sub_1" }), false);
  for (const status of ["active", "trialing", "past_due", "unpaid", "paused"]) {
    assert.equal(blocksNewCheckout({ status, stripeSubscriptionId: "sub_1" }), true, status);
  }
});

test("only a fresh message signed with our secret is accepted", () => {
  const payload = '{"id":"evt_1"}';
  const t = Math.floor(now.getTime() / 1000);
  const sign = (secret: string, time = t) =>
    createHmac("sha256", secret).update(`${time}.${payload}`).digest("hex");
  const check = (header: string, extra = {}) =>
    verifyStripeSignature({ header, now, payload, secret: "whsec_a", ...extra });

  assert.equal(check(`t=${t},v1=${sign("whsec_a")}`), true);
  assert.equal(check(`t=${t}, v1=${sign("whsec_old")},v1=${sign("whsec_a")},v0=junk,payload=ab`), true, "secret being replaced");
  assert.equal(check(`t=${t},v1=${sign("whsec_b")}`), false, "wrong secret");
  assert.equal(check(`t=${t},v0=${sign("whsec_a")}`), false, "v0 is never valid");
  assert.equal(check(`t=${t},v1=${sign("whsec_a")}`, { payload: `${payload} ` }), false, "changed body");
  assert.equal(check(`t=${t - 301},v1=${sign("whsec_a", t - 301)}`), false, "too old");
  assert.equal(check(`t=${t},v1=${sign("")}`, { secret: "" }), false, "no secret set");
  assert.equal(check(""), false);
});

test("subscription events are read in both of Stripe's formats", () => {
  assert.equal(getSubscriptionIdFromEvent({ type: "customer.subscription.deleted", data: { object: { id: "sub_1" } } }), "sub_1");
  assert.equal(getSubscriptionIdFromEvent({ type: "v1.customer.subscription.updated", related_object: { id: "sub_2" } }), "sub_2");
  assert.equal(getSubscriptionIdFromEvent({ type: "invoice.paid", data: { object: { id: "in_1" } } }), null);
  assert.equal(getSubscriptionIdFromEvent(null), null);
});

test("dates are read from old and new Stripe subscription shapes", () => {
  const base = { customer: "cus_1", id: "sub_1", status: "active" };
  const end = 1_800_000_000;
  const oldShape = readStripeSubscription({ ...base, cancel_at_period_end: true, current_period_end: end, items: { data: [{}] } });
  const newShape = readStripeSubscription({ ...base, cancel_at: end, cancel_at_period_end: false, items: { data: [{ current_period_end: end }] } });
  for (const facts of [oldShape, newShape]) {
    assert.equal(facts.renewalDate?.getTime(), end * 1000);
    assert.equal(facts.accessEndsAt?.getTime(), end * 1000);
    assert.equal(facts.autoRenew, false);
  }
  assert.equal(readStripeSubscription({ ...base, items: { data: [{ current_period_end: end }] } }).accessEndsAt, null);
});
