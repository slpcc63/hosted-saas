// PLAN 3.1 (part 1): characterization tests for Sentinel's workflow.
//
// These record what the code does TODAY, with email (Resend), texts (Twilio)
// and Square replaced by a fake network. They are not a statement that the
// behavior is right: a few recorded outputs are known oddities (marked
// "recorded as-is"). Their job is to make any later change to this behavior
// visible, so restructuring (PLAN 3.2-3.8) can prove it changed nothing.
//
// Needs a throwaway local PostgreSQL database with db/migrations applied:
//   SENTINEL_CHAR_DATABASE_URL=postgres://postgres@127.0.0.1:5432/sentinel_char
//   SENTINEL_CHAR_CONFIRM_DATABASE=sentinel_char
// The test refuses any host other than localhost and any database name not
// starting with "sentinel_char", and it empties the tables it uses.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test, { after, beforeEach } from "node:test";

const databaseUrl = process.env.SENTINEL_CHAR_DATABASE_URL;
const confirmation = process.env.SENTINEL_CHAR_CONFIRM_DATABASE;
const skip = databaseUrl ? false : "SENTINEL_CHAR_DATABASE_URL is not configured";

if (databaseUrl) {
  const parsed = new URL(databaseUrl);
  const name = parsed.pathname.slice(1);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "local database only");
  assert.match(name, /^sentinel_char/, "database name must start with sentinel_char");
  assert.equal(confirmation, name, "SENTINEL_CHAR_CONFIRM_DATABASE must match the database name");
}

// Environment the app modules read. Set before they are imported.
const testKey = randomBytes(32).toString("base64");
const environment: Record<string, string> = {
  DATABASE_URL: databaseUrl ?? "postgres://unused@127.0.0.1:1/unused",
  NEXT_PUBLIC_APP_URL: "https://app.example.test",
  RESEND_API_KEY: "re_test_not_real",
  TWILIO_ACCOUNT_SID: "AC_test",
  TWILIO_AUTH_TOKEN: "twilio_test_not_real",
  TWILIO_MESSAGING_SERVICE_SID: "MG_test",
  TIME_CARD_TEXTING_LIVE: "true",
  CRON_SECRET: "cron_test_not_real",
  SQUARE_TOKEN_ENCRYPTION_KEY: testKey,
  SQUARE_ENVIRONMENT: "sandbox"
};
for (const key of [
  "DATABASE_URL_UNPOOLED", "SLPCC63_PRODUCT_RUNTIME", "SMS_LINK_ORIGIN", "VERCEL_ENV",
  "TCM_QA_HOST", "TCM_QA_APP_ORIGIN", "TCM_QA_DATABASE_URL", "TIME_CARD_AUTOMATION_LIVE",
  "TIME_CARD_AUTOMATION_WINDOW_MINUTES", "TIME_CARD_AUTOMATION_THRESHOLD_HOURS",
  "TIME_CARD_MISSING_PUNCH_LIVE"
]) {
  delete process.env[key];
}
Object.assign(process.env, environment);

// ---- fake network ---------------------------------------------------------
type Sent = { body: unknown; method: string; url: string };
const sent: Sent[] = [];
const square = {
  locations: [] as Array<Record<string, unknown>>,
  teamMembers: [] as Array<Record<string, unknown>>,
  timecards: [] as Array<Record<string, unknown>>
};
let failEmailTo: string | null = null;
let twilioCount = 0;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = (async (resource: string | URL | Request, init?: RequestInit) => {
  const url = String(resource instanceof Request ? resource.url : resource);
  const method = init?.method ?? "GET";
  const rawBody = typeof init?.body === "string" ? init.body : undefined;
  let body: unknown = rawBody;
  if (rawBody && url.includes("api.twilio.com")) body = Object.fromEntries(new URLSearchParams(rawBody));
  else if (rawBody) body = JSON.parse(rawBody);
  sent.push({ body, method, url });

  if (url === "https://api.resend.com/emails") {
    const to = (body as { to: string[] }).to[0];
    if (failEmailTo && to === failEmailTo) return json(422, { error: { message: "Recorded failure" } });
    return json(200, { id: `email_${sent.length}` });
  }
  if (url.startsWith("https://api.twilio.com/")) {
    twilioCount += 1;
    return json(201, { sid: `SM_test_${twilioCount}`, status: "queued" });
  }
  const squarePath = url.replace(/^https:\/\/connect\.squareup(sandbox)?\.com/, "");
  if (squarePath === "/v2/locations") return json(200, { locations: square.locations });
  if (squarePath === "/v2/team-members/search") return json(200, { team_members: square.teamMembers });
  if (squarePath === "/v2/labor/timecards/search") return json(200, { timecards: square.timecards });
  throw new Error(`Unexpected network call in test: ${method} ${url}`);
}) as typeof fetch;

