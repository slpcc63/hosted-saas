"use server";

import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { prepareSentinelAccount, sentinelProductSlug } from "@/lib/sentinel-delivery";
import { applyStarterConfiguration } from "@/lib/sentinel-dry-run";
import {
  endFreeLevel,
  FreeLevelError,
  isFreeLevel,
  setFreeLevelEnd,
  startFreeLevel
} from "@/packages/billing/free-levels";
import { requireAdmin } from "@/packages/identity/authorization";

const query = (statement: string, values: unknown[]) => db.query(statement, values);

function backTo(formData: FormData) {
  return formData.get("redirectTo") === "/admin/free-levels" ? "/admin/free-levels" : "/app/admin/free-levels";
}

async function finish(redirectTo: string, work: () => Promise<string>): Promise<never> {
  let outcome: string;
  try {
    outcome = `saved=${await work()}`;
  } catch (error) {
    if (!(error instanceof FreeLevelError)) console.error("[free-levels] failed", error);
    outcome = `error=${error instanceof FreeLevelError ? encodeURIComponent(error.message) : "unexpected"}`;
  }
  redirect(`${redirectTo}?${outcome}`);
}

export async function startFreeLevelAction(formData: FormData) {
  const redirectTo = backTo(formData);
  const { userId } = await requireAdmin(redirectTo, "/");

  return finish(redirectTo, async () => {
    const level = formData.get("level");
    if (!isFreeLevel(level)) throw new FreeLevelError("Choose Dry Run or Preview.");

    const client = await db.connect();
    let customerId: string;
    try {
      await client.query("begin");
      const clientQuery = (statement: string, values: unknown[]) => client.query(statement, values);
      ({ customerId } = await startFreeLevel(clientQuery, {
        customerEmail: String(formData.get("customerEmail") ?? ""),
        grantedByUserId: userId,
        level,
        noEndDate: formData.get("noEndDate") === "on",
        productSlug: sentinelProductSlug
      }));
      await applyStarterConfiguration(clientQuery, customerId, { keepExisting: level === "preview" });
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    await prepareSentinelAccount(customerId);
    return level;
  });
}

export async function setFreeLevelEndAction(formData: FormData) {
  const redirectTo = backTo(formData);
  await requireAdmin(redirectTo, "/");
  return finish(redirectTo, async () => {
    const noEndDate = formData.get("end") === "never";
    await setFreeLevelEnd(query, { noEndDate, subscriptionId: String(formData.get("subscriptionId") ?? "") });
    return noEndDate ? "no_end" : "one_month";
  });
}

export async function endFreeLevelAction(formData: FormData) {
  const redirectTo = backTo(formData);
  await requireAdmin(redirectTo, "/");
  return finish(redirectTo, async () => {
    const ended = await endFreeLevel(query, { subscriptionId: String(formData.get("subscriptionId") ?? "") });
    if (!ended) throw new FreeLevelError("That free level was already ended or changed.");
    await prepareSentinelAccount(ended.customerId);
    return "ended";
  });
}
