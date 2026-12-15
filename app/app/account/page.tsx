import type { Metadata } from "next";
import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { saveCustomerProfileAction } from "@/app/app/actions";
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
  const { customer } = await requireCurrentCustomer(redirectTo);
  const params = await searchParams;

  return (
    <>
      <SiteHeader appMode />
      <main className="shell dashboard">
        <div className="dashboard-grid">
          <section className="dashboard-card">
            <h1>Account</h1>
            <p>Your business and contact details for your Doxle account.</p>
            {params?.saved === "profile" ? (
              <p className="form-success">Saved.</p>
            ) : null}
            <form action={saveCustomerProfileAction} className="auth-form">
              <input name="redirectTo" type="hidden" value={redirectTo} />
              <label>
                Business name
                <input defaultValue={customer.companyName ?? ""} name="companyName" type="text" />
              </label>
              <label>
                Contact name
                <input defaultValue={customer.contactName ?? ""} name="contactName" type="text" />
              </label>
              <label>
                Email
                <input defaultValue={customer.email} disabled type="email" />
              </label>
              <label>
                Phone
                <input defaultValue={customer.phone ?? ""} name="phone" type="tel" />
              </label>
              <button className="pill primary pill-button" type="submit">
                Save
              </button>
            </form>
          </section>

          <aside className="dashboard-card">
            <h2>Sign-in and support</h2>
            <p>
              You sign in with {customer.email}. To change that email, or for any other
              help, write to <a href={doxleSupportHref}>{doxleSupportEmail}</a>.
            </p>
            <div className="stat-row compact">
              <div className="stat">
                <strong>Account status</strong>
                {customer.status ? customer.status[0].toUpperCase() + customer.status.slice(1) : ""}
              </div>
              <div className="stat">
                <strong>Account ID (for support)</strong>
                <span className="doxle-account-id">{customer.id}</span>
              </div>
            </div>
          </aside>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
