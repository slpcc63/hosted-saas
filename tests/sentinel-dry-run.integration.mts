// Dry Run and Preview, end to end, with Resend, Twilio and Square replaced by a fake network.
// Every live switch is ON here (texting, missing punches, Square writes), so a message or a
// Square change that slips past Dry Run would show up in `sent`.
//
// Needs the same throwaway local database as the characterization tests:
//   SENTINEL_CHAR_DATABASE_URL=postgres://postgres@127.0.0.1:5432/sentinel_char
//   SENTINEL_CHAR_CONFIRM_DATABASE=sentinel_char
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test, { after, beforeEach } from "node:test";

const databaseUrl = process.env.SENTINEL_CHAR_DATABASE_URL;
const skip = databaseUrl ? false : "SENTINEL_CHAR_DATABASE_URL is not configured";
if (databaseUrl) {
  const parsed = new URL(databaseUrl);
  const name = parsed.pathname.slice(1);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "local database only");
  assert.match(name, /^sentinel_char/, "database name must start with sentinel_char");
  assert.equal(process.env.SENTINEL_CHAR_CONFIRM_DATABASE, name, "SENTINEL_CHAR_CONFIRM_DATABASE must match");
}

for (const key of ["DATABASE_URL_UNPOOLED", "SLPCC63_PRODUCT_RUNTIME", "SMS_LINK_ORIGIN", "VERCEL_ENV", "TCM_QA_HOST",
  "TCM_QA_APP_ORIGIN", "TCM_QA_DATABASE_URL", "TIME_CARD_AUTOMATION_LIVE", "TIME_CARD_AUTOMATION_WINDOW_MINUTES"]) delete process.env[key];
Object.assign(process.env, {
  DATABASE_URL: databaseUrl ?? "postgres://unused@127.0.0.1:1/unused",
  NEXT_PUBLIC_APP_URL: "https://app.example.test",
  RESEND_API_KEY: "re_test_not_real",
  TWILIO_ACCOUNT_SID: "AC_test", TWILIO_AUTH_TOKEN: "twilio_test_not_real", TWILIO_MESSAGING_SERVICE_SID: "MG_test",
  CRON_SECRET: "cron_test_not_real",
  SQUARE_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"), SQUARE_ENVIRONMENT: "sandbox"
});

// ---- fake network: `sent` is everything that would have left the app ----
const sent: string[] = [];
const square = { shifts: [] as object[], openTimecards: [] as object[] };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
globalThis.fetch = (async (resource: string | URL | Request, init?: RequestInit) => {
  const url = String(resource instanceof Request ? resource.url : resource);
  const path = url.replace(/^https:\/\/connect\.squareup(sandbox)?\.com/, "");
  if (path === "/v2/locations") return json({ locations: [{ id: "LOC_1", name: "Main St" }] });
  if (path === "/v2/team-members/search") {
    return json({ team_members: [{ id: "TM_1", given_name: "Sam", family_name: "Rivera" }, { id: "TM_2", given_name: "Lee", family_name: "Chan" }] });
  }
  if (path === "/v2/labor/scheduled-shifts/search") return json({ scheduled_shifts: square.shifts });
  if (path === "/v2/labor/timecards/search") return json({ timecards: String(init?.body).includes("OPEN") ? square.openTimecards : [] });
  sent.push(`${init?.method ?? "GET"} ${url}`);
  if (url === "https://api.resend.com/emails") return json({ id: "email_1" });
  if (url.startsWith("https://api.twilio.com/")) return json({ sid: `SM_${sent.length}_${Date.now()}`, status: "queued" });
  if (path.startsWith("/v2/labor/team-member-wages")) return json({ team_member_wages: [{ hourly_rate: { amount: 2000, currency: "USD" } }] });
  return json({ timecard: { id: "TC_NEW" } });
}) as typeof fetch;

const { db } = await import("@/lib/db");
const { ensureSeedCatalog } = await import("@/lib/seed");
const levels = await import("@/packages/billing/free-levels");
const { getActiveSubscriptionForProduct } = await import("@/packages/billing/subscriptions");
const delivery = await import("@/lib/sentinel-delivery");
const dryRun = await import("@/lib/sentinel-dry-run");
const missing = await import("@/lib/time-card-missing-punch-workflow");
const workflow = await import("@/lib/time-card-email-workflow");
const manager = await import("@/lib/square-time-card-manager");
const { encryptSquareConnectionTokens } = await import("@/lib/square-token-crypto");
after(() => db.end());

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const customer = "11111111-1111-4111-8111-111111111111";
const email = "manager@example.test";
const slug = "square-time-card-manager";

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}
function shift(id: string, member: string, startHoursAgo: number, endHoursAgo: number) {
  return { id, published_shift_details: { team_member_id: member, location_id: "LOC_1", timezone: "America/Los_Angeles", start_at: hoursAgo(startHoursAgo), end_at: hoursAgo(endHoursAgo) } };
}

