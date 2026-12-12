// PLAN 3.1 (part 2): characterization tests for Sentinel's missing-punch workflow
// (lib/time-card-missing-punch-workflow.ts): same-day detection from the Square
// schedule, the employee email/text, text and web replies, automatic approval,
// writing the corrected time back to Square, the weekly digest and the manager
// summary. Records TODAY's behavior with email, texts and Square faked; see
// part 1 (sentinel-workflow.characterization.integration.mts) for the setup.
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

for (const key of [
  "DATABASE_URL_UNPOOLED", "SLPCC63_PRODUCT_RUNTIME", "SMS_LINK_ORIGIN", "VERCEL_ENV",
  "TCM_QA_HOST", "TCM_QA_APP_ORIGIN", "TCM_QA_DATABASE_URL", "TIME_CARD_AUTOMATION_LIVE",
  "TIME_CARD_AUTOMATION_WINDOW_MINUTES", "TIME_CARD_SQUARE_WRITES_LIVE"
]) {
  delete process.env[key];
}
Object.assign(process.env, {
  DATABASE_URL: databaseUrl ?? "postgres://unused@127.0.0.1:1/unused",
  NEXT_PUBLIC_APP_URL: "https://app.example.test",
  RESEND_API_KEY: "re_test_not_real",
  TWILIO_ACCOUNT_SID: "AC_test",
  TWILIO_AUTH_TOKEN: "twilio_test_not_real",
  TWILIO_MESSAGING_SERVICE_SID: "MG_test",
  TIME_CARD_TEXTING_LIVE: "true",
  TIME_CARD_MISSING_PUNCH_LIVE: "true",
  CRON_SECRET: "cron_test_not_real",
  SQUARE_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  SQUARE_ENVIRONMENT: "sandbox"
});

// ---- fake network ---------------------------------------------------------
type Sent = { body: unknown; method: string; path: string; url: string };
const sent: Sent[] = [];
const square = {
  openTimecard: null as Record<string, unknown> | null,
  scheduledShifts: [] as Array<Record<string, unknown>>,
  timecards: [] as Array<Record<string, unknown>>,
  wages: [] as Array<Record<string, unknown>>
};
let twilioCount = 0;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = (async (resource: string | URL | Request, init?: RequestInit) => {
  const url = String(resource instanceof Request ? resource.url : resource);
  const method = init?.method ?? "GET";
  const raw = typeof init?.body === "string" ? init.body : undefined;
  const body = raw && url.includes("api.twilio.com") ? Object.fromEntries(new URLSearchParams(raw)) : raw ? JSON.parse(raw) : undefined;
  const path = url.replace(/^https:\/\/connect\.squareup(sandbox)?\.com/, "");
  sent.push({ body, method, path, url });

  if (url === "https://api.resend.com/emails") return json(200, { id: `email_${sent.length}` });
  if (url.startsWith("https://api.twilio.com/")) {
    twilioCount += 1;
    return json(201, { sid: `SM_test_${twilioCount}`, status: "queued" });
  }
  if (path === "/v2/labor/scheduled-shifts/search") return json(200, { scheduled_shifts: square.scheduledShifts });
  if (path === "/v2/labor/timecards/search") return json(200, { timecards: square.timecards });
  if (path.startsWith("/v2/labor/team-member-wages")) return json(200, { team_member_wages: square.wages });
  if (path === "/v2/labor/timecards" && method === "POST") return json(200, { timecard: { ...(body as { timecard: object }).timecard, id: "TC_created" } });
  if (path.startsWith("/v2/labor/timecards/") && method === "GET") return json(200, { timecard: square.openTimecard });
  if (path.startsWith("/v2/labor/timecards/") && method === "PUT") return json(200, { timecard: { ...(body as { timecard: object }).timecard, status: "CLOSED" } });
  throw new Error(`Unexpected network call in test: ${method} ${url}`);
}) as typeof fetch;

const emails = () => sent.filter((call) => call.url === "https://api.resend.com/emails")
  .map((call) => call.body as { html: string; subject: string; text: string; to: string[] });
