import "server-only";

import type { User } from "better-auth";
import { APIError } from "better-auth/api";

import { db } from "@/lib/db";
import { sendTransactionalEmail } from "@/lib/email";
import { createDeleteAccountContent, createVerifyEmailContent } from "@/packages/identity/app-sign-in-content";

export async function sendVerifyEmail(input: { user: User; url: string }) {
  const content = createVerifyEmailContent({ displayName: input.user.name, verifyUrl: input.url });
  await sendTransactionalEmail({ fromName: "Doxle", html: content.html, subject: content.subject, text: content.text, to: input.user.email });
}

export async function sendDeleteAccountEmail(input: { user: User; url: string }) {
  const content = createDeleteAccountContent({ displayName: input.user.name, deleteUrl: input.url });
  await sendTransactionalEmail({ fromName: "Doxle", html: content.html, subject: content.subject, text: content.text, to: input.user.email });
}

// Why an account cannot be deleted by its owner, or null if it can. An admin keeps the account, and so does a business
// profile with billing (a payment account or a subscription) or with any records of its own, found from the tables
// that point at it. Deleting those would delete business records too, so those people write to support instead.
export async function whyAccountIsKept(userId: string): Promise<string | null> {
  const admin = await db.query(`select 1 from public.app_admins where user_id = $1`, [userId]);
  if (admin.rowCount) return "Admin accounts cannot be deleted here.";

  const profiles = (await db.query<{ id: string; billing: boolean }>(
    `select c.id, (c.stripe_customer_id is not null or exists (select 1 from public.subscriptions s where s.customer_id = c.id)) as billing
     from public.customer_profiles c where c.user_id = $1`, [userId])).rows;
  const kept = "This account has billing or business records. Write to support to close it.";
  if (profiles.some((profile) => profile.billing)) return kept;
  if (!profiles.length) return null;

  // Every table with a foreign key to a business profile. The names come from the database's own catalog.
  const pointers = (await db.query<{ source: string; column_name: string }>(
    `select c.conrelid::regclass::text as source, quote_ident(a.attname) as column_name
     from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.customer_profiles'::regclass and array_length(c.conkey, 1) = 1`)).rows;
  for (const { source, column_name } of pointers) {
    const found = await db.query(`select 1 from ${source} where ${column_name} = any($1::uuid[]) limit 1`, [profiles.map((profile) => profile.id)]);
    if (found.rowCount) return kept;
  }
  return null;
}

export async function refuseKeptAccount(user: User) {
  const reason = await whyAccountIsKept(user.id);
  if (reason) {
    throw new APIError("FORBIDDEN", { message: reason });
  }
}

// Once the account is gone, its empty business profile goes too. whyAccountIsKept made sure it holds nothing else.
export async function removeEmptyProfile(user: User) {
  await db.query(`delete from public.customer_profiles where user_id = $1 and stripe_customer_id is null`, [user.id]);
}