async function start(level: "dry_run" | "preview", noEndDate = false) {
  const result = await levels.startFreeLevel(query, { customerEmail: email, grantedByUserId: "admin-1", level, noEndDate, productSlug: slug });
  await dryRun.applyStarterConfiguration(query, customer, { keepExisting: level === "preview" });
  await delivery.prepareSentinelAccount(customer);
  return result;
}
const outbox = async () => (await db.query(
  `select channel, kind, recipient from public.sentinel_outbox_messages where customer_id = $1 order by channel, kind, recipient`, [customer]
)).rows.map((row) => `${row.channel}/${row.kind}/${row.recipient}`);
const count = async (table: string) => Number((await db.query(`select count(*)::int as n from public.${table} where customer_id = $1`, [customer])).rows[0].n);
const setSwitches = (value: "true" | "false") => {
  for (const key of ["TIME_CARD_TEXTING_LIVE", "TIME_CARD_MISSING_PUNCH_LIVE", "TIME_CARD_SQUARE_WRITES_LIVE"]) process.env[key] = value;
};

beforeEach(async () => {
  if (skip) return;
  sent.length = 0;
  square.shifts = [shift("SHIFT_1", "TM_1", 30, 24), shift("SHIFT_2", "TM_2", 100, 94)];
  square.openTimecards = [{ id: "TC_OPEN", status: "OPEN", team_member_id: "TM_2", location_id: "LOC_1", start_at: hoursAgo(20) }];
  setSwitches("true");
  await db.query(`truncate public.sentinel_outbox_messages, public.subscriptions, public.plans, public.products, public.customer_profiles,
    public.time_card_employee_contacts, public.time_card_confirmation_requests, public.time_card_missing_punches, public.time_card_sms_messages cascade`);
  await db.query(`insert into public.customer_profiles (id, user_id, email, company_name, contact_name, status)
    values ($1, 'user-1', $2, 'Corner Cafe', 'Pat Manager', 'active')`, [customer, email]);
  const tokens = encryptSquareConnectionTokens({ customerId: customer, accessToken: "sq_access_test", refreshToken: "sq_refresh_test" });
  await db.query(
    `insert into public.square_connections (customer_id, plugin_id, merchant_id, access_token, refresh_token, expires_at, square_environment, authorized_scopes)
     values ($1, $2, 'MERCHANT_1', $3, $4, now() + interval '20 days', 'sandbox', $5)`,
    [customer, slug, tokens.accessToken, tokens.refreshToken, ["TIMECARDS_READ", "TIMECARDS_WRITE", "EMPLOYEES_READ"]]);
  await ensureSeedCatalog();
});

const fullOutbox = [
  "email/manager_summary/manager@example.test",
  "email/missed_clock_out/manager@example.test",
  "email/missing_punch/Lee Chan (no email on file yet)",
  "email/missing_punch/sam@example.test",
  "email/weekly_catch_up/Lee Chan (no email on file yet)",
  "email/weekly_catch_up/sam@example.test",
  "text/missing_punch/+15555550100",
  "text/missing_punch/Lee Chan (no mobile number on file yet)",
  "text/weekly_catch_up/+15555550100",
  "text/weekly_catch_up/Lee Chan (no mobile number on file yet)"
];

async function dryRunWithOneContact() {
  await start("dry_run");
  await workflow.syncTimeCardEmployeesFromSquare(customer);
  // Sam agreed to texts on a real earlier plan: the case most likely to leak a real text.
  await db.query(`update public.time_card_employee_contacts set email = 'sam@example.test', phone = '+15555550100', sms_consent_status = 'opted_in', sms_consent_at = now() where square_team_member_id = 'TM_1'`);
}

