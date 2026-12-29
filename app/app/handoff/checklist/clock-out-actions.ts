"use server";

import { notFound, redirect } from "next/navigation";

import { db } from "@/lib/db";
import { clockOutInSquare } from "@/lib/handoff-square";
import { loadRun, loadSettings, markClockedOut, runProgress, SetupError } from "@/packages/closeout-core";

import { isHandoffPreviewEnabled } from "../preview";
import { squareClockInFor } from "../square-clock";
import { requireChecklistAccess } from "./access";

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "Clock me out" on a finished checklist: ends the person's own open shift in Square, then closes the
// checklist. Only the staff member themselves, only with a clock-out level that allows it.
export async function clockOutAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = String(formData.get("appHost") ?? "") === "1" ? "/handoff" : "/app/handoff";
  const runId = String(formData.get("runId") ?? "");
  if (!uuid.test(runId)) notFound();
  const back = `${base}/checklist/${runId}`;
  const { customerId, staff } = await requireChecklistAccess(back, runId);
  let problem: string | null = null;
  try {
    if (!staff) throw new SetupError("Only the staff member can clock themselves out.");
    const { clockOutLevel } = await loadSettings(query, customerId);
    if (clockOutLevel !== "unlock" && clockOutLevel !== "auto") throw new SetupError("Clock out in Square as usual.");
    const run = await loadRun(query, customerId, runId);
    if (!run || !runProgress(run).allFinished) throw new SetupError("Finish the checklist first, then clock out.");
    const clock = await squareClockInFor(staff);
    if (!clock) throw new SetupError("Couldn't find you clocked in on Square. Clock out in Square as usual.");
    const result = await clockOutInSquare(customerId, clock.timecardId, clock.teamMemberId);
    if (!result.ok) throw new SetupError(result.reason);
    await markClockedOut(query, customerId, runId, result.endedAt);
  } catch (error) {
    if (!(error instanceof SetupError)) console.error("Handoff clock-out failed", error);
    problem = error instanceof SetupError ? error.message : "unexpected";
  }
  redirect(problem ? `${back}?error=${encodeURIComponent(problem)}` : back);
}
