import { createHmac, timingSafeEqual } from "node:crypto";

// Stripe's documented manual check: https://docs.stripe.com/webhooks (verify manually).
const toleranceSeconds = 5 * 60;

export function verifyStripeSignature(input: {
  header: string;
  now?: Date;
  payload: string;
  secret: string;
}) {
  if (!input.secret) {
    return false;
  }

  const entries = input.header.split(",").map((entry) => {
    const separator = entry.indexOf("=");
    return [entry.slice(0, separator).trim(), entry.slice(separator + 1).trim()] as const;
  });
  const timestamp = entries.find(([key]) => key === "t")?.[1] ?? "";

  if (!/^\d+$/.test(timestamp)) {
    return false;
  }

  const expected = createHmac("sha256", input.secret).update(`${timestamp}.${input.payload}`).digest();
  // Several v1 entries are normal while the signing secret is being replaced.
  const matches = entries.some(([key, value]) => {
    const received = key === "v1" ? Buffer.from(value, "hex") : Buffer.alloc(0);
    return received.length === expected.length && timingSafeEqual(received, expected);
  });
  const ageSeconds = Math.abs((input.now ?? new Date()).getTime() / 1000 - Number(timestamp));

  return matches && ageSeconds <= toleranceSeconds;
}

const subscriptionEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed"
]);

// The subscription an event is about, or null if the app doesn't use that event. Reads both of
// Stripe's formats: "snapshot" (data.object) and "thin" (type prefixed v1., related_object).
export function getSubscriptionIdFromEvent(event: unknown) {
  const { data, related_object: related, type } = (event ?? {}) as {
    data?: { object?: { id?: unknown } };
    related_object?: { id?: unknown };
    type?: unknown;
  };

  if (typeof type !== "string" || !subscriptionEvents.has(type.replace(/^v1\./, ""))) {
    return null;
  }

  const id = data?.object?.id ?? related?.id;
  return typeof id === "string" && id.startsWith("sub_") ? id : null;
}