for (const switches of ["true", "false"] as const) {
  test(`Dry Run shows every email, text and report and sends none (live switches ${switches})`, { skip }, async () => {
    setSwitches(switches);
    await dryRunWithOneContact();
    assert.deepEqual(await dryRun.runDryRunCheck(customer, { byHand: true }), { problem: null });
    assert.deepEqual(await outbox(), fullOutbox);

    // Again: nothing is repeated.
    await dryRun.runDryRunCheck(customer, { byHand: true });
    assert.deepEqual(await outbox(), fullOutbox);
    assert.deepEqual(sent, [], "nothing may leave the app");
  });
}

test("the 15-minute automation fills the Outbox by itself and sends nothing", { skip }, async () => {
  await start("dry_run");
  const now = new Date();
  await Promise.all([manager.runTimeCardManagerAutomationBatch({ now }), missing.runMissingPunchAutomationBatch({ now })]);
  await workflow.runTimeCardConfirmationAutomationBatch({ now });
  const batch = await dryRun.runDryRunAutomationBatch({ now });
  assert.deepEqual(batch, { customers: [{ customerId: customer, problem: null }], status: "completed" });
  assert.equal((await outbox()).filter((line) => line.includes("/missing_punch/")).length, 4);
  assert.deepEqual(sent, []);
  assert.ok((await delivery.getSentinelLevel(customer)).lastCheckAt);
});

test("an open time card reaches the Outbox at the next 15-minute run, once, unless checks are off", { skip }, async () => {
  await start("dry_run");
  // No check time is due: only the 15-minute run can find it.
  await db.query(`delete from public.square_time_card_manager_schedule_entries where customer_id = $1`, [customer]);
  const alerts = async () => (await outbox()).filter((line) => line.includes("/missed_clock_out/")).length;

  await db.query(`update public.square_time_card_manager_settings set automation_enabled = false where customer_id = $1`, [customer]);
  await dryRun.runDryRunAutomationBatch();
  assert.equal(await alerts(), 0);

  await db.query(`update public.square_time_card_manager_settings set automation_enabled = true where customer_id = $1`, [customer]);
  await dryRun.runDryRunAutomationBatch();
  await dryRun.runDryRunAutomationBatch();
  assert.equal(await alerts(), 1);
  assert.deepEqual(sent, []);
});

test("answering as the employee and approving: no email, no Square change, no saved text consent", { skip }, async () => {
  await dryRunWithOneContact();
  await dryRun.runDryRunCheck(customer, { byHand: true });
  const body = (await db.query(`select body_text from public.sentinel_outbox_messages where kind = 'missing_punch' and channel = 'email' and recipient = 'sam@example.test'`)).rows[0].body_text;
  const token = body.match(/time-card-response\/([A-Za-z0-9_-]+)/)[1];
  assert.equal(await delivery.isDryRunToken("request", token), true);

  await assert.rejects(workflow.saveTimeCardEmployeeSmsConsent({ consent: true, phone: "5555550199", token }), /not saved during a dry run/);
  const punch = (await db.query(`select scheduled_start_at, scheduled_end_at from public.time_card_missing_punches where square_team_member_id = 'TM_1'`)).rows[0];
  const clock = (value: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Los_Angeles" }).format(new Date(value));
  const times = { timeIn: clock(punch.scheduled_start_at), timeOut: clock(punch.scheduled_end_at) };
  const shiftDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(punch.scheduled_start_at));
  const submitted = await workflow.submitTimeCardEmployeeResponse({ token, responseCode: "b", responseNote: "", shiftDate, ...times });
  await workflow.reviewTimeCardConfirmationRequest({ customerId: customer, decision: "approved", managerNote: "", requestId: submitted.requestId, reviewerUserId: "user-1", shiftDate, ...times });
  assert.equal((await missing.applyApprovedMissingPunch(submitted)).status, "applied");

  const lines = await outbox();
  assert.ok(lines.includes("email/manager_reply_notice/manager@example.test"));
  assert.ok(lines.includes("square/square_change/Sam Rivera"));
  assert.deepEqual(sent, [], "no message and no Square write");
});

