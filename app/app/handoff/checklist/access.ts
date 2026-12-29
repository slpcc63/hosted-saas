import "server-only";

import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { loadRun } from "@/packages/closeout-core";
import { type StaffSession } from "@/packages/closeout-core/staff";
import { getServerSession } from "@/packages/identity/auth/server";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { getStaffSession, getStaffToken } from "../staff/session";

// Who may open or change a checklist: the staff member it belongs to, or the business owner (preview).
// Staff never reach anyone else's checklist: without a match this falls through to the owner's sign-in.
export async function requireChecklistAccess(nextPath: string, runId: string): Promise<{ customerId: string; staff: StaffSession | null }> {
  const staff = await getStaffSession();
  if (staff) {
    const run = await loadRun((statement, values) => db.query(statement, values), staff.customerId, runId);
    if (run && run.workerRef === staff.workerRef) return { customerId: staff.customerId, staff };
  } else if ((await getStaffToken()) && !(await getServerSession())) {
    // A phone that was signed out goes back to the staff sign-in, not the owner's.
    redirect(`${nextPath.replace(/\/checklist\/.*$/, "")}/staff/sign-in`);
  }
  const { customer } = await requireCurrentCustomer(nextPath);
  return { customerId: customer.id, staff: null };
}
