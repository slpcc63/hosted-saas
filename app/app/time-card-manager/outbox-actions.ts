"use server";

import { redirect } from "next/navigation";

import { runDryRunCheck } from "@/lib/sentinel-dry-run";
import { requireCurrentCustomer } from "@/packages/identity/customers";

export async function checkSquareNowAction(formData: FormData) {
  const redirectTo = formData.get("redirectTo") === "/time-card-manager" ? "/time-card-manager" : "/app/time-card-manager";
  const { customer } = await requireCurrentCustomer(redirectTo);
  // Refuses unless the account is on Dry Run, so this button can never send anything.
  const { problem } = await runDryRunCheck(customer.id, { byHand: true });
  redirect(`${redirectTo}?${problem ? "error=dry_run_check_problem" : "saved=dry_run_checked"}`);
}