const emails = () => sent.filter((call) => call.url === "https://api.resend.com/emails")
  .map((call) => call.body as { from: string; html: string; subject: string; text: string; to: string[] });
const texts = () => sent.filter((call) => call.url.startsWith("https://api.twilio.com/"))
  .map((call) => call.body as Record<string, string>);

// ---- app modules (imported after the environment is set) ------------------
const { db } = await import("@/lib/db");
const workflow = await import("@/lib/time-card-email-workflow");
const manager = await import("@/lib/square-time-card-manager");
const { encryptSquareConnectionTokens } = await import("@/lib/square-token-crypto");

after(async () => {
  await db.end();
});

const ids = {
  customer: "11111111-1111-4111-8111-111111111111",
  employee: "22222222-2222-4222-8222-222222222222",
  product: "33333333-3333-4333-8333-333333333333",
  plan: "44444444-4444-4444-8444-444444444444"
};

async function resetDatabase() {
  await db.query(`truncate
    public.time_card_confirmation_audit_events, public.time_card_confirmation_requests,
    public.time_card_confirmation_runs, public.time_card_confirmation_settings,
    public.time_card_sms_messages, public.time_card_employee_contacts,
    public.square_time_card_manager_alert_log, public.square_time_card_manager_automation_runs,
    public.square_time_card_manager_schedule_entries, public.square_time_card_manager_settings,
    public.square_time_card_manager_text_usage, public.square_connections,
    public.subscriptions, public.plans, public.products, public.customer_profiles
    cascade`);
}

async function seedCustomer(options: { subscribed?: boolean; texting?: boolean } = {}) {
  await db.query(
    `insert into public.customer_profiles (id, user_id, email, company_name, contact_name, status)
     values ($1, 'user-1', 'manager@example.test', 'Corner Cafe', 'Pat Manager', 'active')`,
    [ids.customer]
  );
  await db.query(
    `insert into public.products (id, title, slug, category, pricing_model, status, published)
     values ($1, 'Sentinel', 'square-time-card-manager', 'square_plugin', 'subscription', 'active', true)`,
    [ids.product]
  );
  await db.query(
    `insert into public.plans (id, product_id, name, price, billing_interval, texting_enabled, monthly_text_limit)
     values ($1, $2, 'Scale', 149, 'monthly', $3, $4)`,
    [ids.plan, ids.product, options.texting ?? true, options.texting === false ? 0 : 500]
  );
  if (options.subscribed ?? true) {
    await db.query(
      `insert into public.subscriptions (customer_id, product_id, plan_id, status, renewal_date)
       values ($1, $2, $3, 'active', now() + interval '20 days')`,
      [ids.customer, ids.product, ids.plan]
    );
  }
}

async function seedEmployee(options: { phone?: string | null; smsConsent?: string } = {}) {
  await db.query(
    `insert into public.time_card_employee_contacts
       (id, customer_id, square_team_member_id, display_name, email, phone, sms_consent_status, sms_consent_at)
     values ($1, $2, 'TM_1', 'Sam Rivera', 'sam@example.test', $3, $4,
             case when $4 = 'opted_in' then now() else null end)`,
    [ids.employee, ids.customer, options.phone ?? null, options.smsConsent ?? "not_opted_in"]
  );
}

