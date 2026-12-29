import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/lib/db";
import { getPublicRouting } from "@/lib/request-routing";
import {
  cashLines,
  centsToInput,
  findObjectType,
  lastStartingBankCents,
  loadRun,
  moneyFields,
  registerCount,
  type RegisterCountData
} from "@/packages/closeout-core";

import { isHandoffPreviewEnabled } from "../../../../preview";
import "../../../checklist.css";
import { StaffShell } from "../../../../staff/staff-shell";
import { requireChecklistAccess } from "../../../access";
import { submitObjectAction } from "../../../object-actions";
import { RegisterCountForm } from "../../../register-count-form";

export const metadata: Metadata = { title: "Handoff form" };

type ItemPageProps = {
  params: Promise<{ runId: string; itemId: string }>;
  searchParams?: Promise<{ error?: string; saved?: string }>;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Turns what was saved before back into form text, so a draft opens where the person left off.
function registerInitial(data: RegisterCountData | null): Record<string, string> {
  const values: Record<string, string> = {};
  if (!data) return values;
  for (const line of cashLines) {
    const value = data.cash?.[line.key];
    if (typeof value === "number") values[line.key] = data.countMode === "quantity" ? String(value) : centsToInput(value);
  }
  for (const field of moneyFields) {
    const value = data.money?.[field.key];
    if (typeof value === "number") values[field.key] = centsToInput(value);
  }
  return values;
}

// The pop-up for an item's linked form (opened from the item's button on the checklist).
export default async function HandoffItemFormPage({ params, searchParams }: ItemPageProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const { runId, itemId } = await params;
  if (!uuid.test(runId) || !uuid.test(itemId)) notFound();
  const routing = await getPublicRouting();
  const base = routing.appHost ? "/handoff" : "/app/handoff";
  const { customerId, staff } = await requireChecklistAccess(`${base}/checklist/${runId}/item/${itemId}`, runId);
  const query = (statement: string, values: unknown[]) => db.query(statement, values);
  const [run, search] = await Promise.all([loadRun(query, customerId, runId), searchParams]);
  if (!run) notFound();
  const item = run.sections.flatMap((section) => section.items).find((candidate) => candidate.itemId === itemId);
  const definition = findObjectType(item?.objectType);
  if (!item || !definition) notFound();
  const parsed = definition.parseSettings(item.objectSettings);
  const settings = parsed.ok ? parsed.value : definition.defaultSettings;
  const saved = item.objectData as RegisterCountData | null;
  const still = saved && item.status !== "done" ? definition.missingForCompletion(saved, settings) : [];
  const error = search?.error ? (search.error === "unexpected" ? "Something went wrong. Nothing was saved." : search.error) : null;

  // Only one kind of form exists so far. A new object type adds its screen here.
  const initial = registerInitial(saved);
  let startingBankFilled = false;
  if (definition.type === registerCount.type && settings.carryStartingBank && initial.starting_bank === undefined) {
    const carried = await lastStartingBankCents(query, customerId, runId);
    if (carried !== null) {
      initial.starting_bank = centsToInput(carried);
      startingBankFilled = true;
    }
  }

  const form = (
    <main className="shell doxle-page handoff-checklist-page">
      <p className="handoff-preview-note">
        <a className="doxle-text-link" href={`${base}/checklist/${runId}#item-${itemId}`}>← Back to the checklist</a>
      </p>
      <div className="handoff-checklist">
        <header className="handoff-checklist-head">
          <p className="handoff-kicker">{run.shiftName}</p>
          <h1>{item.title}</h1>
          {item.status === "done" ? <p className="doxle-banner">Done. {definition.summarize(saved, settings)}. You can still fix a number and save again.</p> : null}
        </header>
        <div aria-live="polite" className="doxle-messages">
          {error ? <p className="form-error">{error}</p> : null}
          {search?.saved === "draft" && still.length ? <p className="doxle-banner">Saved so far. {still.length} {still.length === 1 ? "thing" : "things"} left before this item checks itself.</p> : null}
        </div>
        {still.length ? (
          <details className="handoff-still">
            <summary>What&apos;s still needed ({still.length})</summary>
            <ul>{still.map((problem) => <li key={problem}>{problem}</li>)}</ul>
          </details>
        ) : null}
        <RegisterCountForm
          action={submitObjectAction}
          hidden={{ appHost: routing.appHost ? "1" : "0", runId, itemId }}
          initial={initial}
          settings={settings}
          startingBankFilled={startingBankFilled}
        />
      </div>
    </main>
  );

  if (staff) return <StaffShell appHost={routing.appHost} signedIn>{form}</StaffShell>;
  return (
    <>
      <SiteHeader appMode />
      {form}
      <AppFooter />
    </>
  );
}
