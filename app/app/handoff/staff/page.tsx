import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { db } from "@/lib/db";
import { getPublicRouting } from "@/lib/request-routing";
import { loadSetup } from "@/packages/closeout-core";
import { otherBusinesses, recentRuns } from "@/packages/closeout-core/staff";

import { describeDate, localNow } from "../local-time";
import { isHandoffPreviewEnabled } from "../preview";
import { squareClockInFor } from "../square-clock";
import { openChecklistAction, switchBusinessAction } from "./actions";
import { getStaffSession } from "./session";
import { StaffShell } from "./staff-shell";

export const metadata: Metadata = {
  title: { absolute: "Handoff" },
  manifest: "/app/handoff/staff/manifest",
  appleWebApp: { title: "Handoff" }
};

type StaffPageProps = { searchParams?: Promise<{ problem?: string }> };

const problems: Record<string, string> = {
  "clock-in": "Enter the time you clocked in, like 9:30 AM.",
  switch: "You're not on that team's list any more.",
  unexpected: "Something went wrong. Nothing was changed. Try again."
};

export default async function StaffHomePage({ searchParams }: StaffPageProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const { appHost } = await getPublicRouting();
  const base = appHost ? "/handoff" : "/app/handoff";
  const staff = await getStaffSession();
  if (!staff) redirect(`${base}/staff/sign-in`);
  const query = (statement: string, values: unknown[]) => db.query(statement, values);
  const now = localNow(null);
  const [shifts, runs, businesses, params, square] = await Promise.all([
    loadSetup(query, staff.customerId),
    recentRuns(query, staff, now.date),
    otherBusinesses(query, staff),
    searchParams,
    squareClockInFor(staff)
  ]);
  const problem = params?.problem ? problems[params.problem] : undefined;
  const hidden = <input name="appHost" type="hidden" value={appHost ? "1" : "0"} />;

  return (
    <StaffShell appHost={appHost} signedIn>
      <main className="shell doxle-page">
        <div className="handoff-staff-page">
          <header>
            <h1>Hi {staff.name.split(" ")[0]}</h1>
            <p className="handoff-staff-lead">{staff.businessName ? `${staff.businessName} · ` : ""}{describeDate(now.date)}</p>
          </header>
          <div aria-live="polite" className="doxle-messages">{problem ? <p className="form-error">{problem}</p> : null}</div>

          {runs.length ? (
            <section className="doxle-panel">
              <h2>Your checklists</h2>
              <ul className="handoff-staff-runs">
                {runs.map((run) => (
                  <li key={run.id}>
                    <a href={`${base}/checklist/${run.id}`}>
                      <span><strong>{run.shiftName}</strong><small>{run.businessDate === now.date ? "Today" : describeDate(run.businessDate)}</small></span>
                      <span className={`doxle-chip ${run.finished === run.total ? "good" : "neutral"}`}>{run.finished === run.total ? "Done" : `${run.finished} of ${run.total}`}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="doxle-panel">
            <h2>{runs.length ? "Starting another shift?" : "Start your shift"}</h2>
            {shifts.length ? (
              <form action={openChecklistAction} className="doxle-form">
                {hidden}
                <div className="doxle-field">
                  <label htmlFor="clockIn">When did you clock in?</label>
                  <input defaultValue={square?.clockIn ?? now.time} id="clockIn" name="clockIn" required type="time" />
                  <p className="doxle-field-help">
                    {square ? "Filled in from Square. " : ""}This picks the right checklist for your shift. It doesn&apos;t change your time card.
                  </p>
                </div>
                <button className="pill primary pill-button" type="submit">Open my checklist</button>
              </form>
            ) : (
              <p>Your manager hasn&apos;t set up the checklists yet. Check back soon.</p>
            )}
          </section>

          {businesses.length ? (
            <section className="doxle-panel">
              <h2>Work somewhere else too?</h2>
              <div className="handoff-staff-links">
                {businesses.map((business) => (
                  <form action={switchBusinessAction} key={business.staffId}>
                    {hidden}
                    <input name="staffId" type="hidden" value={business.staffId} />
                    <button className="pill pill-button" type="submit">Switch to {business.businessName ?? "your other team"}</button>
                  </form>
                ))}
              </div>
            </section>
          ) : null}

          <p className="handoff-staff-tip">Keep Handoff one tap away: open your browser&apos;s share or menu button and choose <strong>Add to Home Screen</strong>.</p>
        </div>
      </main>
    </StaffShell>
  );
}