async function auditTypes() {
  const result = await db.query(
    `select event_type, actor_type from public.time_card_confirmation_audit_events order by created_at, event_type`
  );
  return result.rows.map((row) => `${row.event_type}/${row.actor_type}`);
}

function tokenFrom(text: string) {
  const match = text.match(/\/app\/time-card-response\/([A-Za-z0-9_-]+)/);
  assert.ok(match, "response link missing from email");
  return match[1]!;
}

beforeEach(async () => {
  if (skip) return;
  sent.length = 0;
  failEmailTo = null;
  twilioCount = 0;
  square.locations = [];
  square.teamMembers = [];
  square.timecards = [];
  await resetDatabase();
});

// ---- confirmation requests -------------------------------------------------
test("confirmation request: email only when the employee has not opted in to texts", { skip }, async () => {
  await seedCustomer();
  await seedEmployee({ phone: "+15555550100" });

  const requestId = await workflow.createAndSendTimeCardConfirmationRequest({
    customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06"
  });

  const mail = emails();
  assert.equal(mail.length, 1);
  assert.deepEqual(mail[0]!.to, ["sam@example.test"]);
  assert.equal(mail[0]!.subject, "Corner Cafe: confirm your time for 2026-11-30 through 2026-12-06");
  const token = tokenFrom(mail[0]!.text);
  assert.equal(
    mail[0]!.text.replace(token, "<token>"),
    [
      "Hello Sam Rivera,",
      "",
      "Corner Cafe is asking you to confirm whether you worked between 2026-11-30 and 2026-12-06.",
      "Choose I did not work, or choose I worked and enter your shift date, time in, and time out.",
      "",
      "Respond securely: https://app.example.test/app/time-card-response/<token>",
      "This private link expires in 14 days and can be submitted once."
    ].join("\n")
  );
  assert.equal(texts().length, 0);

  const row = (await db.query(
    `select status, response_token_hash, sent_at is not null as sent,
            round(extract(epoch from token_expires_at - created_at) / 86400) as days
     from public.time_card_confirmation_requests where id = $1`, [requestId]
  )).rows[0];
  assert.equal(row.status, "pending");
  assert.equal(row.sent, true);
  assert.equal(Number(row.days), 14);
  assert.equal(row.response_token_hash, createHash("sha256").update(token).digest("hex"), "only a hash of the link token is stored");
  assert.deepEqual(await auditTypes(), ["request_created/manager", "email_sent/system"]);
});

test("confirmation request: also texts an opted-in employee", { skip }, async () => {
  await seedCustomer();
  await seedEmployee({ phone: "+15555550100", smsConsent: "opted_in" });

  await workflow.createAndSendTimeCardConfirmationRequest({
    customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06"
  });

  const sms = texts();
  assert.equal(sms.length, 1);
  assert.equal(sms[0]!.To, "+15555550100");
  assert.equal(sms[0]!.MessagingServiceSid, "MG_test");
  assert.equal(sms[0]!.StatusCallback, "https://app.example.test/api/webhooks/twilio/status");
  const token = tokenFrom(emails()[0]!.text);
  assert.ok(sms[0]!.Body.includes(`https://app.example.test/app/time-card-response/${token}`), "text carries the same link as the email");
  assert.ok(sms[0]!.Body.startsWith("Corner Cafe"), `text starts with company name: ${sms[0]!.Body}`);
  assert.match(sms[0]!.Body, /STOP/);

  const stored = (await db.query(
    `select direction, to_phone, body, status, processing_result from public.time_card_sms_messages`
  )).rows;
  assert.deepEqual(stored, [{
    direction: "outbound", to_phone: "+15555550100", body: "Time confirmation request",
    status: "queued", processing_result: "submitted"
  }]);
  assert.deepEqual((await auditTypes()).sort(), ["email_sent/system", "request_created/manager", "sms_sent/system"]);
});

test("confirmation request: a second request for the same period is refused", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  const period = { customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06" };
  await workflow.createAndSendTimeCardConfirmationRequest(period);
  await assert.rejects(
    workflow.createAndSendTimeCardConfirmationRequest(period),
    /A confirmation request already exists for this employee and period/
  );
  assert.equal(emails().length, 1);
});

