import type { Metadata } from "next";

import { AppFooter } from "@/components/doxle/app-footer";
import { PageHeader } from "@/components/doxle/page-header";
import { SiteHeader } from "@/components/site-header";
import { requireAdminUser } from "@/lib/admin";
import { db } from "@/lib/db";
import { getPublicRouting } from "@/lib/request-routing";
import { ensureSeedCatalog } from "@/lib/seed";
import { sentinelProductSlug } from "@/lib/sentinel-delivery";
import { freeLevelPlanNames, listFreeLevels } from "@/packages/billing/free-levels";

import { endFreeLevelAction, setFreeLevelEndAction, startFreeLevelAction } from "./actions";

export const metadata: Metadata = { title: "Dry Run and Preview (admin)" };

const savedMessages: Record<string, string> = {
  dry_run: "Dry Run is on. Nothing will be sent for that account.",
  ended: "Ended. Sentinel has stopped for that account.",
  no_end: "Preview now stays free until you end it.",
  one_month: "Preview now ends one month from today.",
  preview: "Preview is on. Sentinel is live for that account."
};

const formatDate = (value: Date) => value.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function FreeLevelsPage({
  searchParams
}: {
  searchParams?: Promise<{ error?: string; saved?: string }>;
}) {
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/admin/free-levels" : "/app/admin/free-levels";
  await requireAdminUser(redirectTo, routing.dashboardPath);
  await ensureSeedCatalog();
  const accounts = await listFreeLevels((statement, values) => db.query(statement, values), sentinelProductSlug);
  const params = await searchParams;
  const saved = params?.saved ? savedMessages[params.saved] : null;
  const error = params?.error === "unexpected" ? "Something went wrong. Nothing was changed." : params?.error;

  return (
    <>
      <SiteHeader appMode />
      <main className="shell dashboard doxle-page">
        <PageHeader description="Put a Sentinel account on a free level, or take it off." title="Dry Run and Preview" />
        {saved ? <p className="form-success" role="status">{saved}</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}

        <section className="doxle-panel">
          <h2>Start a free level</h2>
          <form action={startFreeLevelAction} className="doxle-form">
            <input name="redirectTo" type="hidden" value={redirectTo} />
            <div className="doxle-field">
              <label htmlFor="free-email">Account email</label>
              <input id="free-email" name="customerEmail" placeholder="name@example.com" required type="email" />
            </div>
            <fieldset className="doxle-fieldset">
              <legend>Level</legend>
              <label className="checkbox-row doxle-switch-row">
                <input defaultChecked name="level" type="radio" value="dry_run" />
                <span>
                  <strong>Dry Run</strong>
                  <small>Real Square data, nothing sent. Resets Sentinel to the starter settings. No end date.</small>
                </span>
              </label>
              <label className="checkbox-row doxle-switch-row">
                <input name="level" type="radio" value="preview" />
                <span>
                  <strong>Preview</strong>
                  <small>Live: real emails and texts go out. Free for one month.</small>
                </span>
              </label>
            </fieldset>
            <label className="checkbox-row doxle-switch-row">
              <input name="noEndDate" type="checkbox" />
              <span>
                <strong>Keep Preview free until I end it</strong>
                <small>Only matters for Preview.</small>
              </span>
            </label>
            <div className="doxle-form-actions">
              <button className="pill primary pill-button" type="submit">
                Start
              </button>
            </div>
          </form>
        </section>

        <section className="doxle-panel">
          <h2>Accounts on a free level</h2>
          {accounts.length ? (
            <div className="doxle-table-wrap">
              <table className="doxle-table">
                <thead>
                  <tr>
                    <th scope="col">Account</th>
                    <th scope="col">Level</th>
                    <th scope="col">Started</th>
                    <th scope="col">Ends</th>
                    <th scope="col">
                      <span className="visually-hidden">Change</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id}>
                      <th scope="row">
                        {account.companyName ?? account.email}
                        {account.companyName ? <div className="doxle-field-help">{account.email}</div> : null}
                      </th>
                      <td>
                        <span className={`doxle-chip ${account.ended ? "attention" : account.level === "preview" ? "good" : "neutral"}`}>
                          {freeLevelPlanNames[account.level]}
                          {account.ended ? " ended" : ""}
                        </span>
                      </td>
                      <td>{account.grantedAt ? formatDate(account.grantedAt) : ""}</td>
                      <td>{account.endsAt ? formatDate(account.endsAt) : "When you end it"}</td>
                      <td className="doxle-table-action">
                        <div className="subscription-actions">
                          {account.level === "dry_run" ? (
                            <form action={startFreeLevelAction}>
                              <input name="redirectTo" type="hidden" value={redirectTo} />
                              <input name="customerEmail" type="hidden" value={account.email} />
                              <input name="level" type="hidden" value="preview" />
                              <button className="pill pill-button" type="submit">
                                Go live on Preview
                              </button>
                            </form>
                          ) : (
                            <form action={setFreeLevelEndAction}>
                              <input name="redirectTo" type="hidden" value={redirectTo} />
                              <input name="subscriptionId" type="hidden" value={account.id} />
                              <button className="pill pill-button" name="end" type="submit" value={account.endsAt ? "never" : "month"}>
                                {account.endsAt ? "Remove end date" : "End in one month"}
                              </button>
                            </form>
                          )}
                          <form action={endFreeLevelAction}>
                            <input name="redirectTo" type="hidden" value={redirectTo} />
                            <input name="subscriptionId" type="hidden" value={account.id} />
                            <button className="pill pill-button" type="submit">
                              End now
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="doxle-empty">No one is on Dry Run or Preview.</p>
          )}
        </section>
      </main>
      <AppFooter />
    </>
  );
}
