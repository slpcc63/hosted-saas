import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppFooter } from "@/components/doxle/app-footer";
import { PageHeader } from "@/components/doxle/page-header";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/lib/db";
import { getPublicRouting } from "@/lib/request-routing";
import { describeTime, loadSetup } from "@/packages/closeout-core";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { startPreviewAction } from "../checklist/actions";
import { localNow } from "../local-time";
import { isHandoffPreviewEnabled } from "../preview";

export const metadata: Metadata = { title: "Preview Handoff as staff" };

type PreviewPageProps = { searchParams?: Promise<{ error?: string }> };

export default async function HandoffPreviewPage({ searchParams }: PreviewPageProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const routing = await getPublicRouting();
  const base = routing.appHost ? "/handoff" : "/app/handoff";
  const { customer } = await requireCurrentCustomer(`${base}/preview`);
  const [shifts, params] = await Promise.all([loadSetup((s, v) => db.query(s, v), customer.id), searchParams]);
  const now = localNow(null);
  const error = params?.error ? (params.error === "unexpected" ? "Something went wrong. Nothing was changed." : params.error) : null;

  return (
    <>
      <SiteHeader appMode />
      <main className="shell doxle-page">
        <PageHeader
          actions={<a className="pill" href={`${base}/setup`}>Back to setup</a>}
          description="See the checklist the way a staff member will. Pick a name and a clock-in time, and Handoff opens the checklist for the shift that time falls in."
          status={{ label: "Preview: customers can't see this yet", tone: "attention" }}
          title="Preview as a staff member"
        />
        <div aria-live="polite" className="doxle-messages">{error ? <p className="form-error">{error}</p> : null}</div>
        <section className="doxle-panel">
          {shifts.length === 0 ? (
            <p className="doxle-empty">No shifts are set up yet. <a className="doxle-text-link" href={`${base}/setup`}>Set them up first.</a></p>
          ) : (
            <>
              <p className="doxle-panel-help">
                Your shifts: {shifts.map((shift) => `${shift.name} (${describeTime(shift.startsAt)}–${describeTime(shift.endsAt)})`).join(", ")}.
              </p>
              <form action={startPreviewAction} className="doxle-form doxle-form-wide">
                <input name="appHost" type="hidden" value={routing.appHost ? "1" : "0"} />
                <div className="doxle-field-row">
                  <div className="doxle-field">
                    <label htmlFor="preview-name">Staff member&apos;s name</label>
                    <input defaultValue="Maya" id="preview-name" name="name" required />
                  </div>
                  <div className="doxle-field">
                    <label htmlFor="preview-date">Day</label>
                    <input defaultValue={now.date} id="preview-date" name="businessDate" required type="date" />
                  </div>
                  <div className="doxle-field">
                    <label htmlFor="preview-time">Clocked in at</label>
                    <input defaultValue={now.time} id="preview-time" name="clockIn" required type="time" />
                  </div>
                </div>
                <p className="doxle-field-help">Preview checklists are saved like real ones, so notes you leave show up for the next preview.</p>
                <div className="doxle-form-actions">
                  <button className="pill primary pill-button" type="submit">Open the checklist</button>
                </div>
              </form>
            </>
          )}
        </section>
      </main>
      <AppFooter />
    </>
  );
}