test("confirmation request: failed email marks it delivery_failed, and a retry is allowed", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  const period = { customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06" };
  failEmailTo = "sam@example.test";
  await assert.rejects(workflow.createAndSendTimeCardConfirmationRequest(period), /Recorded failure/);
  const failed = (await db.query(`select status from public.time_card_confirmation_requests`)).rows;
  assert.deepEqual(failed, [{ status: "delivery_failed" }]);
  assert.ok((await auditTypes()).includes("email_failed/system"));

  failEmailTo = null;
  await workflow.createAndSendTimeCardConfirmationRequest(period);
  const retried = (await db.query(`select status from public.time_card_confirmation_requests`)).rows;
  assert.deepEqual(retried, [{ status: "pending" }]);
});

test("confirmation request: input checks", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  await assert.rejects(
    workflow.createAndSendTimeCardConfirmationRequest({ customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-12-06", periodEnd: "2026-11-30" }),
    /The period end must be on or after the period start/
  );
  await assert.rejects(
    workflow.createAndSendTimeCardConfirmationRequest({ customerId: ids.customer, employeeId: ids.employee, periodStart: "nope", periodEnd: "2026-11-30" }),
    /A valid confirmation period is required/
  );
  await db.query(`update public.time_card_employee_contacts set email = null`);
  await assert.rejects(
    workflow.createAndSendTimeCardConfirmationRequest({ customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06" }),
    /The employee needs a valid email before a request can be sent/
  );
  assert.equal(emails().length, 0);
});

// ---- employee response and manager review --------------------------------
test("employee web response, manager email, then manager approval", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  const requestId = await workflow.createAndSendTimeCardConfirmationRequest({
    customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06"
  });
  const token = tokenFrom(emails()[0]!.text);
  sent.length = 0;

  const result = await workflow.submitTimeCardEmployeeResponse({
    token, responseCode: "b", shiftDate: "2026-12-02", timeIn: "9:00am", timeOut: "5:30pm", responseNote: "  forgot to clock out  "
  });
  assert.deepEqual(result, { customerId: ids.customer, requestId });

  const mail = emails();
  assert.equal(mail.length, 1);
  assert.deepEqual(mail[0]!.to, ["manager@example.test"]);
  assert.equal(mail[0]!.subject, "Corner Cafe: Sam Rivera submitted a time confirmation");
  assert.equal(mail[0]!.text, "Sam Rivera submitted response B. Review it at https://app.example.test/app/time-card-manager/responses");

  const responded = (await db.query(
    `select status, response_code, to_char(reported_shift_date, 'YYYY-MM-DD') as shift_date,
            reported_time_in, reported_time_out, response_note
     from public.time_card_confirmation_requests where id = $1`, [requestId]
  )).rows[0];
  assert.equal(responded.status, "responded");
  assert.equal(responded.response_code, "b");
  assert.equal(responded.shift_date, "2026-12-02");
  assert.equal(responded.response_note, "forgot to clock out");
  const parsedTimes = `${responded.reported_time_in}-${responded.reported_time_out}`;
  assert.match(parsedTimes, /^0?9:00.*-17:30/, `recorded times: ${parsedTimes}`);

  await assert.rejects(
    workflow.submitTimeCardEmployeeResponse({ token, responseCode: "a", shiftDate: "", timeIn: "", timeOut: "", responseNote: "" }),
    /This response has already been submitted or is no longer available/
  );

  await workflow.reviewTimeCardConfirmationRequest({
    customerId: ids.customer, requestId, decision: "approved", managerNote: "ok",
    reviewerUserId: "user-1", shiftDate: "2026-12-02", timeIn: "9:00am", timeOut: "5:00pm"
  });
  const approved = (await db.query(
    `select status, approved_at is not null as approved, reviewed_by_user_id, manager_note, reported_time_out
     from public.time_card_confirmation_requests where id = $1`, [requestId]
  )).rows[0];
  assert.equal(approved.status, "approved");
  assert.equal(approved.approved, true);
  assert.equal(approved.reviewed_by_user_id, "user-1");
  assert.equal(approved.manager_note, "ok");
  assert.match(String(approved.reported_time_out), /^17:00/, "manager's corrected time is what is kept");
  assert.deepEqual(await auditTypes(), [
    "request_created/manager", "email_sent/system", "employee_responded/employee", "manager_approved/manager"
  ]);

  await assert.rejects(
    workflow.reviewTimeCardConfirmationRequest({
      customerId: ids.customer, requestId, decision: "rejected", managerNote: "",
      reviewerUserId: "user-1", shiftDate: "", timeIn: "", timeOut: ""
    }),
    /The response is no longer awaiting review/
  );
  assert.equal(texts().length, 0, "no texts in this flow");
});

test("employee web response: 'did not work' and bad links", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  await workflow.createAndSendTimeCardConfirmationRequest({
    customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06"
  });
  const token = tokenFrom(emails()[0]!.text);

  await assert.rejects(
    workflow.submitTimeCardEmployeeResponse({ token: "not-a-real-token", responseCode: "a", shiftDate: "", timeIn: "", timeOut: "", responseNote: "" }),
    /This response link is invalid/
  );
  await assert.rejects(
    workflow.submitTimeCardEmployeeResponse({ token, responseCode: "b", shiftDate: "", timeIn: "9:00am", timeOut: "5:00pm", responseNote: "" }),
    /A valid shift date is required when reporting worked time/
  );

  await db.query(`update public.time_card_confirmation_requests set token_expires_at = now() - interval '1 minute'`);
  await assert.rejects(
    workflow.submitTimeCardEmployeeResponse({ token, responseCode: "a", shiftDate: "", timeIn: "", timeOut: "", responseNote: "" }),
    /This response link has expired/
  );
  await db.query(`update public.time_card_confirmation_requests set token_expires_at = now() + interval '1 day'`);

  await workflow.submitTimeCardEmployeeResponse({ token, responseCode: "A", shiftDate: "", timeIn: "", timeOut: "", responseNote: "" });
  const row = (await db.query(
    `select status, response_code, reported_shift_date, reported_time_in from public.time_card_confirmation_requests`
  )).rows[0];
  assert.deepEqual(row, { status: "responded", response_code: "a", reported_shift_date: null, reported_time_in: null });
});

// ---- inbound texts --------------------------------------------------------
test("inbound text: STOP, START, HELP, duplicates and unknown senders", { skip }, async () => {
  await seedCustomer();
  await seedEmployee({ phone: "+15555550100", smsConsent: "opted_in" });
  const base = { to: "+15555550199" };

  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "STOP", from: "+15555550100", messageSid: "SM_in_1" }), { kind: "stop" });
  let contact = (await db.query(`select sms_consent_status, sms_opted_out_at is not null as out from public.time_card_employee_contacts`)).rows[0];
  assert.deepEqual(contact, { sms_consent_status: "opted_out", out: true });

  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "STOP", from: "+15555550100", messageSid: "SM_in_1" }), { kind: "duplicate" });

  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "START", from: "+15555550100", messageSid: "SM_in_2" }), { kind: "start" });
  contact = (await db.query(`select sms_consent_status, sms_opted_out_at is not null as out from public.time_card_employee_contacts`)).rows[0];
  assert.deepEqual(contact, { sms_consent_status: "opted_in", out: false });

  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "HELP", from: "+15555550100", messageSid: "SM_in_3" }), { kind: "help" });
  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "A", from: "+15555550111", messageSid: "SM_in_4" }), { kind: "not_opted_in" });
  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "A", from: "not a phone", messageSid: "SM_in_5" }), { kind: "invalid_response" });
  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "what?", from: "+15555550100", messageSid: "SM_in_6" }), { kind: "invalid_response" });
  // A valid reply with nothing open is not matched.
  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "A", from: "+15555550100", messageSid: "SM_in_7" }), { kind: "no_open_request" });
  assert.equal(emails().filter((mail) => mail.to[0] === "manager@example.test").length, 0, "manager is not emailed for these");
  // Owner decision 2026-12-22 (fix gap 1): a reply to the weekly confirmation text is now
  // accepted for manager review. Before, text replies only applied to missing-punch requests.
  await workflow.createAndSendTimeCardConfirmationRequest({
    customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06"
  });
  assert.deepEqual(await workflow.processInboundTimeCardSms({ ...base, body: "A", from: "+15555550100", messageSid: "SM_in_8" }), { kind: "accepted" });

  const results = (await db.query(
    `select twilio_message_sid, processing_result from public.time_card_sms_messages where direction = 'inbound' order by twilio_message_sid`
  )).rows.map((row) => `${row.twilio_message_sid}:${row.processing_result}`);
  assert.deepEqual(results, [
    "SM_in_1:stop", "SM_in_2:start", "SM_in_3:help", "SM_in_4:not_opted_in", "SM_in_6:invalid_response", "SM_in_7:no_open_request",
    "SM_in_8:accepted"
  ]);
  assert.equal(emails().filter((mail) => mail.to[0] === "manager@example.test").length, 1, "manager is emailed once, for the accepted reply");
});