const texts = () => sent.filter((call) => call.url.startsWith("https://api.twilio.com/")).map((call) => call.body as Record<string, string>);
const squareCalls = () => sent.filter((call) => call.path.startsWith("/v2/")).map((call) => `${call.method} ${call.path.split("?")[0]}`);

const { db } = await import("@/lib/db");
const missing = await import("@/lib/time-card-missing-punch-workflow");
const workflow = await import("@/lib/time-card-email-workflow");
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

// Wednesday 2026-12-02, 12:00 in Los Angeles. Shift 08:00-11:00 that morning.
const wednesdayNoon = new Date("2026-12-02T20:00:00Z");
const morningShift = {
  id: "SHIFT_1",
  published_shift_details: {
    team_member_id: "TM_1", location_id: "LOC_1", timezone: "America/Los_Angeles",
    start_at: "2026-12-02T16:00:00Z", end_at: "2026-12-02T19:00:00Z"
  }
};

async function seed(options: { scopes?: string[]; subscribed?: boolean; handling?: string; smsConsent?: string } = {}) {
  await db.query(`truncate
    public.time_card_missing_punch_digest_items, public.time_card_missing_punch_digests, public.time_card_missing_punches,
    public.time_card_confirmation_audit_events, public.time_card_confirmation_requests, public.time_card_confirmation_runs,
    public.time_card_confirmation_settings, public.time_card_sms_messages, public.time_card_employee_contacts,
    public.square_connections, public.subscriptions, public.plans, public.products, public.customer_profiles cascade`);
  await db.query(
    `insert into public.customer_profiles (id, user_id, email, company_name, contact_name, status)
     values ($1, 'user-1', 'manager@example.test', 'Corner Cafe', 'Pat Manager', 'active')`, [ids.customer]);
  await db.query(
    `insert into public.products (id, title, slug, category, pricing_model, status, published)
     values ($1, 'Sentinel', 'square-time-card-manager', 'square_plugin', 'subscription', 'active', true)`, [ids.product]);
  await db.query(
    `insert into public.plans (id, product_id, name, price, billing_interval, texting_enabled, monthly_text_limit)
     values ($1, $2, 'Scale', 149, 'monthly', true, 500)`, [ids.plan, ids.product]);
  if (options.subscribed ?? true) {
    await db.query(`insert into public.subscriptions (customer_id, product_id, plan_id, status) values ($1, $2, $3, 'active')`,
      [ids.customer, ids.product, ids.plan]);
  }
  await db.query(
    `insert into public.time_card_employee_contacts
       (id, customer_id, square_team_member_id, display_name, email, phone, sms_consent_status, sms_consent_at)
     values ($1, $2, 'TM_1', 'Sam Rivera', 'sam@example.test', '+15555550100', $3, now())`,
    [ids.employee, ids.customer, options.smsConsent ?? "opted_in"]);
  await db.query(
    `insert into public.time_card_confirmation_settings
       (customer_id, automation_enabled, send_day_of_week, send_time_local, manager_reminder_enabled,
        manager_reminder_time_local, grace_minutes, worked_response_handling)
     values ($1, true, 1, '09:00', true, '09:05', 30, $2)`, [ids.customer, options.handling ?? "require_approval"]);
  const tokens = encryptSquareConnectionTokens({ customerId: ids.customer, accessToken: "sq_access_test", refreshToken: "sq_refresh_test" });
  await db.query(
    `insert into public.square_connections (customer_id, plugin_id, merchant_id, access_token, refresh_token, expires_at, square_environment, authorized_scopes)
     values ($1, 'square-time-card-manager', 'MERCHANT_1', $2, $3, now() + interval '20 days', 'sandbox', $4)`,
    [ids.customer, tokens.accessToken, tokens.refreshToken, options.scopes ?? ["TIMECARDS_READ", "EMPLOYEES_READ"]]);
}

