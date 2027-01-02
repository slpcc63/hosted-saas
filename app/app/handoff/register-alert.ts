import "server-only";

import { db } from "@/lib/db";
import { getAppOrigin } from "@/lib/deployment";
import { sendTransactionalEmail } from "@/lib/email";

// Over/short heads-up (Shannon, Dec 29): the owner gets an email when a register count is off by more
// than the amount set on the form (default $10). v1 = owner only; managers come in a later version.
const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export async function sendRegisterAlert(input: { customerId: string; runId: string; itemId: string; summary: string; attention: string; base: string }) {
  const found = await db.query(
    `select c.email, c.company_name, r.worker_name, r.worker_ref, r.shift_name, to_char(r.business_date, 'YYYY-MM-DD') as business_date, ri.title
     from public.handoff_runs r
     join public.customer_profiles c on c.id = r.customer_id
     join public.handoff_run_items ri on ri.run_id = r.id and ri.item_id = $3
     where r.id = $2 and r.customer_id = $1`,
    [input.customerId, input.runId, input.itemId]
  );
  const row = found.rows[0];
  if (!row?.email) return;
  const preview = String(row.worker_ref ?? "").startsWith("preview-");
  const who = row.worker_name ?? "Someone";
  const date = new Date(`${row.business_date}T12:00:00Z`)
    .toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const link = `${getAppOrigin()}${input.base}/checklist/${input.runId}/item/${input.itemId}`;
  const subject = `${preview ? "[Preview] " : ""}Handoff: ${input.attention.replace(/\.$/, "")} · ${row.shift_name}, ${date}`;
  const text = [
    `${who} finished "${row.title}" on the ${row.shift_name} (${date}).`,
    input.attention,
    input.summary,
    "",
    `See the count: ${link}`,
    "",
    "You get this because the count was off by more than the amount set on the register form in Handoff setup."
  ].join("\n");
  const html = `<p>${escapeHtml(who)} finished “${escapeHtml(row.title)}” on the ${escapeHtml(row.shift_name)} (${escapeHtml(date)}).</p>
<p><strong>${escapeHtml(input.attention)}</strong><br>${escapeHtml(input.summary)}</p>
<p><a href="${escapeHtml(link)}">See the count</a></p>
<p style="color:#666;font-size:13px">You get this because the count was off by more than the amount set on the register form in Handoff setup.</p>`;
  await sendTransactionalEmail({
    to: row.email,
    fromName: "Handoff by Doxle",
    subject,
    text,
    html,
    idempotencyKey: `handoff-register-${input.runId}-${input.itemId}-${input.attention}`.slice(0, 250)
  });
}