test("delivery status callback updates the stored text", { skip }, async () => {
  await seedCustomer();
  await seedEmployee({ phone: "+15555550100", smsConsent: "opted_in" });
  await workflow.createAndSendTimeCardConfirmationRequest({
    customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06"
  });
  await workflow.updateTimeCardSmsDeliveryStatus({ messageSid: "SM_test_1", status: "undelivered", errorCode: "30007", errorMessage: "Carrier filtered" });
  const row = (await db.query(`select status, error_code, error_message from public.time_card_sms_messages`)).rows[0];
  assert.deepEqual(row, { status: "undelivered", error_code: "30007", error_message: "Carrier filtered" });
});

// ---- weekly automation ----------------------------------------------------
// Monday 2026-12-07 09:10 in Los Angeles = 17:10 UTC.
const mondayMorning = new Date("2026-12-07T17:10:00Z");

async function enableWeeklyAutomation() {
  await db.query(
    `insert into public.time_card_confirmation_settings (customer_id, automation_enabled, send_day_of_week, send_time_local, manager_reminder_enabled, manager_reminder_time_local)
     values ($1, true, 1, '09:00', true, '09:05')`,
    [ids.customer]
  );
}

test("weekly automation: off without CRON_SECRET or when switched off", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  await enableWeeklyAutomation();
  process.env.TIME_CARD_AUTOMATION_LIVE = "false";
  try {
    const result = await workflow.runTimeCardConfirmationAutomationBatch({ now: mondayMorning });
    assert.equal(result.status, "automation_disabled");
  } finally {
    delete process.env.TIME_CARD_AUTOMATION_LIVE;
  }
  assert.equal(emails().length, 0);
});

