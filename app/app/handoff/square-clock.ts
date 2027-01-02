import "server-only";

import { db } from "@/lib/db";
import { findHandoffClockIn, getHandoffSquareStatus, type HandoffClockIn } from "@/lib/handoff-square";
import { loadSettings, runProgress, type Run } from "@/packages/closeout-core";
import type { StaffSession } from "@/packages/closeout-core/staff";

import type { ClockOutPrompt } from "./checklist/checklist-view";

const query = (statement: string, values: unknown[]) => db.query(statement, values);

// The staff member's open Square clock-in, matched by the email or phone the manager entered for them.
export async function squareClockInFor(staff: StaffSession): Promise<HandoffClockIn | null> {
  const contact = await query(`select email, phone from public.handoff_staff where id = $1 and customer_id = $2`, [staff.staffId, staff.customerId]);
  const row = contact.rows[0];
  if (!row) return null;
  return findHandoffClockIn(staff.customerId, { email: row.email ?? null, phone: row.phone ?? null });
}

// What the finished checklist says about clocking out, from the business's clock-out level (step 6).
export async function clockOutPromptFor(customerId: string, staff: StaffSession | null, run: Run): Promise<ClockOutPrompt | null> {
  if (run.status === "clocked_out") {
    const at = await query(`select clocked_out_at from public.handoff_runs where id = $1`, [run.id]);
    const time = at.rows[0]?.clocked_out_at ? new Date(at.rows[0].clocked_out_at) : null;
    const { timeZone } = await loadSettings(query, customerId);
    return { kind: "done", at: time ? time.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone }) : "just now" };
  }
  if (!runProgress(run).allFinished) return null;
  const { clockOutLevel } = await loadSettings(query, customerId);
  if (clockOutLevel === "off") return null;
  if (clockOutLevel === "nudge") return { kind: "remind" };
  const square = await getHandoffSquareStatus(customerId);
  if (!square.canClockOut) return { kind: "remind" };
  if (!staff) return { kind: "button", automatic: clockOutLevel === "auto", preview: true };
  return (await squareClockInFor(staff)) ? { kind: "button", automatic: clockOutLevel === "auto", preview: false } : { kind: "remind" };
}