function linkToken(text: string, kind: "time-card-response" | "time-card-digest") {
  const match = text.match(new RegExp(`/app/${kind}/([A-Za-z0-9_-]+)`));
  assert.ok(match, `${kind} link missing`);
  return match[1]!;
}

beforeEach(() => {
  sent.length = 0;
  twilioCount = 0;
  square.openTimecard = null;
  square.scheduledShifts = [];
  square.timecards = [];
  square.wages = [];
  delete process.env.TIME_CARD_SQUARE_WRITES_LIVE;
});

test("missing-punch automation is off unless TIME_CARD_MISSING_PUNCH_LIVE is true", { skip }, async () => {
  await seed();
  process.env.TIME_CARD_MISSING_PUNCH_LIVE = "false";
  try {
    const result = await missing.runMissingPunchAutomationBatch({ now: wednesdayNoon });
    assert.deepEqual(result, { now: wednesdayNoon.toISOString(), status: "automation_disabled", customers: [] });
  } finally {
    process.env.TIME_CARD_MISSING_PUNCH_LIVE = "true";
  }
  assert.equal(sent.length, 0);
});

test("same-day detection: missing clock-in is emailed and texted to the employee once", { skip }, async () => {
  await seed();
  square.scheduledShifts = [morningShift];

  const first = await missing.runMissingPunchAutomationBatch({ now: wednesdayNoon });
  assert.deepEqual(first.customers, [{
    customerId: ids.customer,
    detection: { detected: 1, sent: 1, status: "completed" },
    weekly: { sent: 0, status: "not_due" },
    manager: { outstanding: 0, status: "not_due" }
  }]);
  assert.deepEqual(squareCalls(), ["POST /v2/labor/scheduled-shifts/search", "POST /v2/labor/timecards/search"]);

  const mail = emails();
  assert.equal(mail.length, 1);
  assert.deepEqual(mail[0]!.to, ["sam@example.test"]);
  assert.equal(mail[0]!.subject, "Corner Cafe: missing clock-in for 2026-12-02");
  const token = linkToken(mail[0]!.text, "time-card-response");
  assert.equal(
    mail[0]!.text.replace(token, "<token>"),
    "We are missing your clock-in for Wednesday, December 2, 2026, 8:00 AM–11:00 AM. Respond securely: https://app.example.test/app/time-card-response/<token>"
  );

  const sms = texts();
  assert.equal(sms.length, 1);
  assert.equal(sms[0]!.To, "+15555550100");
  assert.equal(
    sms[0]!.Body.replace(token, "<token>"),
    "Corner Cafe: We are missing your clock-in for Dec 2, 2026, scheduled 8:00 AM–11:00 AM. Reply A if you did not work, or B + 9am - 5pm with your actual times. Secure form: https://app.example.test/app/time-card-response/<token> Reply STOP to opt out; HELP for help."
  );

  const punch = (await db.query(`select kind, status, notified_at is not null as notified, timecard_id from public.time_card_missing_punches`)).rows;
  assert.deepEqual(punch, [{ kind: "missing_clock_in", status: "open", notified: true, timecard_id: null }]);
  const request = (await db.query(
    `select request_kind, status, to_char(period_start, 'YYYY-MM-DD') as period_start, to_char(reported_shift_date, 'YYYY-MM-DD') as shift_date from public.time_card_confirmation_requests`
  )).rows;
  assert.deepEqual(request, [{ request_kind: "missing_punch", status: "pending", period_start: "2026-12-02", shift_date: "2026-12-02" }]);
  // Recorded as-is: missing-punch texts store the full message body; weekly confirmation texts store a label.
  const stored = (await db.query(`select processing_result, body = $1 as full_body from public.time_card_sms_messages`, [sms[0]!.Body])).rows;
  assert.deepEqual(stored, [{ processing_result: "missing_punch_sent", full_body: true }]);

  sent.length = 0;
  const second = await missing.runMissingPunchAutomationBatch({ now: new Date(wednesdayNoon.getTime() + 15 * 60 * 1000) });
  assert.deepEqual(second.customers[0]!.detection, { detected: 0, sent: 0, status: "completed" });
  assert.equal(emails().length + texts().length, 0, "the same shift is not reported twice");
});