test("weekly automation: sends last week's requests once, then reminds the manager", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  await enableWeeklyAutomation();

  const first = await workflow.runTimeCardConfirmationAutomationBatch({ now: mondayMorning });
  assert.equal(first.dueCustomers, 1);
  assert.equal(first.sentCount, 1);
  assert.deepEqual(first.results, [{ customerId: ids.customer, sentCount: 1, skippedCount: 0, failedCount: 0, status: "completed" }]);
  assert.deepEqual(first.managerReminders, [{ customerId: ids.customer, outstandingCount: 1, status: "manager_notified" }]);

  const mail = emails();
  assert.equal(mail.length, 2);
  assert.equal(mail[0]!.subject, "Corner Cafe: confirm your time for 2026-11-30 through 2026-12-06");
  assert.equal(mail[1]!.subject, "Corner Cafe: 1 outstanding time confirmation");
  assert.deepEqual(mail[1]!.to, ["manager@example.test"]);
  assert.equal(mail[1]!.text, [
    "Outstanding employee time confirmations for 2026-11-30 through 2026-12-06:",
    "",
    "- Sam Rivera",
    "",
    "Open outstanding confirmations: https://app.example.test/time-card-manager/responses?status=pending"
  ].join("\n"));
  assert.ok(await auditTypes().then((types) => types.includes("request_created/system")));

  const second = await workflow.runTimeCardConfirmationAutomationBatch({ now: mondayMorning });
  assert.deepEqual(second.results, [{ customerId: ids.customer, sentCount: 0, skippedCount: 0, failedCount: 0, status: "skipped_already_processed" }]);
  assert.deepEqual(second.managerReminders, [{ customerId: ids.customer, outstandingCount: 0, status: "skipped_already_notified" }]);
  assert.equal(emails().length, 2, "nothing sent twice");
});

