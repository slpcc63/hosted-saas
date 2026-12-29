// The one rule for "does this subscription still give access?". Every product uses it through
// getActiveSubscriptionForProduct, so a change here changes all of them at once.

const dayInMs = 24 * 60 * 60 * 1000;

export type AccessPolicy = {
  // Days a customer keeps access after a payment fails. 0 = access stops right away.
  readonly paymentGraceDays: number;
  // When a customer cancels: keep access until the period they paid for ends, or stop right away.
  readonly cancelledPlanStops: "at_period_end" | "right_away";
};

// THE SETTINGS. Placeholder values suggested by Claude on 2026-12-28; the owner has not decided yet.
export const accessPolicy: AccessPolicy = {
  paymentGraceDays: 7,
  cancelledPlanStops: "at_period_end"
};

export type SubscriptionAccessFacts = {
  // Access stops at this moment whatever the status says. Null = no end date.
  accessEndsAt: Date | null;
  pastDueSince: Date | null;
  status: string;
  stripeSubscriptionId: string | null;
};

// When access ends because a payment failed, or null if it isn't ending for that reason.
export function getPaymentGraceEnd(
  facts: Pick<SubscriptionAccessFacts, "pastDueSince" | "status">,
  policy: AccessPolicy = accessPolicy
) {
  return facts.status === "past_due" && facts.pastDueSince
    ? new Date(facts.pastDueSince.getTime() + policy.paymentGraceDays * dayInMs)
    : null;
}

export function subscriptionGivesAccess(
  facts: SubscriptionAccessFacts,
  now: Date = new Date(),
  policy: AccessPolicy = accessPolicy
) {
  if (!["active", "trialing", "past_due"].includes(facts.status)) {
    return false;
  }

  if (facts.accessEndsAt) {
    // On a Stripe subscription an end date means the customer has cancelled.
    if (facts.stripeSubscriptionId && policy.cancelledPlanStops === "right_away") {
      return false;
    }

    if (facts.accessEndsAt <= now) {
      return false;
    }
  }

  const graceEnd = getPaymentGraceEnd(facts, policy);
  return !graceEnd || now < graceEnd;
}

// A customer whose Stripe subscription is still open must fix or change it in Stripe's billing
// page. Buying again would charge them twice. Free and cancelled plans don't block buying.
export function blocksNewCheckout(
  facts: Pick<SubscriptionAccessFacts, "status" | "stripeSubscriptionId">
) {
  return (
    Boolean(facts.stripeSubscriptionId) &&
    ["active", "trialing", "past_due", "unpaid", "paused"].includes(facts.status)
  );
}
