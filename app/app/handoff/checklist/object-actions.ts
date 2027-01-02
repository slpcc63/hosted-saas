"use server";

import { notFound, redirect } from "next/navigation";
import { after } from "next/server";

import { db } from "@/lib/db";
import { SetupError, submitObject } from "@/packages/closeout-core";

import { isHandoffPreviewEnabled } from "../preview";
import { sendRegisterAlert } from "../register-alert";
import { requireChecklistAccess } from "./access";

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reserved = new Set(["appHost", "runId", "itemId"]);

// Saves a linked form (e.g. the register count). Complete → back to the checklist, item checked.
// Not complete yet → saved as a draft, back on the form with what's still needed.
export async function submitObjectAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = String(formData.get("appHost") ?? "") === "1" ? "/handoff" : "/app/handoff";
  const runId = String(formData.get("runId") ?? "");
  const itemId = String(formData.get("itemId") ?? "");
  if (!uuid.test(runId) || !uuid.test(itemId)) notFound();
  const formPath = `${base}/checklist/${runId}/item/${itemId}`;
  const { customerId } = await requireChecklistAccess(formPath, runId);

  const raw: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (typeof value === "string" && !reserved.has(name) && !name.startsWith("$")) raw[name] = value.slice(0, 40);
  }
  let target: string;
  try {
    const result = await submitObject(query, customerId, runId, itemId, raw);
    if (result.newlyFlagged && result.attention) {
      const attention = result.attention;
      // Sent after the page answers, so a slow or failing email never blocks the person.
      after(() =>
        sendRegisterAlert({ customerId, runId, itemId, summary: result.summary, attention, base }).catch((error) =>
          console.error("Handoff register alert failed", error instanceof Error ? error.message : error)));
    }
    target = result.complete ? `${base}/checklist/${runId}?saved=form#item-${itemId}` : `${formPath}?saved=draft`;
  } catch (error) {
    if (!(error instanceof SetupError)) console.error("Handoff form save failed", error);
    target = `${formPath}?error=${error instanceof SetupError ? encodeURIComponent(error.message) : "unexpected"}`;
  }
  redirect(target);
}