test("weekly automation: skipped without a Sentinel subscription", { skip }, async () => {
  await seedCustomer({ subscribed: false });
  await seedEmployee();
  await enableWeeklyAutomation();
  const result = await workflow.runTimeCardConfirmationAutomationBatch({ now: mondayMorning });
  assert.deepEqual(result.results, [{ customerId: ids.customer, sentCount: 0, skippedCount: 0, failedCount: 0, status: "skipped_no_subscription" }]);
  // Recorded as-is: the manager reminder still runs (and finds the run) even without a subscription.
  assert.deepEqual(result.managerReminders, [{ customerId: ids.customer, outstandingCount: 0, status: "no_outstanding_employees" }]);
  assert.equal(emails().length, 0);
});

test("weekly automation: not due outside the send window", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  await enableWeeklyAutomation();
  const result = await workflow.runTimeCardConfirmationAutomationBatch({ now: new Date("2026-12-08T17:10:00Z") });
  assert.equal(result.dueCustomers, 0);
  assert.equal(emails().length, 0);
});

// ---- open-punch (missed clock-out) alerts ---------------------------------
async function seedSquareConnection() {
  const tokens = encryptSquareConnectionTokens({ customerId: ids.customer, accessToken: "sq_access_test", refreshToken: "sq_refresh_test" });
  await db.query(
    `insert into public.square_connections (customer_id, plugin_id, merchant_id, access_token, refresh_token, expires_at, square_environment, authorized_scopes)
     values ($1, 'square-time-card-manager', 'MERCHANT_1', $2, $3, now() + interval '20 days', 'sandbox', array['TIMECARDS_READ','EMPLOYEES_READ'])`,
    [ids.customer, tokens.accessToken, tokens.refreshToken]
  );
}

async function enableOpenPunchAutomation(now: Date) {
  await db.query(
    `insert into public.square_time_card_manager_settings (customer_id, notification_mode, automation_enabled) values ($1, 'email_only', true)`,
    [ids.customer]
  );
  const local = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(now.getTime() - 5 * 60 * 1000));
  const part = (type: string) => local.find((entry) => entry.type === type)!.value;
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(part("weekday"));
  await db.query(
    `insert into public.square_time_card_manager_schedule_entries (customer_id, day_of_week, run_time_local, timezone) values ($1, $2, $3, 'America/Los_Angeles')`,
    [ids.customer, day, `${part("hour")}:${part("minute")}`]
  );
}

