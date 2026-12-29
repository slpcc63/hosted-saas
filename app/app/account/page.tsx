import type { Metadata } from "next";
import { AccountActions } from "@/components/auth/account-actions";
import { AppFooter } from "@/components/doxle/app-footer";
import { PageHeader } from "@/components/doxle/page-header";
import { SiteHeader } from "@/components/site-header";
import { saveCustomerProfileAction } from "@/app/app/actions";
import { whyAccountIsKept } from "@/packages/identity/account-lifecycle";
import { requireCurrentCustomer } from "@/packages/identity/customers";
import { getPublicRouting } from "@/lib/request-routing";
import { doxleSupportEmail, doxleSupportHref } from "@/lib/doxle-brand";

export const metadata: Metadata = { title: "Account" };

type AccountPageProps = {
  searchParams?: Promise<{
    error?: string;
    saved?: string;
  }>;
};

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/account" : "/app/account";
  const { customer, session } = await requireCurrentCustomer(redirectTo);
  const params = await searchParams;
  const keptReason = await whyAccountIsKept(session.user.id);

  return (
    <>
      <SiteHeader appMode />
      <main className="shell dashboard doxle-page">
        <PageHeader description="Your business details and how to reach us." title="Account" />
        {params?.saved === "profile" ? (
          <p className="form-success" role="status">Saved.</p>
        ) : null}
        <div className="doxle-two-col">
          <section className="doxle-panel">
            <h2>Business details</h2>
            <p className="doxle-panel-help">Shown on Doxle emails your team receives.</p>
            <form action={saveCustomerProfileAction} className="doxle-form">
              <input name="redirectTo" type="hidden" value={redirectTo} />
              <div className="doxle-field">
                <label htmlFor="account-company">Business name</label>
                <input defaultValue={customer.companyName ?? ""} id="account-company" name="companyName" type="text" />
              </div>
              <div className="doxle-field">
                <label htmlFor="account-contact">Your name</label>
                <input defaultValue={customer.contactName ?? ""} id="account-contact" name="contactName" type="text" />
              </div>
              <div className="doxle-field">
                <label htmlFor="account-phone">Phone</label>
                <input defaultValue={customer.phone ?? ""} id="account-phone" name="phone" type="tel" />
                <p className="doxle-field-help">Optional.</p>
              </div>
              <div className="doxle-form-actions">
                <button className="pill primary pill-button" type="submit">
                  Save details
                </button>
              </div>
            </form>
          </section>

          <aside className="doxle-panel">
            <h2>Sign-in and support</h2>
            <dl className="doxle-facts">
              <div>
                <dt>Sign-in email</dt>
                <dd>{customer.email}</dd>
              </div>
              <div>
                <dt>Account status</dt>
                <dd>{customer.status ? customer.status[0].toUpperCase() + customer.status.slice(1) : ""}</dd>
              </div>
              <div>
                <dt>Account ID (for support)</dt>
                <dd className="doxle-account-id">{customer.id}</dd>
              </div>
            </dl>
            <p>
              To change your sign-in email, or for any other help, write to{" "}
              <a href={doxleSupportHref}>{doxleSupportEmail}</a>.
            </p>
          </aside>
        </div>
        <AccountActions email={session.user.email} emailVerified={session.user.emailVerified} keptReason={keptReason} returnPath={redirectTo} />
      </main>
      <AppFooter />
    </>
  );
}
