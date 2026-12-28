import { redirect } from "next/navigation";

import { requireCurrentCustomer } from "@/packages/identity/customers";
import { getPublicRouting } from "@/lib/request-routing";
import { ensureSeedCatalog } from "@/lib/seed";
import { db } from "@/lib/db";
import {
  getStripeCheckoutSession,
  getStripeSubscription,
  isStripeConfigured
} from "@/packages/billing/stripe";
import { syncStripeSubscription } from "@/packages/billing/stripe-sync";

type BillingSuccessPageProps = {
  searchParams?: Promise<{
    session_id?: string;
  }>;
};

export default async function BillingSuccessPage({ searchParams }: BillingSuccessPageProps) {
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/subscriptions" : "/app/subscriptions";
  const { customer } = await requireCurrentCustomer(redirectTo);
  const params = await searchParams;
  const sessionId = String(params?.session_id ?? "").trim();

  if (!sessionId || !isStripeConfigured()) {
    redirect(`${redirectTo}?error=stripe_checkout_failed`);
  }

  await ensureSeedCatalog();

  const checkoutSession = await getStripeCheckoutSession(sessionId);
  const stripeSubscriptionId = checkoutSession.subscription;
  const checkoutBelongsToCustomer =
    Boolean(customer.stripeCustomerId) &&
    checkoutSession.customer === customer.stripeCustomerId &&
    checkoutSession.metadata?.customerId === customer.id;
  const checkoutIsPaid =
    checkoutSession.status === "complete" && checkoutSession.payment_status === "paid";

  if (!stripeSubscriptionId || !checkoutBelongsToCustomer || !checkoutIsPaid) {
    redirect(`${redirectTo}?error=stripe_checkout_failed`);
  }

  // Records what Stripe says now, so reopening an old success link can't switch a cancelled plan
  // back on. Stripe's own update normally arrives too; whichever is second changes nothing.
  const result = await syncStripeSubscription(db, getStripeSubscription, stripeSubscriptionId);

  if (result.outcome === "plan_missing") {
    redirect(`${redirectTo}?error=stripe_plan_missing`);
  }

  const started =
    result.outcome === "saved" && (result.status === "active" || result.status === "trialing");

  redirect(`${redirectTo}?${started ? "saved=subscription" : "error=stripe_checkout_failed"}`);
}