test("same-day detection: missing clock-out when a timecard is still open after the shift", { skip }, async () => {
  await seed({ smsConsent: "not_opted_in" });
  square.scheduledShifts = [morningShift];
  square.timecards = [{ id: "TC_open", team_member_id: "TM_1", location_id: "LOC_1", start_at: "2026-12-02T16:02:00Z", status: "OPEN" }];
  const result = await missing.runMissingPunchAutomationBatch({ now: wednesdayNoon });
  assert.deepEqual(result.customers[0]!.detection, { detected: 1, sent: 1, status: "completed" });
  assert.equal(emails()[0]!.subject, "Corner Cafe: missing clock-out for 2026-12-02");
  assert.equal(texts().length, 0, "not opted in to texts");
  const punch = (await db.query(`select kind, timecard_id from public.time_card_missing_punches`)).rows;
  assert.deepEqual(punch, [{ kind: "missing_clock_out", timecard_id: "TC_open" }]);
});

test("same-day detection: skipped without a subscription or without Square read access", { skip }, async () => {
  await seed({ subscribed: false });
  square.scheduledShifts = [morningShift];
  let result = await missing.runMissingPunchAutomationBatch({ now: wednesdayNoon });
  assert.deepEqual(result.customers[0]!.detection, { detected: 0, sent: 0, status: "no_subscription" });
  assert.equal(sent.length, 0);

  await seed({ scopes: ["EMPLOYEES_READ"] });
  result = await missing.runMissingPunchAutomationBatch({ now: wednesdayNoon });
  assert.deepEqual(result.customers[0]!.detection, { detected: 0, sent: 0, status: "square_read_unavailable" });
  assert.equal(sent.length, 0);
});

async function detectOne() {
  square.scheduledShifts = [morningShift];
  await missing.runMissingPunchAutomationBatch({ now: wednesdayNoon });
  const token = linkToken(emails()[0]!.text, "time-card-response");
  sent.length = 0;
  return token;
}

test("text reply A ('did not work') is approved automatically", { skip }, async () => {
  await seed();
  await detectOne();
  const result = await workflow.processInboundTimeCardSms({ body: "A", from: "+15555550100", messageSid: "SM_in_1", to: "+15555550199" });
  assert.deepEqual(result, { kind: "accepted" });
  const mail = emails();
  assert.equal(mail.length, 1);
  assert.equal(mail[0]!.subject, "Corner Cafe: Sam Rivera submitted a time confirmation by text");
  const request = (await db.query(`select status, response_code, reviewed_by_user_id, response_note from public.time_card_confirmation_requests`)).rows[0];
  assert.deepEqual(request, { status: "approved", response_code: "a", reviewed_by_user_id: "automatic_workflow", response_note: "Submitted by SMS" });
  const punch = (await db.query(`select status, resolved_at is not null as resolved from public.time_card_missing_punches`)).rows[0];
  assert.deepEqual(punch, { status: "approved", resolved: true });
  assert.deepEqual(squareCalls(), [], "nothing is written to Square for 'did not work'");
});

test("text reply B with manager approval required waits for the manager", { skip }, async () => {
  await seed();
  await detectOne();
  assert.deepEqual(
    await workflow.processInboundTimeCardSms({ body: "B + 8:05am - 11:00am", from: "+15555550100", messageSid: "SM_in_1", to: "+15555550199" }),
    { kind: "accepted" }
  );
  const request = (await db.query(`select status, response_code, reported_time_in, reported_time_out from public.time_card_confirmation_requests`)).rows[0];
  assert.equal(request.status, "responded");
  assert.equal(request.response_code, "b");
  assert.match(`${request.reported_time_in}-${request.reported_time_out}`, /^0?8:05.*-11:00/);
  assert.equal((await db.query(`select status from public.time_card_missing_punches`)).rows[0]!.status, "responded");
  assert.deepEqual(squareCalls(), []);
});

