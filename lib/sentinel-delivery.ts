import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { type SendTransactionalEmailInput, getDefaultManagedSenderEmail, sendTransactionalEmail } from "@/lib/email";
import { isTimeCardSmsLive, sendTwilioMessage } from "@/lib/twilio";
import { subscriptionGivesAccess } from "@/packages/billing/access-rule";
import { type FreeLevel, freeLevelFromPlan } from "@/packages/billing/free-levels";
import { getSubscriptionsForCustomer } from "@/packages/billing/subscriptions";

// The one way out for everything Sentinel sends. Each send looks up the account's level first:
//   live      sends for real
//   dry_run   writes the message to the account's Outbox instead. Nothing leaves the app.
//   stopped   a Dry Run or Preview that has ended: sends nothing and says so
// If the lookup fails, it throws, so a database problem can never turn into a real message.
// tests/sentinel-delivery.test.mts fails if a Sentinel file calls the raw senders directly.

export const sentinelProductSlug = "square-time-card-manager";

export type SentinelDeliveryMode = "live" | "dry_run" | "stopped";

export type SentinelMessageKind =
  | "missing_punch"
  | "confirmation"
  | "confirmation_reminder"
  | "weekly_catch_up"
  | "manager_summary"
  | "manager_reply_notice"
  | "missed_clock_out"
  | "test_email"
  | "square_change";

export type SentinelOutboxMessage = {
  bodyHtml: string | null;
  bodyText: string;
  channel: "email" | "text" | "square";
  createdAt: Date;
  id: string;
  kind: SentinelMessageKind;
  recipient: string;
  sender: string | null;
  subject: string | null;
};

const noEmailYet = "No email on file yet";
const noPhoneYet = "No mobile number on file yet";

export async function getSentinelLevel(customerId: string): Promise<{
  accessEndsAt: Date | null;
  dryRunStartedAt: string | null;
  lastCheckAt: Date | null;
  lastCheckProblem: string | null;
  level: FreeLevel | null;
  mode: SentinelDeliveryMode;
  subscriptionId: string | null;
}> {
  const rows = (await getSubscriptionsForCustomer(customerId))
    .filter((subscription) => subscription.productSlug === sentinelProductSlug);
  // The same pick as getActiveSubscriptionForProduct: a paid plan wins, then the newest.
  const usable = rows.filter((row) => subscriptionGivesAccess(row));
  const row = usable.find((entry) => entry.stripeSubscriptionId) ?? usable[0] ?? rows[0];
  const settings = row?.customSettings ?? {};
  const level = freeLevelFromPlan(row?.planName);
  const text = (key: string) => (typeof settings[key] === "string" ? String(settings[key]) : null);
  const lastCheckAt = text("dryRunLastCheckAt");

  return {
    accessEndsAt: row?.accessEndsAt ?? null,
    dryRunStartedAt: rows
      .map((entry) => entry.customSettings.dryRunStartedAt)
      .find((value): value is string => typeof value === "string") ?? null,
    lastCheckAt: lastCheckAt ? new Date(lastCheckAt) : null,
    lastCheckProblem: text("dryRunLastCheckProblem"),
    level,
    // Accounts that never had a free level keep today's behavior exactly.
    mode: !level ? "live" : !usable.length ? "stopped" : level === "dry_run" ? "dry_run" : "live",
    subscriptionId: row?.id ?? null
  };
}

export async function getSentinelDeliveryMode(customerId: string) {
  return (await getSentinelLevel(customerId)).mode;
}

// Call before any Sentinel work for an account. Leaving Dry Run (to Preview, a paid plan, or
// nothing) clears what the dry run made up, so nobody live is told "already asked" about a message
// that never went out. Outbox history, team, settings and the schedule are kept.
export async function prepareSentinelAccount(customerId: string) {
  const level = await getSentinelLevel(customerId);
  if (level.dryRunStartedAt && level.mode !== "dry_run") {
    await clearDryRunWork(customerId, level.dryRunStartedAt);
  }
  return level;
}

