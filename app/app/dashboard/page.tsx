import type { Metadata } from "next";
import { AppFooter } from "@/components/doxle/app-footer";
import cadenceIcon from "@/components/doxle/icons/cadence.webp";
import sentinelIcon from "@/components/doxle/icons/sentinel.webp";
import { SiteHeader } from "@/components/site-header";
import { requireSession } from "@/packages/identity/auth/server";
import { getOrCreateCustomerProfile } from "@/packages/identity/customers";
import { getPublicRouting } from "@/lib/request-routing";
import { ensureSeedCatalog } from "@/lib/seed";
import type { DashboardAction } from "@/packages/runtime-kit/dashboard";
import { dashboardProviders } from "./providers";
import "./dashboard.css";

export const metadata: Metadata = { title: "Dashboard" };

// Product icons shown on the dashboard, keyed by the extension id each provider reports.
const extensionIcons: Record<string, string> = {
  "calendar-sync": cadenceIcon.src,
  "time-card-manager": sentinelIcon.src
};

function ActionLink({ action }: { action: DashboardAction }) {
  return (
    <a className={action.primary ? "pill primary" : "pill"} href={action.href}>
      {action.label}
    </a>
  );
}

type DashboardPageProps = {
  searchParams?: Promise<{
    error?: string;
    saved?: string;
  }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const routing = await getPublicRouting();
  const session = await requireSession(routing.dashboardPath);
  const customer = await getOrCreateCustomerProfile({
    userId: session.user.id,
    email: session.user.email,
    companyName: session.user.name ?? session.user.email.split("@")[0] ?? "",
    contactName: session.user.name ?? "",
    status: "active"
  });
  await ensureSeedCatalog();
  const params = await searchParams;
  const firstName = (customer.contactName ?? session.user.name ?? "").trim().split(/\s+/)[0];
  const appPath = (path: string) => (routing.appHost ? path : `/app${path}`);
  const summaries = await Promise.all(
    dashboardProviders.map((provider) => provider({ customerId: customer.id, appPath }))
  );

  // Most urgent first: anything with a primary button (e.g. answers to review) leads.
  const attention = summaries
    .flatMap((summary) => summary.attention ?? [])
    .sort((left, right) => Number(Boolean(right.action.primary)) - Number(Boolean(left.action.primary)));

  return (
    <>
      <SiteHeader appMode />
      <main className="shell dashboard doxle-dashboard">
        <header className="doxle-dashboard-head">
          <h1>{firstName ? `Welcome, ${firstName}` : "Welcome to Doxle"}</h1>
          <p>Signed in as {customer.email}</p>
        </header>

        {params?.saved === "square_connection" ? (
          <p className="form-success">Square connected.</p>
        ) : null}
        {params?.error === "square_authorization_failed" ? (
          <p className="form-error">Square wasn&apos;t connected: the Square sign-in was cancelled or didn&apos;t finish. Try again.</p>
        ) : null}
        {params?.error === "square_token_exchange_failed" ? (
          <p className="form-error">Square wasn&apos;t connected: Square answered, but we couldn&apos;t finish the connection. Try again.</p>
        ) : null}
        {summaries.map((summary) =>
          summary.alert ? (
            <div className="dashboard-alert warning" key={`alert-${summary.extensionId}`}>
              <strong>{summary.alert.title}</strong>
              <p>{summary.alert.message}</p>
              {summary.alert.action ? <ActionLink action={summary.alert.action} /> : null}
            </div>
          ) : null
        )}

        <section aria-labelledby="attention-heading" className="doxle-dashboard-section">
          <h2 id="attention-heading">Needs your attention</h2>
          {attention.length ? (
            <ul className="doxle-attention-list">
              {attention.map((item) => (
                <li key={`${item.message}-${item.action.href}`}>
                  <span aria-hidden="true" className="doxle-attention-dot" />
                  <span className="doxle-attention-text">{item.message}</span>
                  <ActionLink action={item.action} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="doxle-attention-clear">You&apos;re all caught up. Nothing needs you right now.</p>
          )}
        </section>

        <section aria-labelledby="extensions-heading" className="doxle-dashboard-section">
          <h2 id="extensions-heading">Your Square extensions</h2>
          <div className="doxle-product-grid">
            {summaries.map(({ extensionId, card }) => (
              <article className="doxle-product-card" key={extensionId}>
                <div className="doxle-product-card-top">
                  {extensionIcons[extensionId] ? (
                    <img alt="" className="doxle-product-icon" height={56} src={extensionIcons[extensionId]} width={56} />
                  ) : null}
                  <div className="doxle-product-card-title">
                    <h3>{card.title}</h3>
                    {card.statusLabel ? <span className="status-chip">{card.statusLabel}</span> : null}
                  </div>
                </div>
                <p>{card.description}</p>
                {card.stats.length ? (
                  <dl className="doxle-product-stats">
                    {card.stats.map((stat) => (
                      <div key={stat.label}>
                        <dt>{stat.label}</dt>
                        <dd>{stat.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                <div className="subscription-actions">
                  {card.actions.map((action) => (
                    <ActionLink action={action} key={action.label} />
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

      </main>
      <AppFooter />
    </>
  );
}