test("a web-form reply to a missing-punch request is saved for the scheduled shift date", { skip }, async () => {
  await seed();
  const token = await detectOne();
  await workflow.submitTimeCardEmployeeResponse({ token, responseCode: "a", shiftDate: "", timeIn: "", timeOut: "", responseNote: "" });
  const request = (await db.query(
    `select status, response_code, to_char(reported_shift_date, 'YYYY-MM-DD') as shift_date from public.time_card_confirmation_requests`
  )).rows[0];
  assert.deepEqual(request, { status: "responded", response_code: "a", shift_date: "2026-12-02" });
  assert.equal(emails()[0]!.subject, "Corner Cafe: Sam Rivera submitted a time confirmation");
});

test("automatic handling with Square writes off falls back to manager review", { skip }, async () => {
  await seed({ handling: "automatic" });
  await detectOne();
  assert.deepEqual(
    await workflow.processInboundTimeCardSms({ body: "B + 8:05am - 11:00am", from: "+15555550100", messageSid: "SM_in_1", to: "+15555550199" }),
    { kind: "accepted" }
  );
  const request = (await db.query(`select status, approved_at, reviewed_by_user_id from public.time_card_confirmation_requests`)).rows[0];
  assert.deepEqual(request, { status: "responded", approved_at: null, reviewed_by_user_id: null });
  assert.deepEqual(squareCalls(), []);
});

test("automatic handling with Square writes on closes the open timecard in Square", { skip }, async () => {
  await seed({ handling: "automatic", scopes: ["TIMECARDS_READ", "TIMECARDS_WRITE", "EMPLOYEES_READ"] });
  square.timecards = [{ id: "TC_open", team_member_id: "TM_1", location_id: "LOC_1", start_at: "2026-12-02T16:02:00Z", status: "OPEN" }];
  await detectOne();
  process.env.TIME_CARD_SQUARE_WRITES_LIVE = "true";
  square.openTimecard = { id: "TC_open", status: "OPEN", version: 3, start_at: "2026-12-02T16:02:00Z" };

  assert.deepEqual(
    await workflow.processInboundTimeCardSms({ body: "B + 8:02am - 11:10am", from: "+15555550100", messageSid: "SM_in_1", to: "+15555550199" }),
    { kind: "accepted" }
  );
  assert.deepEqual(squareCalls(), ["GET /v2/labor/timecards/TC_open", "PUT /v2/labor/timecards/TC_open"]);
  const put = sent.find((call) => call.method === "PUT")!.body as { timecard: Record<string, unknown> };
  assert.deepEqual(put.timecard, { id: "TC_open", version: 3, end_at: "2026-12-02T19:10:00.000Z" });
  const state = (await db.query(
    `select requests.status, requests.reviewed_by_user_id, punches.status as punch, punches.square_result_timecard_id
     from public.time_card_confirmation_requests requests
     inner join public.time_card_missing_punches punches on punches.id = requests.missing_punch_id`
  )).rows;
  assert.deepEqual(state, [{ status: "approved", reviewed_by_user_id: "automatic_workflow", punch: "applied", square_result_timecard_id: "TC_open" }]);
});

test("automatic handling with Square writes on creates the missing timecard in Square", { skip }, async () => {
  await seed({ handling: "automatic", smsConsent: "not_opted_in", scopes: ["TIMECARDS_READ", "TIMECARDS_WRITE", "EMPLOYEES_READ"] });
  const token = await detectOne();
  process.env.TIME_CARD_SQUARE_WRITES_LIVE = "true";
  square.wages = [{ job_id: "JOB_1", title: "Barista", hourly_rate: { amount: 2000, currency: "USD" }, tip_eligible: true }];

  const submitted = await workflow.submitTimeCardEmployeeResponse({ token, responseCode: "b", shiftDate: "2026-12-02", timeIn: "8:00am", timeOut: "11:00am", responseNote: "" });
  const outcome = await missing.processMissingPunchResponse(submitted);
  assert.deepEqual(outcome, { status: "applied", timecardId: "TC_created" });
  assert.deepEqual(squareCalls(), ["GET /v2/labor/team-member-wages", "POST /v2/labor/timecards"]);
  const created = sent.find((call) => call.path === "/v2/labor/timecards")!.body as { timecard: Record<string, unknown> };
  assert.deepEqual(created.timecard, {
    location_id: "LOC_1", team_member_id: "TM_1",
    start_at: "2026-12-02T16:00:00.000Z", end_at: "2026-12-02T19:00:00.000Z",
    wage: { job_id: "JOB_1", title: "Barista", hourly_rate: { amount: 2000, currency: "USD" }, tip_eligible: true }
  });
});

