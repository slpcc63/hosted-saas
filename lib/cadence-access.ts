import "server-only";

import { getActiveSubscriptionForProduct } from "@/packages/billing/subscriptions";

// Cadence is for subscribers only. The rule for who counts as a subscriber (grace period after a failed
// payment, cancellation, free levels, test access) lives in the shared billing check; Cadence only asks it.
export const cadenceProductSlug = "square-calendar-sink";

export async function hasCadenceAccess(customerId: string) {
  const subscription = await getActiveSubscriptionForProduct({
    customerId,
    productSlug: cadenceProductSlug
  });
  return Boolean(subscription);
}
