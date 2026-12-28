import type { Metadata } from "next";
import { AppFooter } from "@/components/doxle/app-footer";
import { PageHeader } from "@/components/doxle/page-header";
import { SiteHeader } from "@/components/site-header";
import { getDefaultManagedSenderEmail, getManagedSenderDomain } from "@/lib/email";
import {
  openBillingPortalAction,
  subscribeToPlanAction
} from "@/app/app/actions";
import { requireCurrentCustomer } from "@/packages/identity/customers";
import { blocksNewCheckout, getPaymentGraceEnd } from "@/packages/billing/access-rule";
import { getPublishedSubscriptionPlans } from "@/packages/billing/products";
import { getPublicRouting } from "@/lib/request-routing";
import { doxleSupportEmail, doxleSupportHref } from "@/lib/doxle-brand";
import { ensureSeedCatalog } from "@/lib/seed";
import { isStripeConfigured } from "@/packages/billing/stripe";
import { freeLevelFromPlan } from "@/packages/billing/free-levels";
import { getSubscriptionsForCustomer, type CustomerSubscription } from "@/packages/billing/subscriptions";

import { stopFreeLevelAction } from "./actions";

export const metadata: Metadata = { title: "Subscriptions" };

type SubscriptionsPageProps = {
  searchParams?: Promise<{
    error?: string;
    saved?: string;
  }>;
};