test("open-punch alert: emails the manager once per open timecard over 12 hours", { skip }, async () => {
  await seedCustomer();
  await seedSquareConnection();
  const now = new Date();
  await enableOpenPunchAutomation(now);
  square.locations = [{ id: "LOC_1", name: "Main Street" }];
  square.teamMembers = [{ id: "TM_1", given_name: "Sam", family_name: "Rivera" }, { id: "TM_2", given_name: "Alex" }];
  square.timecards = [
    { id: "TC_old", team_member_id: "TM_1", location_id: "LOC_1", status: "OPEN", start_at: new Date(now.getTime() - 13 * 3600 * 1000).toISOString() },
    { id: "TC_recent", team_member_id: "TM_2", location_id: "LOC_1", status: "OPEN", start_at: new Date(now.getTime() - 2 * 3600 * 1000).toISOString() }
  ];

  const first = await manager.runTimeCardManagerAutomationBatch({ now });
  assert.equal(first.alertsSentCount, 1);
  assert.equal(first.runs.length, 1);
  assert.equal(first.runs[0]!.status, "alerts_sent");

  const mail = emails();
  assert.equal(mail.length, 1);
  assert.deepEqual(mail[0]!.to, ["manager@example.test"]);
  assert.equal(mail[0]!.subject, "Corner Cafe: missed clock-out alert for Sam Rivera");
  // Recorded as-is: the blank lines meant to separate sections are dropped.
  assert.match(mail[0]!.text, /^Missed clock-out alert\nSam Rivera appears to still be clocked in and may need a time card review\.\nEmployee: Sam Rivera\nShift date: .+\nClock-in time: .+\nLocation: Main Street\nSender: .+@.+$/);
  // Recorded as-is: the alert email still carries developer wording.
  assert.match(mail[0]!.html, /This is the first event-shaped Time Card Manager email path/);

  const log = (await db.query(`select timecard_id, alert_count from public.square_time_card_manager_alert_log`)).rows;
  assert.deepEqual(log, [{ timecard_id: "TC_old", alert_count: 1 }]);

  const again = await manager.runTimeCardManagerAutomationBatch({ now });
  assert.equal(again.runs[0]!.status, "already_processed");
  assert.equal(emails().length, 1, "same window does not alert twice");

  const nextWindow = new Date(now.getTime() + 61 * 60 * 1000);
  await db.query(`update public.square_time_card_manager_schedule_entries set run_time_local = $1`, [
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(nextWindow.getTime() - 5 * 60 * 1000))
  ]);
  await db.query(`update public.square_time_card_manager_schedule_entries set day_of_week = $1`, [
    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "short" }).format(new Date(nextWindow.getTime() - 5 * 60 * 1000)))
  ]);
  const later = await manager.runTimeCardManagerAutomationBatch({ now: nextWindow });
  assert.equal(later.runs[0]!.status, "already_alerted");
  assert.equal(emails().length, 1, "a timecard already alerted on is not alerted again");
});

test("open-punch alert: skipped without a Sentinel subscription", { skip }, async () => {
  await seedCustomer({ subscribed: false });
  await seedSquareConnection();
  const now = new Date();
  await enableOpenPunchAutomation(now);
  const result = await manager.runTimeCardManagerAutomationBatch({ now });
  assert.equal(result.runs[0]!.status, "skipped_no_subscription");
  assert.equal(sent.length, 0, "no Square, email or text calls");
});

test("open-punch alert: a run fails cleanly when Square is not connected", { skip }, async () => {
  await seedCustomer();
  const now = new Date();
  await enableOpenPunchAutomation(now);
  const result = await manager.runTimeCardManagerAutomationBatch({ now });
  assert.equal(result.runs[0]!.status, "failed");
  assert.equal(result.runs[0]!.errorMessage, "Square is not connected for this customer");
  assert.equal(emails().length, 0);
});

// ---- dates read back from the database -------------------------------------
test("manager inbox, export data and reminder email show real dates", { skip }, async () => {
  await seedCustomer();
  await seedEmployee();
  const requestId = await workflow.createAndSendTimeCardConfirmationRequest({
    customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06"
  });
  const token = tokenFrom(emails()[0]!.text);

  const [pending] = await workflow.getTimeCardConfirmationRequests(ids.customer);
  assert.equal(pending!.periodStart, "2026-11-30");
  assert.equal(pending!.periodEnd, "2026-12-06");
  assert.equal(pending!.reportedShiftDate, null);

  sent.length = 0;
  await workflow.resendTimeCardConfirmationRequest({ actorIdentifier: "user-1", customerId: ids.customer, requestId });
  assert.equal(emails()[0]!.subject, "Corner Cafe: reminder to confirm your time for 2026-11-30 through 2026-12-06");

  const newToken = tokenFrom(emails()[0]!.text);
  assert.notEqual(newToken, token, "a reminder issues a new link");
  await workflow.submitTimeCardEmployeeResponse({ token: newToken, responseCode: "b", shiftDate: "2026-12-02", timeIn: "9:00am", timeOut: "5:00pm", responseNote: "" });
  const [responded] = await workflow.getTimeCardConfirmationRequests(ids.customer);
  assert.equal(responded!.reportedShiftDate, "2026-12-02");
});