async function clearDryRunWork(customerId: string, startedAt: string) {
  const client = await db.connect();
  try {
    await client.query("begin");
    const values = [customerId, startedAt];
    // Order matters: requests point at punches. Audit events and digest items go with their parents.
    for (const [table, column] of [
      ["time_card_sms_messages", "created_at"],
      ["time_card_missing_punch_digests", "created_at"],
      ["time_card_confirmation_requests", "created_at"],
      ["time_card_missing_punches", "first_detected_at"],
      ["time_card_confirmation_runs", "created_at"],
      ["square_time_card_manager_alert_log", "first_alerted_at"]
    ]) {
      await client.query(
        `delete from public.${table} where customer_id = $1 and ${column} >= $2::timestamptz${
          // A real text from an employee (such as STOP) is never dry-run data.
          table === "time_card_sms_messages" ? " and twilio_message_sid like 'dry\\_run\\_%'" : ""
        }`,
        values
      );
    }
    await client.query(
      `update public.subscriptions
       set custom_settings = custom_settings - 'dryRunStartedAt' - 'dryRunLastCheckAt' - 'dryRunLastCheckProblem',
           updated_at = now()
       from public.products
       where products.id = subscriptions.product_id and products.slug = $2 and subscriptions.customer_id = $1`,
      [customerId, sentinelProductSlug]
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function requireSendingMode(customerId: string) {
  const mode = await getSentinelDeliveryMode(customerId);
  if (mode === "stopped") {
    throw new Error("This account's free Sentinel level has ended, so nothing was sent");
  }
  return mode;
}

// Who a message goes to, or null when it should not be sent on that channel. Dry Run also shows
// messages to people whose email or mobile number is still missing.
export function emailRecipient(mode: SentinelDeliveryMode, email: unknown) {
  if (typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return email;
  return mode === "dry_run" ? noEmailYet : null;
}

export function textRecipient(mode: SentinelDeliveryMode, contact: { phone: unknown; smsConsentStatus: unknown }) {
  const phone = typeof contact.phone === "string" && contact.phone ? contact.phone : null;
  if (mode === "dry_run") {
    return contact.smsConsentStatus === "opted_out" ? null : phone ?? noPhoneYet;
  }
  return isTimeCardSmsLive() && contact.smsConsentStatus === "opted_in" ? phone : null;
}

export async function recordOutboxMessage(input: {
  bodyHtml?: string;
  bodyText: string;
  channel: SentinelOutboxMessage["channel"];
  customerId: string;
  dedupeKey?: string;
  kind: SentinelMessageKind;
  recipient: string;
  sender?: string;
  subject?: string;
}) {
  await db.query(
    `insert into public.sentinel_outbox_messages (
       customer_id, channel, kind, recipient, sender, subject, body_html, body_text, dedupe_key
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (customer_id, dedupe_key) do nothing`,
    [
      input.customerId, input.channel, input.kind, input.recipient, input.sender ?? null,
      input.subject ?? null, input.bodyHtml ?? null, input.bodyText, input.dedupeKey ?? null
    ]
  );
}

export async function sendSentinelEmail(
  input: SendTransactionalEmailInput & { customerId: string; kind: SentinelMessageKind }
) {
  const { customerId, kind, ...email } = input;
  if ((await requireSendingMode(customerId)) === "dry_run") {
    const address = email.fromEmail?.trim() || getDefaultManagedSenderEmail();
    await recordOutboxMessage({
      bodyHtml: email.html,
      bodyText: email.text ?? "",
      channel: "email",
      customerId,
      dedupeKey: email.idempotencyKey,
      kind,
      recipient: Array.isArray(email.to) ? email.to.join(", ") : email.to,
      sender: email.fromName ? `${email.fromName} <${address}>` : address,
      subject: email.subject
    });
    return { id: `dry_run_${randomUUID()}` };
  }
  return sendTransactionalEmail(email);
}

export async function sendSentinelText(
  input: Parameters<typeof sendTwilioMessage>[0] & { customerId: string; kind: SentinelMessageKind }
): ReturnType<typeof sendTwilioMessage> {
  const { customerId, kind, ...message } = input;
  if ((await requireSendingMode(customerId)) === "dry_run") {
    await recordOutboxMessage({ bodyText: message.body, channel: "text", customerId, kind, recipient: message.to });
    return { errorCode: null, errorMessage: null, sid: `dry_run_${randomUUID()}`, status: "dry_run" };
  }
  return sendTwilioMessage(message);
}

export async function getOutbox(customerId: string, limit = 200) {
  const [messages, counts] = await Promise.all([
    db.query(
      `select id, channel, kind, recipient, sender, subject, body_html, body_text, created_at
       from public.sentinel_outbox_messages
       where customer_id = $1 order by created_at desc, id limit $2`,
      [customerId, limit]
    ),
    db.query(
      `select channel, count(*)::int as count from public.sentinel_outbox_messages where customer_id = $1 group by channel`,
      [customerId]
    )
  ]);
  const count = (channel: string) => Number(counts.rows.find((row) => row.channel === channel)?.count ?? 0);
  return {
    counts: { email: count("email"), square: count("square"), text: count("text") },
    messages: messages.rows.map((row): SentinelOutboxMessage => ({
      bodyHtml: typeof row.body_html === "string" ? row.body_html : null,
      bodyText: String(row.body_text),
      channel: row.channel,
      createdAt: new Date(String(row.created_at)),
      id: String(row.id),
      kind: row.kind,
      recipient: String(row.recipient),
      sender: typeof row.sender === "string" ? row.sender : null,
      subject: typeof row.subject === "string" ? row.subject : null
    }))
  };
}

// True when an employee link (response or weekly review) belongs to an account on Dry Run.
export async function isDryRunToken(table: "digest" | "request", token: string) {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const result = await db.query(
    table === "digest"
      ? `select customer_id from public.time_card_missing_punch_digests where response_token_hash = $1`
      : `select customer_id from public.time_card_confirmation_requests where response_token_hash = $1`,
    [tokenHash]
  );
  return result.rows[0] ? (await getSentinelDeliveryMode(String(result.rows[0].customer_id))) === "dry_run" : false;
}
