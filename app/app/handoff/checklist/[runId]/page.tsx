import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/lib/db";
import { getPublicRouting } from "@/lib/request-routing";
import { loadRun, loadSetup, notesForNextPerson } from "@/packages/closeout-core";

import { localNow } from "../../local-time";
import { isHandoffPreviewEnabled } from "../../preview";
import { StaffShell } from "../../staff/staff-shell";
import { clockOutPromptFor } from "../../square-clock";
import { requireChecklistAccess } from "../access";
import { ChecklistView } from "../checklist-view";
import "../checklist.css";

export const metadata: Metadata = { title: "Handoff checklist" };

type ChecklistPageProps = {
  params: Promise<{ runId: string }>;
  searchParams?: Promise<{ error?: string; matched?: string }>;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Opened by the staff member it belongs to, or by the business owner through the preview.
export default async function HandoffChecklistPage({ params, searchParams }: ChecklistPageProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const { runId } = await params;
  if (!uuid.test(runId)) notFound();
  const routing = await getPublicRouting();
  const base = routing.appHost ? "/handoff" : "/app/handoff";
  const { customerId, staff } = await requireChecklistAccess(`${base}/checklist/${runId}`, runId);
  const query = (statement: string, values: unknown[]) => db.query(statement, values);
  const [run, setup, notes, search] = await Promise.all([
    loadRun(query, customerId, runId),
    loadSetup(query, customerId),
    notesForNextPerson(query, customerId, runId),
    searchParams
  ]);
  if (!run) notFound();
  const shift = setup.find((candidate) => candidate.id === run.shiftId);
  const clockOut = await clockOutPromptFor(customerId, staff, run);
  const error = search?.error ? (search.error === "unexpected" ? "Something went wrong. Nothing was changed." : search.error) : null;

  const checklist = (
    <ChecklistView
      appHost={routing.appHost}
      clockOut={clockOut}
      error={error}
      matched={search?.matched === "nearest" ? "nearest" : null}
      notes={notes}
      now={localNow(null).time}
      otherShifts={setup.filter((candidate) => candidate.id !== run.shiftId).map((candidate) => ({ id: candidate.id, name: candidate.name }))}
      run={run}
      shiftHours={shift ? { startsAt: shift.startsAt, endsAt: shift.endsAt } : null}
    />
  );

  if (staff) {
    return (
      <StaffShell appHost={routing.appHost} signedIn>
        <main className="shell doxle-page handoff-checklist-page">{checklist}</main>
      </StaffShell>
    );
  }

  return (
    <>
      <SiteHeader appMode />
      <main className="shell doxle-page handoff-checklist-page">
        <p className="handoff-preview-note">
          Preview: this is what {run.workerName ?? "a staff member"} would see. <a className="doxle-text-link" href={`${base}/preview`}>Start another</a> · <a className="doxle-text-link" href={`${base}/setup`}>Setup</a>
        </p>
        {checklist}
      </main>
      <AppFooter />
    </>
  );
}