test("going live clears the dry run's made-up work, keeps team and settings, then sends for real", { skip }, async () => {
  await dryRunWithOneContact();
  await dryRun.runDryRunCheck(customer, { byHand: true });
  await db.query(`update public.time_card_confirmation_settings set grace_minutes = 45 where customer_id = $1`, [customer]);
  await db.query(`insert into public.time_card_sms_messages (customer_id, twilio_message_sid, direction, body, status) values ($1, 'SM_real_stop', 'inbound', 'STOP', 'processed')`, [customer]);
  assert.ok(await count("time_card_missing_punches") > 0);

  await start("preview");
  for (const table of ["time_card_missing_punches", "time_card_confirmation_requests", "time_card_missing_punch_digests", "time_card_confirmation_runs", "square_time_card_manager_alert_log"]) {
    assert.equal(await count(table), 0, table);
  }
  assert.equal(await count("time_card_sms_messages"), 1, "the real incoming text is kept");
  assert.equal(await count("time_card_employee_contacts"), 2);
  assert.equal((await outbox()).length, fullOutbox.length, "Outbox history is kept");
  assert.equal((await workflow.getOrCreateTimeCardConfirmationSettings(customer)).graceMinutes, 45, "settings are kept");
  assert.equal((await delivery.getSentinelLevel(customer)).dryRunStartedAt, null);
  assert.deepEqual(sent, []);

  await missing.runMissingPunchAutomationBatch({ now: new Date() });
  assert.deepEqual(sent.map((line) => line.split("/")[2]), ["api.resend.com", "api.twilio.com"], "Sam gets one real email and one real text");
});

test("Preview: one month by default, no end date on request, and it can be changed later", { skip }, async () => {
  const days = async () => {
    const end = (await delivery.getSentinelLevel(customer)).accessEndsAt;
    return end ? Math.round((end.getTime() - Date.now()) / 86_400_000) : null;
  };
  const { subscriptionId } = await start("preview");
  assert.ok([28, 29, 30, 31].includes((await days())!));
  await levels.setFreeLevelEnd(query, { noEndDate: true, subscriptionId });
  assert.equal(await days(), null);
  await levels.setFreeLevelEnd(query, { noEndDate: false, subscriptionId });
  assert.ok((await days())! >= 28);
  await start("preview", true);
  assert.equal(await days(), null);
  assert.equal(await count("subscriptions"), 1);
});

test("an ended Preview or Dry Run sends nothing, by schedule or by button", { skip }, async () => {
  for (const level of ["preview", "dry_run"] as const) {
    const { subscriptionId } = await start(level);
    await workflow.syncTimeCardEmployeesFromSquare(customer);
    await db.query(`update public.time_card_employee_contacts set email = 'sam@example.test' where square_team_member_id = 'TM_1'`);
    if (level === "preview") await db.query(`update public.subscriptions set access_ends_at = now() - interval '1 minute' where id = $1`, [subscriptionId]);
    else await levels.endFreeLevel(query, { customerId: customer, subscriptionId });

    assert.equal(await getActiveSubscriptionForProduct({ customerId: customer, productSlug: slug }), null);
    assert.equal(await delivery.getSentinelDeliveryMode(customer), "stopped");
    const before = await outbox();
    assert.deepEqual((await missing.runMissingPunchAutomationBatch({ now: new Date() })).customers, []);
    await dryRun.runDryRunAutomationBatch();
    const employee = (await db.query(`select id from public.time_card_employee_contacts where square_team_member_id = 'TM_1'`)).rows[0].id;
    await assert.rejects(workflow.createAndSendTimeCardConfirmationRequest({ customerId: customer, employeeId: employee, periodStart: "2026-12-01", periodEnd: "2026-12-07" }), /has ended/);
    await assert.rejects(dryRun.runDryRunCheck(customer, { byHand: true }), /not on Dry Run/);
    assert.deepEqual(await outbox(), before);
    assert.deepEqual(sent, [], level);
  }
});

test("a free level can't replace a paid plan, and one customer can't stop another's", { skip }, async () => {
  const { subscriptionId } = await start("preview");
  assert.equal(await levels.endFreeLevel(query, { customerId: "99999999-9999-4999-8999-999999999999", subscriptionId }), null);
  await db.query(`update public.subscriptions set stripe_subscription_id = 'sub_test', plan_id = (select id from public.plans where name = 'Scale') where id = $1`, [subscriptionId]);
  await assert.rejects(start("dry_run"), /has a paid plan/);
  assert.equal(await levels.endFreeLevel(query, { subscriptionId }), null);
  assert.equal(await delivery.getSentinelDeliveryMode(customer), "live");
});

test("if the level can't be looked up, the send fails instead of going out", { skip }, async () => {
  await assert.rejects(delivery.sendSentinelEmail({ customerId: "not-a-customer-id", kind: "test_email", html: "x", subject: "x", to: "a@example.test" }));
  assert.deepEqual(sent, []);
});