test("weekly digest: unresolved punches go to the employee, the manager gets a summary, the form submits once", { skip }, async () => {
  await seed();
  await detectOne();
  // Monday 2026-12-07 09:10 Los Angeles: digest due (09:00), manager summary due (09:05).
  const mondayMorning = new Date("2026-12-07T17:10:00Z");
  const result = await missing.runMissingPunchAutomationBatch({ now: mondayMorning });
  assert.deepEqual(result.customers[0]!.weekly, { sent: 1, status: "completed" });
  assert.deepEqual(result.customers[0]!.manager, { outstanding: 1, status: "sent" });

  const mail = emails();
  assert.equal(mail.length, 2);
  assert.equal(mail[0]!.subject, "Corner Cafe: review 1 unresolved time punch");
  const token = linkToken(mail[0]!.text, "time-card-digest");
  // Recorded as-is: the plain-text digest always says "punches", even for one.
  assert.equal(mail[0]!.text.replace(token, "<token>"), "You have 1 unresolved time punches. Review them securely: https://app.example.test/app/time-card-digest/<token>");
  assert.equal(mail[1]!.subject, "Corner Cafe: 1 employee still have missing punches");
  assert.deepEqual(mail[1]!.to, ["manager@example.test"]);
  assert.equal(mail[1]!.text, "Sam Rivera: 1 unresolved");
  assert.equal(
    texts()[0]!.Body.replace(token, "<token>"),
    "Corner Cafe: You have 1 unresolved time punch from this week. Review and correct it securely: https://app.example.test/app/time-card-digest/<token> Weekly digest responses must use the secure form. Reply STOP to opt out; HELP for help."
  );

  const digest = await missing.getPublicMissingPunchDigest(token);
  assert.ok(digest);
  assert.equal(digest.employeeName, "Sam Rivera");
  assert.equal(digest.periodStart, "2026-11-30");
  assert.equal(digest.periodEnd, "2026-12-06");
  assert.equal(digest.items.length, 1);
  assert.equal(await missing.getPublicMissingPunchDigest("not-a-token"), null);

  await assert.rejects(missing.submitMissingPunchDigest({ token, responses: [] }), /Please answer every missing punch/);
  await assert.rejects(
    missing.submitMissingPunchDigest({ token, responses: [{ code: "b", missingPunchId: digest.items[0]!.id, timeIn: "01:00", timeOut: "23:00" }] }),
    /One of the reported shifts is outside the allowed range/
  );
  const requestIds = await missing.submitMissingPunchDigest({ token, responses: [{ code: "a", missingPunchId: digest.items[0]!.id }] });
  assert.equal(requestIds.length, 1);
  const request = (await db.query(`select status, response_code, response_note from public.time_card_confirmation_requests`)).rows[0];
  assert.deepEqual(request, { status: "responded", response_code: "a", response_note: "Submitted in weekly secure digest" });
  await assert.rejects(missing.submitMissingPunchDigest({ token, responses: [{ code: "a", missingPunchId: digest.items[0]!.id }] }), /already submitted/);

  sent.length = 0;
  const again = await missing.runMissingPunchAutomationBatch({ now: mondayMorning });
  assert.deepEqual(again.customers[0]!.weekly, { sent: 0, status: "already_processed" });
  assert.deepEqual(again.customers[0]!.manager, { outstanding: 0, status: "already_processed_or_no_run" });
  assert.equal(emails().length, 0);
});
