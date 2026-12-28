"use server";

import { notFound, redirect } from "next/navigation";

import { db } from "@/lib/db";
import { loadRun, setItemStatus, SetupError, startRun } from "@/packages/closeout-core";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { localNow } from "../local-time";
import { isHandoffPreviewEnabled } from "../preview";
import { requireChecklistAccess } from "./access";

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function basePath(formData: FormData) {
  return text(formData, "appHost") === "1" ? "/handoff" : "/app/handoff";
}

function errorParam(error: unknown) {
  if (!(error instanceof SetupError)) console.error("Handoff checklist change failed", error);
  return `error=${error instanceof SetupError ? encodeURIComponent(error.message) : "unexpected"}`;
}

// Owner preview: start a checklist as if a staff member had just clocked in.
export async function startPreviewAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = basePath(formData);
  const { customer } = await requireCurrentCustomer(`${base}/preview`);
  const name = text(formData, "name").trim().slice(0, 80) || "Preview";
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "preview";
  let target: string;
  try {
    const { runId, matchedBy } = await startRun(query, customer.id, {
      workerRef: `preview-${slug}`,
      workerName: name,
      clockIn: text(formData, "clockIn"),
      businessDate: text(formData, "businessDate"),
      clockedInAt: null
    });
    target = `${base}/checklist/${runId}?matched=${matchedBy}`;
  } catch (error) {
    target = `${base}/preview?${errorParam(error)}`;
  }
  redirect(target);
}

// Switch this person's checklist to another shift (same person, same day).
export async function switchShiftAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = basePath(formData);
  const runId = text(formData, "runId");
  if (!uuid.test(runId)) notFound();
  const { customerId } = await requireChecklistAccess(`${base}/checklist/${runId}`, runId);
  let target: string;
  try {
    const run = await loadRun(query, customerId, runId);
    if (!run) throw new SetupError("That checklist no longer exists.");
    const { runId: next } = await startRun(
      query,
      customerId,
      { workerRef: run.workerRef, workerName: run.workerName ?? "", businessDate: run.businessDate, clockIn: localNow(null).time },
      text(formData, "shiftId")
    );
    target = `${base}/checklist/${next}?matched=chosen`;
  } catch (error) {
    target = `${base}/checklist/${runId}?${errorParam(error)}`;
  }
  redirect(target);
}

// Done / undo / "couldn't get to it" with a note.
export async function setItemStatusAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = basePath(formData);
  const runId = text(formData, "runId");
  if (!uuid.test(runId)) notFound();
  const { customerId } = await requireChecklistAccess(`${base}/checklist/${runId}`, runId);
  const itemId = text(formData, "itemId");
  const status = text(formData, "status");
  let outcome = "";
  try {
    if (!["open", "done", "not_done"].includes(status)) throw new SetupError("Something went wrong. Nothing was changed.");
    await setItemStatus(query, customerId, runId, itemId, status as "open" | "done" | "not_done", text(formData, "note"));
  } catch (error) {
    outcome = errorParam(error);
  }
  const anchor = uuid.test(itemId) ? `#item-${itemId}` : "";
  redirect(`${base}/checklist/${runId}${outcome ? `?${outcome}` : ""}${anchor}`);
}
