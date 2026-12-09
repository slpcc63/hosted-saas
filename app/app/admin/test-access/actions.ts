"use server";

import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { requireAdmin } from "@/packages/identity/authorization";
import {
  grantTestAccess,
  isTestAccessAllowed,
  revokeTestAccess,
  TestAccessError
} from "@/packages/billing/complimentary-access";

const query = (statement: string, values: unknown[]) => db.query(statement, values);

function backTo(formData: FormData) {
  const value = String(formData.get("redirectTo") ?? "");
  return value === "/admin/test-access" ? value : "/app/admin/test-access";
}

function errorCode(error: unknown) {
  return error instanceof TestAccessError ? encodeURIComponent(error.message) : "unexpected";
}

export async function grantTestAccessAction(formData: FormData) {
  const redirectTo = backTo(formData);
  const { userId } = await requireAdmin(redirectTo, "/");

  if (!isTestAccessAllowed()) {
    redirect(`${redirectTo}?error=${encodeURIComponent("Test access is turned off here.")}`);
  }

  let outcome: string;

  try {
    const result = await grantTestAccess(query, {
      customerEmail: String(formData.get("customerEmail") ?? ""),
      grantedByUserId: userId,
      planId: String(formData.get("planId") ?? "")
    });
    outcome = result.created ? "saved=granted" : "saved=already_active";
  } catch (error) {
    outcome = `error=${errorCode(error)}`;
  }

  redirect(`${redirectTo}?${outcome}`);
}

export async function revokeTestAccessAction(formData: FormData) {
  const redirectTo = backTo(formData);
  await requireAdmin(redirectTo, "/");

  if (!isTestAccessAllowed()) {
    redirect(`${redirectTo}?error=${encodeURIComponent("Test access is turned off here.")}`);
  }

  let outcome: string;

  try {
    const result = await revokeTestAccess(query, {
      subscriptionId: String(formData.get("subscriptionId") ?? "")
    });
    outcome = result.revoked ? "saved=revoked" : `error=${encodeURIComponent("That test access was already removed.")}`;
  } catch (error) {
    outcome = `error=${errorCode(error)}`;
  }

  redirect(`${redirectTo}?${outcome}`);
}
