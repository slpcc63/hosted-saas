import { db } from "@/lib/db";
import { getStripeSubscription, isStripeConfigured } from "@/packages/billing/stripe";
import { syncStripeSubscription } from "@/packages/billing/stripe-sync";
import { getSubscriptionIdFromEvent, verifyStripeSignature } from "@/packages/billing/stripe-webhook";

export const dynamic = "force-dynamic";

// Stripe calls this when a subscription starts, renews, fails to renew, or is cancelled.
// Any answer other than 2xx makes Stripe try again later (for up to three days in live mode).
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";

  if (!secret || !isStripeConfigured()) {
    return new Response("Stripe updates are not set up", { status: 503 });
  }

  const payload = await request.text();

  if (!verifyStripeSignature({ header: request.headers.get("stripe-signature") ?? "", payload, secret })) {
    return new Response("Invalid Stripe signature", { status: 400 });
  }

  const subscriptionId = getSubscriptionIdFromEvent(JSON.parse(payload));

  if (!subscriptionId) {
    return Response.json({ outcome: "ignored", reason: "unused_event" });
  }

  try {
    const result = await syncStripeSubscription(db, getStripeSubscription, subscriptionId);

    if (result.outcome === "plan_missing") {
      console.error("Stripe subscription has no matching plan", { subscriptionId });
      return Response.json(result, { status: 500 });
    }

    return Response.json(result);
  } catch (error) {
    console.error("Stripe update failed", { error, subscriptionId });
    return new Response("Stripe update failed", { status: 500 });
  }
}
