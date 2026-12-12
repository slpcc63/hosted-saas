import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/lib/db";
import { requireAdminUser } from "@/lib/admin";
import { getPublicRouting } from "@/lib/request-routing";
import { ensureSeedCatalog } from "@/lib/seed";
import {
  isTestAccessAllowed,
  listTestAccessGrants
} from "@/packages/billing/complimentary-access";
import { getPublishedSubscriptionPlans } from "@/packages/billing/products";

import { grantTestAccessAction, revokeTestAccessAction } from "./actions";

export const metadata: Metadata = { title: "Test access (admin)" };

type TestAccessPageProps = {
  searchParams?: Promise<{
    error?: string;
    saved?: string;
  }>;
};

const savedMessages: Record<string, string> = {
  already_active: "That account already had access. Nothing changed.",
  granted: "Access switched on.",
  revoked: "Test access removed."
};

export default async function TestAccessPage({ searchParams }: TestAccessPageProps) {
  if (!isTestAccessAllowed()) {
    notFound();
  }

  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/admin/test-access" : "/app/admin/test-access";
  await requireAdminUser(redirectTo, routing.dashboardPath);
  await ensureSeedCatalog();
  const [plans, grants] = await Promise.all([
    getPublishedSubscriptionPlans(),
    listTestAccessGrants((statement, values) => db.query(statement, values))
  ]);
  const params = await searchParams;
  const savedMessage = params?.saved ? savedMessages[params.saved] : null;
  const errorMessage = params?.error
    ? params.error === "unexpected" ? "Something went wrong. Nothing was changed." : params.error
    : null;

  return (
    <>
      <SiteHeader appMode />
      <main className="shell dashboard">
        <div className="eyebrow">Admin · QA only</div>
        <div className="dashboard-grid">
          <section className="dashboard-card">
            <h1>Test access</h1>
            <p>
              Switch a paid product on for an account without payment, so it can be tested.
              This page exists only in QA. It does not appear in production.
            </p>
            {savedMessage ? <p className="form-success">{savedMessage}</p> : null}
            {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
            <form action={grantTestAccessAction} className="auth-form">
              <input name="redirectTo" type="hidden" value={redirectTo} />
              <label>
                Account email
                <input name="customerEmail" placeholder="name@example.com" required type="email" />
              </label>
              <label>
                Plan
                <select name="planId" required>
                  {plans.map((plan) => (
                    <option key={plan.planId} value={plan.planId}>
                      {plan.productTitle}: {plan.planName}
                    </option>
                  ))}
                </select>
              </label>
              <button className="pill primary pill-button" type="submit">
                Switch on
              </button>
            </form>
          </section>

          <aside className="dashboard-card">
            <h2>Accounts with test access</h2>
            {grants.length === 0 ? (
              <div className="metric">
                <strong>None yet</strong>
                Accounts you switch on appear here.
              </div>
            ) : (
              <div className="stack-list">
                {grants.map((grant) => (
                  <article className="dashboard-subcard" key={grant.id}>
                    <div className="subcard-header">
                      <div>
                        <h2>{grant.email}</h2>
                        <p>{grant.productTitle}: {grant.planName ?? "No plan"}</p>
                      </div>
                      <span className="status-chip">{grant.status}</span>
                    </div>
                    <form action={revokeTestAccessAction}>
                      <input name="redirectTo" type="hidden" value={redirectTo} />
                      <input name="subscriptionId" type="hidden" value={grant.id} />
                      <button className="pill pill-button" type="submit">
                        Remove
                      </button>
                    </form>
                  </article>
                ))}
              </div>
            )}
          </aside>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
