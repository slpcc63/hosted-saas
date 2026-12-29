"use server";

import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { prepareSentinelAccount } from "@/lib/sentinel-delivery";
import { endFreeLevel } from "@/packages/billing/free-levels";
import { requireCurrentCustomer } from "@/packages/identity/customers";

// A customer stopping their own Dry Run or Preview.
export async function stopFreeLevelAction(formData: FormData) {
  const redirectTo = formData.get("redirectTo") === "/subscriptions" ? "/subscriptions" : "/app/subscriptions";
  const { customer } = await requireCurrentCustomer(redirectTo);
  const ended = await endFreeLevel((statement, values) => db.query(statement, values), {
    customerId: customer.id,
    subscriptionId: String(formData.get("subscriptionId") ?? "")
  });
  if (ended) await prepareSentinelAccount(customer.id);
  redirect(`${redirectTo}?saved=free_level_stopped`);
}