export default async function SubscriptionsPage({ searchParams }: SubscriptionsPageProps) {
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/subscriptions" : "/app/subscriptions";
  const { customer } = await requireCurrentCustomer(
    redirectTo
  );
  await ensureSeedCatalog();
  const subscriptions = await getSubscriptionsForCustomer(customer.id);
  const availablePlans = await getPublishedSubscriptionPlans();
  const stripeEnabled = isStripeConfigured();
  const params = await searchParams;
  const activeProductIds = new Set(
    subscriptions.filter(blocksNewCheckout).map((subscription) => subscription.productId)
  );
  const timeCardManagerPath = routing.appHost ? "/time-card-manager" : "/app/time-card-manager";

  return (
    <>
      <SiteHeader appMode />
      <main className="shell dashboard doxle-page">
        <PageHeader description="Your plans for Doxle's Square extensions." title="Subscriptions" />
          <section className="doxle-panel">
            <h2>Your plans</h2>
            {params?.saved === "subscription" ? (
              <p className="form-success">Your plan is active.</p>
            ) : null}
            {params?.saved === "free_level_stopped" ? (
              <p className="form-success">Stopped. Your team and settings are saved in case you come back.</p>
            ) : null}
            {params?.error === "plan_required" ? (
              <p className="form-error">Choose a plan before subscribing.</p>
            ) : null}
            {params?.error === "stripe_not_configured" ? (
              <p className="form-error">Online checkout isn&apos;t open yet, so no plan was started. Email us and we&apos;ll set it up with you.</p>
            ) : null}
            {params?.error === "stripe_customer_missing" ? (
              <p className="form-error">We couldn&apos;t start checkout for your account. Email support and we&apos;ll sort it out.</p>
            ) : null}
            {params?.error === "stripe_plan_missing" ? (
              <p className="form-error">That plan can&apos;t be bought online yet. Email support and we&apos;ll set it up with you.</p>
            ) : null}
            {params?.error === "already_subscribed" ? (
              <p className="form-error">You already have a plan for this product. Use &quot;Manage billing in Stripe&quot; to change it.</p>
            ) : null}
            {params?.error === "stripe_checkout_failed" ? (
              <p className="form-error">Checkout didn&apos;t finish, and you weren&apos;t charged for a new plan. Please try again.</p>
            ) : null}
            {subscriptions.length === 0 ? (
              <div className="metric">
                <strong>No plans yet</strong>
                {stripeEnabled
                  ? "Choose a plan below to get started."
                  : "During the pilot we switch plans on for you. Pick the plan you want below and email us."}
              </div>
            ) : (
              <div className="stack-list">
                {subscriptions.map((subscription) => {
                  const freeLevel = freeLevelFromPlan(subscription.planName);
                  const freeEndsAt = freeLevel ? subscription.accessEndsAt : null;
                  const freeEnded = Boolean(freeEndsAt && freeEndsAt.getTime() <= Date.now());
                  const freeRunning = Boolean(freeLevel) && subscription.status === "active" && !freeEnded;
                  return (
                  <article className="dashboard-subcard" key={subscription.id}>
                    <div className="subcard-header">
                      <div>
                        <h2>{subscription.productTitle}</h2>
                        <p>{subscription.planName ?? "Plan being set up"}</p>
                      </div>
                      <span className="status-chip">
                        {freeEnded ? "Ended" : sentenceCase(subscription.status.replaceAll("_", " "))}
                      </span>
                    </div>
                    <PaymentNotice subscription={subscription} />
                    <div className="stat-row compact">
                      <div className="stat">
                        <strong>Billing</strong>
                        {freeLevel ? "Free" : sentenceCase(subscription.billingStatus.replaceAll("_", " "))}
                      </div>
                      {freeLevel ? (
                        <div className="stat">
                          <strong>{freeEnded ? "Ended" : "Ends"}</strong>
                          {freeEndsAt ? freeEndsAt.toLocaleDateString() : "No end date"}
                        </div>
                      ) : (
                        <>
                          <div className="stat">
                            <strong>{subscription.accessEndsAt ? "Ends" : "Renewal"}</strong>
                            {(subscription.accessEndsAt ?? subscription.renewalDate)?.toLocaleDateString() ??
                              "Not scheduled"}
                          </div>
                          <div className="stat">
                            <strong>Auto renew</strong>
                            {subscription.autoRenew ? "Enabled" : "Off"}
                          </div>
                        </>
                      )}
                      {subscription.productSlug === "square-time-card-manager" ? (
                        <div className="stat">
                          <strong>Sender</strong>
                          {typeof subscription.customSettings.notificationSenderLocalPart === "string" &&
                          subscription.customSettings.notificationSenderLocalPart
                            ? `${subscription.customSettings.notificationSenderLocalPart}@${getManagedSenderDomain()}`
                            : getDefaultManagedSenderEmail()}
                        </div>
                      ) : null}
                    </div>
                    <div className="subscription-actions">
                      {subscription.productSlug === "square-time-card-manager" ? (
                        <a className="pill primary" href={timeCardManagerPath}>
                          Open Sentinel
                        </a>
                      ) : null}
                      {freeRunning ? (
                        <form action={stopFreeLevelAction}>
                          <input name="redirectTo" type="hidden" value={redirectTo} />
                          <input name="subscriptionId" type="hidden" value={subscription.id} />
                          <button className="pill pill-button" type="submit">
                            Stop {subscription.planName}
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </article>
                  );
                })}
              </div>
            )}

            {stripeEnabled && subscriptions.length > 0 ? (
              <form action={openBillingPortalAction} className="inline-form">
                <input name="redirectTo" type="hidden" value={redirectTo} />
                <button className="pill primary pill-button" type="submit">
                  Manage billing in Stripe
                </button>
              </form>
            ) : subscriptions.length > 0 ? (
              <p className="auth-helper" role="status">
                To change or cancel a plan, email <a href={doxleSupportHref}>{doxleSupportEmail}</a>.
              </p>
            ) : null}

          </section>

          <section className="doxle-section">
            <h2>Plans you can add</h2>
            {!stripeEnabled ? (
                <p className="doxle-panel-help" role="status">
                  Online checkout isn&apos;t open yet. During the pilot we set plans up with you.
                </p>
              ) : null}
            <div className="doxle-plan-grid">
              {availablePlans.map((plan) => {
                const alreadySubscribed = activeProductIds.has(plan.productId);

                return (
                  <article className="dashboard-subcard" key={plan.planId}>
                    <div className="subcard-header">
                      <div>
                        <h2>{plan.productTitle}</h2>
                        <p>{plan.planName}</p>
                      </div>
                      <span className="status-chip doxle-price">
                        ${plan.price} {plan.billingInterval === "monthly" ? "a month" : plan.billingInterval}
                      </span>
                    </div>
                    <p>{plan.description ?? "Plan details coming soon."}</p>
                    {plan.productSlug === "square-time-card-manager" && plan.textingEnabled ? (
                      <p className="auth-helper">
                        Up to {plan.monthlyTextLimit} text messages a month, once Sentinel texting is switched on.
                      </p>
                    ) : null}
                    {plan.featuresIncluded.length ? (
                      <ul className="checklist compact-list">
                        {plan.featuresIncluded.map((feature) => (
                          <li key={feature}>{feature}</li>
                        ))}
                      </ul>
                    ) : null}
                    {!stripeEnabled && !alreadySubscribed ? (
                      <a
                        className="pill primary"
                        href={`${doxleSupportHref}?subject=${encodeURIComponent(`${plan.productTitle} ${plan.planName} plan`)}`}
                      >
                        Ask for this plan
                      </a>
                    ) : (
                    <form action={subscribeToPlanAction} className="inline-form">
                      <input name="redirectTo" type="hidden" value={redirectTo} />
                      <input name="planId" type="hidden" value={plan.planId} />
                      <button
                        className="pill primary pill-button"
                        disabled={alreadySubscribed || !stripeEnabled}
                        type="submit"
                      >
                        {alreadySubscribed
                          ? "Already subscribed"
                          : stripeEnabled
                            ? `Subscribe to ${plan.planName}`
                            : "Checkout unavailable"}
                      </button>
                    </form>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <p className="doxle-page-note">
            Questions about plans? Email <a href={doxleSupportHref}>{doxleSupportEmail}</a> and we&apos;ll get back to you.
          </p>
      </main>
      <AppFooter />
    </>
  );
}

function PaymentNotice({ subscription }: { subscription: CustomerSubscription }) {
  const graceEnd = getPaymentGraceEnd(subscription);

  if (graceEnd && graceEnd > new Date()) {
    return (
      <p className="form-error">
        Your last payment didn&apos;t go through. Update your card in Stripe by{" "}
        {graceEnd.toLocaleDateString()} to keep using {subscription.productTitle}.
      </p>
    );
  }

  return graceEnd || subscription.status === "unpaid" ? (
    <p className="form-error">
      {subscription.productTitle} is paused because a payment didn&apos;t go through. Update your card
      in Stripe to switch it back on.
    </p>
  ) : null;
}

function sentenceCase(text: string) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}
