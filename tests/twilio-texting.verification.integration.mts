// Twilio texting: end-to-end verification without sending a real text.
//
// Covers every path in the app that sends or receives a text:
//   - outbound texts (weekly confirmation, missing-punch alert, weekly digest)
//     and the exact request the app sends to Twilio's Messages API
//   - Twilio's documented error answers (the "magic number" errors such as
//     21610 unsubscribed, 21211 invalid number, 21614 not a mobile)
//   - the real incoming-text route (/api/webhooks/twilio/sms) and delivery
//     status route (/api/webhooks/twilio/status), called the way Twilio calls
//     them, with X-Twilio-Signature checked against Twilio's own algorithm
//   - STOP / START / HELP, consent, duplicates (Twilio retries)
//   - link addresses in texts (SMS_LINK_ORIGIN) and the frozen campaign pages
//
// Twilio's network is replaced by a fake that answers the way Twilio's docs
// say the real API answers. Nothing leaves this machine.
//
// Like the other Sentinel characterization tests, this records what the code
// does TODAY. Lines marked "GAP" record behavior that is probably not what we
// want; they are reported in the PR, not fixed here.
//
// Needs a throwaway local PostgreSQL database with db/migrations applied:
//   SENTINEL_CHAR_DATABASE_URL=postgres://postgres@127.0.0.1:5432/sentinel_char
//   SENTINEL_CHAR_CONFIRM_DATABASE=sentinel_char
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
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

const AUTH_TOKEN = "twilio_test_not_real";

for (const key of [
  "DATABASE_URL_UNPOOLED", "SLPCC63_PRODUCT_RUNTIME", "SMS_LINK_ORIGIN", "VERCEL_ENV",
  "TCM_QA_HOST", "TCM_QA_APP_ORIGIN", "TCM_QA_DATABASE_URL", "TIME_CARD_AUTOMATION_LIVE",
  "TIME_CARD_AUTOMATION_WINDOW_MINUTES", "TIME_CARD_SQUARE_WRITES_LIVE", "APP_SUBDOMAIN",
  "NEXT_PUBLIC_ROOT_DOMAIN"
]) {
  delete process.env[key];
}
Object.assign(process.env, {
  DATABASE_URL: databaseUrl ?? "postgres://unused@127.0.0.1:1/unused",
  NEXT_PUBLIC_APP_URL: "https://app.example.test",
  RESEND_API_KEY: "re_test_not_real",
  TWILIO_ACCOUNT_SID: "AC_test",
  TWILIO_AUTH_TOKEN: AUTH_TOKEN,
  TWILIO_MESSAGING_SERVICE_SID: "MG_test",
  TIME_CARD_TEXTING_LIVE: "true",
  TIME_CARD_MISSING_PUNCH_LIVE: "true",
  CRON_SECRET: "cron_test_not_real",
  SQUARE_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  SQUARE_ENVIRONMENT: "sandbox"
});

// ---- fake network ---------------------------------------------------------
// Twilio answers below follow https://www.twilio.com/docs/iam/test-credentials
// (magic "To" numbers) and the Messages API error format {code, message, status}.
const twilioErrors: Record<string, { code: number; message: string }> = {
  "+15005550001": { code: 21211, message: "The 'To' number +15005550001 is not a valid phone number." },
  "+15005550002": { code: 21612, message: "The 'To' phone number: +15005550002, is not currently reachable using the 'From' phone number: +15005550006 via SMS." },
  "+15005550004": { code: 21610, message: "Attempt to send to unsubscribed recipient" },
  "+15005550009": { code: 21614, message: "'To' number is not a valid mobile number" }
};
let twilioOutage = false;

type Sent = { body: unknown; method: string; path: string; url: string; headers: Record<string, string> };
const sent: Sent[] = [];
const square = { scheduledShifts: [] as Array<Record<string, unknown>> };
let twilioCount = 0;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = (async (resource: string | URL | Request, init?: RequestInit) => {
  const url = String(resource instanceof Request ? resource.url : resource);
  const method = init?.method ?? "GET";
  const raw = typeof init?.body === "string" ? init.body : undefined;
  const body = raw && url.includes("api.twilio.com") ? Object.fromEntries(new URLSearchParams(raw)) : raw ? JSON.parse(raw) : undefined;
  const path = url.replace(/^https:\/\/connect\.squareup(sandbox)?\.com/, "");
  sent.push({ body, method, path, url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });

  if (url === "https://api.resend.com/emails") return json(200, { id: `email_${sent.length}` });
  if (url.startsWith("https://api.twilio.com/")) {
    if (twilioOutage) {
      return new Response("<html>502 Bad Gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } });
    }
    const to = (body as Record<string, string>).To;
    const failure = twilioErrors[to];
    if (failure) {
      return json(400, { ...failure, more_info: `https://www.twilio.com/docs/errors/${failure.code}`, status: 400 });
    }
    twilioCount += 1;
    return json(201, { sid: `SM_test_${twilioCount}`, status: "queued", error_code: null, error_message: null });
  }
  if (path === "/v2/labor/scheduled-shifts/search") return json(200, { scheduled_shifts: square.scheduledShifts });
  if (path === "/v2/labor/timecards/search") return json(200, { timecards: [] });
  if (path.startsWith("/v2/labor/team-member-wages")) return json(200, { team_member_wages: [] });
  throw new Error(`Unexpected network call in test: ${method} ${url}`);
}) as typeof fetch;

const emails = () => sent.filter((call) => call.url === "https://api.resend.com/emails")
  .map((call) => call.body as { html: string; subject: string; text: string; to: string[] });
const twilioCalls = () => sent.filter((call) => call.url.startsWith("https://api.twilio.com/"));
const texts = () => twilioCalls().map((call) => call.body as Record<string, string>);

const { db } = await import("@/lib/db");
const missing = await import("@/lib/time-card-missing-punch-workflow");
const workflow = await import("@/lib/time-card-email-workflow");
const webhook = await import("@/lib/twilio-webhook");
const { encryptSquareConnectionTokens } = await import("@/lib/square-token-crypto");
const smsRoute = await import("@/app/api/webhooks/twilio/sms/route");
const statusRoute = await import("@/app/api/webhooks/twilio/status/route");
const productSmsRoute = await import("@/products/time-card-manager/app/api/webhooks/twilio/sms/route");
const productStatusRoute = await import("@/products/time-card-manager/app/api/webhooks/twilio/status/route");

after(async () => {
  await db.end();
});

const ids = {
  customer: "11111111-1111-4111-8111-111111111111",
  employee: "22222222-2222-4222-8222-222222222222",
  product: "33333333-3333-4333-8333-333333333333",
  plan: "44444444-4444-4444-8444-444444444444"
};
const PHONE = "+15555550100";
const TWILIO_NUMBER = "+15005550006";

// Wednesday 2026-12-02, 12:00 in Los Angeles. Shift 08:00-11:00 that morning.
const wednesdayNoon = new Date("2026-12-02T20:00:00Z");
const morningShift = {
  id: "SHIFT_1",
  published_shift_details: {
    team_member_id: "TM_1", location_id: "LOC_1", timezone: "America/Los_Angeles",
    start_at: "2026-12-02T16:00:00Z", end_at: "2026-12-02T19:00:00Z"
  }
};

async function seed(options: { phone?: string; smsConsent?: string } = {}) {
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
  await db.query(`insert into public.subscriptions (customer_id, product_id, plan_id, status) values ($1, $2, $3, 'active')`,
    [ids.customer, ids.product, ids.plan]);
  await db.query(
    `insert into public.time_card_employee_contacts
       (id, customer_id, square_team_member_id, display_name, email, phone, sms_consent_status, sms_consent_at)
     values ($1, $2, 'TM_1', 'Sam Rivera', 'sam@example.test', $3, $4, now())`,
    [ids.employee, ids.customer, options.phone ?? PHONE, options.smsConsent ?? "opted_in"]);
  await db.query(
    `insert into public.time_card_confirmation_settings
       (customer_id, automation_enabled, send_day_of_week, send_time_local, manager_reminder_enabled,
        manager_reminder_time_local, grace_minutes, worked_response_handling)
     values ($1, true, 1, '09:00', true, '09:05', 30, 'require_approval')`, [ids.customer]);
  const tokens = encryptSquareConnectionTokens({ customerId: ids.customer, accessToken: "sq_access_test", refreshToken: "sq_refresh_test" });
  await db.query(
    `insert into public.square_connections (customer_id, plugin_id, merchant_id, access_token, refresh_token, expires_at, square_environment, authorized_scopes)
     values ($1, 'square-time-card-manager', 'MERCHANT_1', $2, $3, now() + interval '20 days', 'sandbox', $4)`,
    [ids.customer, tokens.accessToken, tokens.refreshToken, ["TIMECARDS_READ", "EMPLOYEES_READ"]]);
}

const weekly = { customerId: ids.customer, employeeId: ids.employee, periodStart: "2026-11-30", periodEnd: "2026-12-06" };

async function detectMissingPunch() {
  square.scheduledShifts = [morningShift];
  await missing.runMissingPunchAutomationBatch({ now: wednesdayNoon });
}

const contactConsent = async () =>
  (await db.query(`select sms_consent_status from public.time_card_employee_contacts`)).rows[0]!.sms_consent_status as string;
const auditTypes = async () =>
  (await db.query(`select event_type, details from public.time_card_confirmation_audit_events order by created_at, event_type`)).rows;

// Twilio's signing algorithm, written out here independently of the app's code:
// HMAC-SHA1(auth token, full URL + each POST parameter name+value sorted by name), base64.
// https://www.twilio.com/docs/usage/webhooks/webhooks-security
function twilioSign(url: string, params: Record<string, string>, token = AUTH_TOKEN) {
  const data = Object.keys(params).sort().reduce((acc, key) => acc + key + params[key], url);
  return createHmac("sha1", token).update(Buffer.from(data, "utf-8")).digest("base64");
}

type Post = (request: Request) => Promise<Response>;
function twilioPost(url: string, params: Record<string, string>, options: { signature?: string | null; signedUrl?: string; token?: string } = {}) {
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "TwilioProxy/1.1"
  };
  const signature = options.signature === undefined
    ? twilioSign(options.signedUrl ?? url, params, options.token)
    : options.signature;
  if (signature !== null) headers["X-Twilio-Signature"] = signature;
  return new Request(url, { method: "POST", headers, body: new URLSearchParams(params).toString() });
}

let inboundCount = 0;
function inbound(body: string, extra: Record<string, string> = {}) {
  inboundCount += 1;
  return {
    ToCountry: "US", SmsMessageSid: `SM_in_${inboundCount}`, NumMedia: "0", SmsSid: `SM_in_${inboundCount}`,
    SmsStatus: "received", Body: body, To: TWILIO_NUMBER, NumSegments: "1", MessageSid: `SM_in_${inboundCount}`,
    AccountSid: "AC_test", From: PHONE, ApiVersion: "2010-04-01", MessagingServiceSid: "MG_test", ...extra
  };
}

const SMS_URL = "https://app.slpcc63.com/api/webhooks/twilio/sms";
const STATUS_URL = "https://app.slpcc63.com/api/webhooks/twilio/status";
const twimlMessage = async (response: Response) => {
  const text = await response.text();
  const match = text.match(/<Message>([\s\S]*)<\/Message>/);
  return match ? match[1] : null;
};

beforeEach(() => {
  sent.length = 0;
  twilioCount = 0;
  twilioOutage = false;
  square.scheduledShifts = [];
  process.env.NEXT_PUBLIC_APP_URL = "https://app.example.test";
  delete process.env.SMS_LINK_ORIGIN;
  process.env.TIME_CARD_TEXTING_LIVE = "true";
});

// ---- 1. signature algorithm --------------------------------------------------

test("signature: matches Twilio's published example and the official twilio library", () => {
  // Example from Twilio's webhook-security docs / twilio-node test suite.
  assert.equal(
    webhook.computeTwilioSignature({
      authToken: "12345",
      url: "https://mycompany.com/myapp.php?foo=1&bar=2",
      parameters: { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" }
    }),
    "0/KCTR6DLpKmkAf8muzZqo1nDgQ="
  );
  // Value produced by twilio-node 5.13.1 getExpectedTwilioSignature for an SMS with
  // symbols and an accented letter in the body.
  const params = { MessageSid: "SM_in_1", From: PHONE, To: TWILIO_NUMBER, Body: "B + 9am - 5pm & <ok> é", AccountSid: "AC_test" };
  assert.equal(webhook.computeTwilioSignature({ authToken: AUTH_TOKEN, url: SMS_URL, parameters: params }), "LrziFOumI/IYik9xzHIVTqTadhk=");
  assert.equal(twilioSign(SMS_URL, params), "LrziFOumI/IYik9xzHIVTqTadhk=");
});

// ---- 2. outbound texts ---------------------------------------------------------

test("outbound: weekly confirmation text is sent through the Messaging Service with the right request", { skip }, async () => {
  await seed();
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  const calls = twilioCalls();
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.method, "POST");
  assert.equal(calls[0]!.url, "https://api.twilio.com/2010-04-01/Accounts/AC_test/Messages.json");
  assert.equal(calls[0]!.headers.authorization, `Basic ${Buffer.from(`AC_test:${AUTH_TOKEN}`).toString("base64")}`);
  assert.equal(calls[0]!.headers["content-type"], "application/x-www-form-urlencoded");
  const body = texts()[0]!;
  assert.deepEqual(Object.keys(body).sort(), ["Body", "MessagingServiceSid", "StatusCallback", "To"]);
  assert.equal(body.MessagingServiceSid, "MG_test");
  assert.equal(body.To, PHONE);
  assert.equal(body.StatusCallback, "https://app.example.test/api/webhooks/twilio/status");
  const token = body.Body.match(/time-card-response\/([A-Za-z0-9_-]+)/)![1]!;
  assert.equal(
    body.Body.replace(token, "<token>"),
    "Corner Cafe Time Card Manager: Please confirm your time. Reply A if you did not work, or B + 9am - 5pm if you worked. Secure form: https://app.example.test/app/time-card-response/<token> Reply STOP to opt out; HELP for help."
  );
  // Recorded for cost: about 250 plain characters, i.e. 2 billed SMS segments per text.
  // (The reminder's em dash and the missing-punch alert's en dash switch those texts to
  // UCS-2 encoding: 4 and 5 segments, unless Twilio Smart Encoding is on.)
  assert.ok(body.Body.length > 160 && body.Body.length < 306, `body is ${body.Body.length} characters`);
  const stored = (await db.query(`select direction, twilio_message_sid, status, processing_result from public.time_card_sms_messages`)).rows;
  assert.deepEqual(stored, [{ direction: "outbound", twilio_message_sid: "SM_test_1", status: "queued", processing_result: "submitted" }]);
});

test("outbound: nothing is texted when texting is switched off, not opted in, or opted out", { skip }, async () => {
  await seed();
  process.env.TIME_CARD_TEXTING_LIVE = "false";
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  assert.equal(texts().length, 0);
  assert.equal(emails().length, 1, "email still goes out");

  for (const consent of ["not_opted_in", "opted_out"]) {
    process.env.TIME_CARD_TEXTING_LIVE = "true";
    await seed({ smsConsent: consent });
    sent.length = 0;
    await workflow.createAndSendTimeCardConfirmationRequest(weekly);
    assert.equal(texts().length, 0, consent);
    await detectMissingPunch();
    assert.equal(texts().length, 0, `${consent} (missing punch)`);
  }
});

test("outbound: Twilio refusals (unsubscribed, invalid, unreachable, landline, outage) never block the email", { skip }, async () => {
  for (const phone of [...Object.keys(twilioErrors), "outage"]) {
    await seed({ phone: phone === "outage" ? PHONE : phone });
    twilioOutage = phone === "outage";
    sent.length = 0;
    await workflow.createAndSendTimeCardConfirmationRequest(weekly);
    assert.equal(emails().length, 1, `${phone}: email sent`);
    const audits = await auditTypes();
    const failed = audits.find((row) => row.event_type === "sms_failed");
    assert.ok(failed, `${phone}: sms_failed recorded`);
    if (phone !== "outage") {
      assert.equal(failed.details.message, twilioErrors[phone]!.message, `${phone}: Twilio's message kept`);
    }
    const request = (await db.query(`select status from public.time_card_confirmation_requests`)).rows[0];
    assert.equal(request.status, "pending", `${phone}: request still open (email went out)`);
    assert.equal((await db.query(`select count(*)::int as n from public.time_card_sms_messages`)).rows[0].n, 0);
  }
  // GAP: Twilio's error code (e.g. 21610 = the person texted STOP) is not stored, only the
  // message text, and the contact stays "opted_in" after a 21610 refusal.
  assert.equal(await contactConsent(), "opted_in");
});

test("outbound: missing-punch alert text, and Twilio refusing it does not stop the email", { skip }, async () => {
  await seed();
  await detectMissingPunch();
  const body = texts()[0]!;
  assert.equal(body.MessagingServiceSid, "MG_test");
  assert.equal(body.StatusCallback, "https://app.example.test/api/webhooks/twilio/status");
  assert.match(body.Body, /^Corner Cafe: We are missing your clock-in for .*Reply STOP to opt out; HELP for help\.$/);
  assert.deepEqual(
    (await db.query(`select processing_result from public.time_card_sms_messages`)).rows,
    [{ processing_result: "missing_punch_sent" }]
  );

  await seed({ phone: "+15005550004" });
  sent.length = 0;
  await detectMissingPunch();
  assert.equal(emails().length, 1);
  assert.equal(texts().length, 1);
  assert.equal((await db.query(`select notified_at is not null as notified from public.time_card_missing_punches`)).rows[0].notified, true);
});

test("outbound: weekly digest text; GAP: a Twilio refusal aborts the digest run", { skip }, async () => {
  await seed();
  await detectMissingPunch();
  sent.length = 0;
  const mondayMorning = new Date("2026-12-07T17:10:00Z");
  const ok = await missing.runMissingPunchAutomationBatch({ now: mondayMorning });
  assert.deepEqual(ok.customers[0]!.weekly, { sent: 1, status: "completed" });
  assert.match(texts()[0]!.Body, /^Corner Cafe: You have 1 unresolved time punch from this week\./);
  assert.equal(texts()[0]!.StatusCallback, "https://app.example.test/api/webhooks/twilio/status");
  // GAP: digest texts are not saved in time_card_sms_messages, so their delivery status
  // callbacks match no row and are lost.
  assert.deepEqual(
    (await db.query(`select processing_result from public.time_card_sms_messages order by created_at`)).rows.map((row) => row.processing_result),
    ["missing_punch_sent"]
  );

  await seed({ phone: "+15005550004" });
  await detectMissingPunch();
  sent.length = 0;
  const refused = await missing.runMissingPunchAutomationBatch({ now: mondayMorning });
  const digest = (await db.query(`select sent_at is not null as sent from public.time_card_missing_punch_digests`)).rows[0];
  // Recorded as-is: the digest email went out, Twilio refused the text, and the error
  // escapes the digest step. The whole customer run stops there: the manager summary is
  // skipped and the digest is left marked unsent.
  assert.deepEqual(refused.customers[0], { customerId: ids.customer, error: "Attempt to send to unsubscribed recipient" });
  assert.equal(emails().length, 1, "only the employee digest email; no manager summary");
  assert.deepEqual(digest, { sent: false });

  // The next run does not retry the digest (it already exists) and only then sends the
  // manager summary.
  sent.length = 0;
  const next = await missing.runMissingPunchAutomationBatch({ now: mondayMorning });
  assert.deepEqual(next.customers[0]!.weekly, { sent: 0, status: "already_processed" });
  assert.deepEqual(next.customers[0]!.manager, { outstanding: 1, status: "sent" });
  assert.deepEqual(emails().map((mail) => mail.subject), ["Corner Cafe: 1 employee still have missing punches"]);
  assert.equal(texts().length, 0, "the refused digest text is not retried");
});

test("outbound: after the domain move, text links stay on the campaign address", { skip }, async () => {
  await seed();
  process.env.NEXT_PUBLIC_APP_URL = "https://app.doxleapps.com";
  process.env.SMS_LINK_ORIGIN = "https://app.slpcc63.com";
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  const body = texts()[0]!;
  assert.match(body.Body, /Secure form: https:\/\/app\.slpcc63\.com\/app\/time-card-response\/[A-Za-z0-9_-]+ /);
  // The status callback follows the app's own address; Twilio calls whatever URL is sent with
  // each message, so this needs no console change.
  assert.equal(body.StatusCallback, "https://app.doxleapps.com/api/webhooks/twilio/status");

  sent.length = 0;
  await detectMissingPunch();
  assert.match(texts()[0]!.Body, /https:\/\/app\.slpcc63\.com\/app\/time-card-response\//);
});

// ---- 3. incoming-text route -------------------------------------------------------

test("incoming route: refuses unsigned, wrongly signed and tampered requests, and stores nothing", { skip }, async () => {
  await seed();
  for (const post of [smsRoute.POST, productSmsRoute.POST] as Post[]) {
    const params = inbound("STOP");
    const cases = [
      twilioPost(SMS_URL, params, { signature: null }),
      twilioPost(SMS_URL, params, { token: "some_other_token" }),
      twilioPost(SMS_URL, params, { signedUrl: "https://app.doxleapps.com/api/webhooks/twilio/sms" }),
      twilioPost(SMS_URL, { ...params, Body: "START" }, { signature: twilioSign(SMS_URL, params) })
    ];
    for (const request of cases) {
      const response = await post(request);
      assert.equal(response.status, 403);
      assert.equal(await response.text(), "Invalid Twilio signature");
    }
  }
  assert.equal((await db.query(`select count(*)::int as n from public.time_card_sms_messages`)).rows[0].n, 0);
  assert.equal(await contactConsent(), "opted_in");
});

test("incoming route: refuses everything when the auth token is not set", { skip }, async () => {
  await seed();
  delete process.env.TWILIO_AUTH_TOKEN;
  try {
    const response = await smsRoute.POST(twilioPost(SMS_URL, inbound("STOP"), { token: "" }) as never);
    assert.equal(response.status, 403);
  } finally {
    process.env.TWILIO_AUTH_TOKEN = AUTH_TOKEN;
  }
});

test("incoming route: works on either host, as long as the signed URL is the one called", { skip }, async () => {
  await seed();
  for (const host of ["https://app.slpcc63.com", "https://app.doxleapps.com", "https://qa.doxleapps.com"]) {
    const response = await smsRoute.POST(twilioPost(`${host}/api/webhooks/twilio/sms`, inbound("HELP")) as never);
    assert.equal(response.status, 200, host);
  }
});

test("incoming route: STOP, START and HELP answer with empty TwiML so Twilio's own replies are used", { skip }, async () => {
  await seed();
  const send = (body: string, extra?: Record<string, string>) => smsRoute.POST(twilioPost(SMS_URL, inbound(body, extra)) as never);

  let response = await send("stop");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/xml; charset=utf-8");
  assert.equal(await response.text(), `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`);
  assert.equal(await contactConsent(), "opted_out");

  response = await send("START");
  assert.equal(await twimlMessage(response), null);
  assert.equal(await contactConsent(), "opted_in");

  for (const word of ["STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT", " Stop "]) {
    await send(word);
    assert.equal(await contactConsent(), "opted_out", word);
    await send("UNSTOP");
    assert.equal(await contactConsent(), "opted_in", `UNSTOP after ${word}`);
  }

  for (const word of ["HELP", "info"]) {
    response = await send(word);
    assert.equal(await twimlMessage(response), null, word);
    assert.equal(await contactConsent(), "opted_in");
  }

  // With Advanced Opt-Out, Twilio adds OptOutType; the app trusts it whatever the words were.
  await send("please stop texting me", { OptOutType: "STOP" });
  assert.equal(await contactConsent(), "opted_out");
  await send("yes", { OptOutType: "START" });
  assert.equal(await contactConsent(), "opted_in");
});

test("incoming route: OPTOUT and REVOKE opt out, like Twilio does", { skip }, async () => {
  // Twilio has treated OPTOUT and REVOKE as opt-out words since May 13, 2025, and our
  // campaign lists them. OptOutType is only sent with Advanced Opt-Out (our campaign uses
  // Twilio's defaults), so the app must recognize the words itself. Fixed Dec 2026.
  await seed();
  for (const word of ["OPTOUT", "REVOKE", "optout", " Revoke "]) {
    const response = await smsRoute.POST(twilioPost(SMS_URL, inbound(word)) as never);
    assert.equal(await contactConsent(), "opted_out", word);
    assert.equal(await twimlMessage(response), null, `${word}: Twilio's own opt-out reply is the only answer`);
    await smsRoute.POST(twilioPost(SMS_URL, inbound("START")) as never);
    assert.equal(await contactConsent(), "opted_in", `START after ${word}`);
  }
});

test("incoming route: START from a number that never opted in on the web does not opt it in", { skip }, async () => {
  await seed({ smsConsent: "not_opted_in" });
  await db.query(`update public.time_card_employee_contacts set sms_consent_at = null`);
  await smsRoute.POST(twilioPost(SMS_URL, inbound("START")) as never);
  assert.equal(await contactConsent(), "not_opted_in");
  const response = await smsRoute.POST(twilioPost(SMS_URL, inbound("A")) as never);
  assert.equal(
    await twimlMessage(response),
    "SLPCC63 Time Card Manager: This number is not opted in. Use your secure email link to enroll."
  );
});

test("incoming route: reply B to a missing-punch text is accepted once, even if Twilio retries", { skip }, async () => {
  await seed();
  await detectMissingPunch();
  sent.length = 0;
  const params = inbound("B + 8:05am - 11:00am");
  const first = await smsRoute.POST(twilioPost(SMS_URL, params) as never);
  assert.equal(await twimlMessage(first), "SLPCC63 Time Card Manager: Response received. Your manager will review it.");
  assert.equal(emails().length, 1, "manager emailed");
  const retry = await smsRoute.POST(twilioPost(SMS_URL, params) as never);
  assert.equal(await twimlMessage(retry), null, "a retried webhook is ignored");
  assert.equal(emails().length, 1, "manager not emailed twice");
  const request = (await db.query(`select status, response_code from public.time_card_confirmation_requests`)).rows[0];
  assert.deepEqual(request, { status: "responded", response_code: "b" });
  assert.equal(texts().length, 0, "the route never sends a separate outbound text");
});

test("incoming route: bad replies, unknown numbers and special characters", { skip }, async () => {
  await seed();
  await detectMissingPunch();
  let response = await smsRoute.POST(twilioPost(SMS_URL, inbound("maybe <b>&")) as never);
  assert.equal(
    await twimlMessage(response),
    "SLPCC63 Time Card Manager: Reply A if you did not work, or B + 9am - 5pm if you worked. Reply STOP to opt out."
  );
  const stored = (await db.query(`select body from public.time_card_sms_messages where direction = 'inbound'`)).rows[0];
  assert.equal(stored.body, "maybe <b>&", "stored as received");

  response = await smsRoute.POST(twilioPost(SMS_URL, inbound("A", { From: "+15555550999" })) as never);
  assert.equal(
    await twimlMessage(response),
    "SLPCC63 Time Card Manager: This number is not opted in. Use your secure email link to enroll."
  );
  response = await smsRoute.POST(twilioPost(SMS_URL, inbound("A", { From: "+447700900123" })) as never);
  assert.equal(response.status, 200, "a non-US number gets a reply, not an error");
});

test("incoming route: replying A or B to the weekly confirmation text is accepted for manager review", { skip }, async () => {
  // The weekly confirmation text says "Reply A ... or B + 9am - 5pm". Before Dec 2026 the
  // incoming handler only looked at missing-punch requests, so these replies were refused.
  for (const [reply, code, timeIn, timeOut] of [["A", "a", null, null], ["B + 9am - 5pm", "b", "09:00", "17:00"]] as const) {
    await seed();
    await workflow.createAndSendTimeCardConfirmationRequest(weekly);
    sent.length = 0;
    const response = await smsRoute.POST(twilioPost(SMS_URL, inbound(reply)) as never);
    assert.equal(await twimlMessage(response), "SLPCC63 Time Card Manager: Response received. Your manager will review it.", reply);
    const request = (await db.query(
      `select status, response_code, reported_shift_date, reported_time_in, reported_time_out, response_note
       from public.time_card_confirmation_requests`
    )).rows[0];
    // A weekly request covers a whole period, so a text gives no shift date: the manager
    // sets it when approving, as for any worked response. Nothing is approved automatically.
    assert.equal(request.status, "responded", reply);
    assert.equal(request.response_code, code, reply);
    assert.equal(request.reported_shift_date, null, reply);
    assert.equal(request.reported_time_in === null ? null : String(request.reported_time_in).slice(0, 5), timeIn, reply);
    assert.equal(request.reported_time_out === null ? null : String(request.reported_time_out).slice(0, 5), timeOut, reply);
    assert.equal(request.response_note, "Submitted by SMS");
    assert.deepEqual(emails().map((mail) => mail.subject), ["Corner Cafe: Sam Rivera submitted a time confirmation by text"], reply);
    assert.ok((await auditTypes()).some((row) => row.event_type === "employee_responded_sms"), reply);
    const stored = (await db.query(`select processing_result, request_id is not null as linked from public.time_card_sms_messages where direction = 'inbound'`)).rows[0];
    assert.deepEqual(stored, { processing_result: "accepted", linked: true }, reply);

    const requestId = String((await db.query(`select id from public.time_card_confirmation_requests`)).rows[0].id);
    const review = { customerId: ids.customer, decision: "approved" as const, managerNote: "", requestId, reviewerUserId: "user-1", timeIn: "9:00am", timeOut: "5:00pm" };
    if (code === "b") {
      // The manager's review form has a shift-date field; approving needs it filled in.
      await assert.rejects(workflow.reviewTimeCardConfirmationRequest({ ...review, shiftDate: "" }), /Valid approved shift details are required/);
    }
    await workflow.reviewTimeCardConfirmationRequest({ ...review, shiftDate: "2026-12-01" });
    assert.equal((await db.query(`select status from public.time_card_confirmation_requests`)).rows[0].status, "approved", reply);

    // A second reply finds nothing open.
    const again = await smsRoute.POST(twilioPost(SMS_URL, inbound("A")) as never);
    assert.equal(await twimlMessage(again), "SLPCC63 Time Card Manager: No open time confirmation was found for this number.");
  }
});

test("incoming route: a missing-punch request is still answered first when a weekly one is also open", { skip }, async () => {
  await seed();
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  await detectMissingPunch();
  await smsRoute.POST(twilioPost(SMS_URL, inbound("B + 8:05am - 11:00am")) as never);
  const rows = (await db.query(`select request_kind, status from public.time_card_confirmation_requests order by request_kind`)).rows;
  assert.deepEqual(rows, [{ request_kind: "legacy_period", status: "pending" }, { request_kind: "missing_punch", status: "responded" }]);
});

test("incoming route: two open weekly requests ask for the secure link instead of guessing", { skip }, async () => {
  await seed();
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  await workflow.createAndSendTimeCardConfirmationRequest({ ...weekly, periodStart: "2026-12-07", periodEnd: "2026-12-13" });
  const response = await smsRoute.POST(twilioPost(SMS_URL, inbound("A")) as never);
  assert.equal(
    await twimlMessage(response),
    "SLPCC63 Time Card Manager: More than one punch needs attention. Please use the secure link in your latest message."
  );
  const statuses = (await db.query(`select status from public.time_card_confirmation_requests`)).rows.map((row) => row.status);
  assert.deepEqual(statuses, ["pending", "pending"]);
});

// ---- 4. delivery status route -----------------------------------------------------

test("status route: signed callbacks update the stored text; unsigned ones are refused", { skip }, async () => {
  await seed();
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  const callback = (status: string, extra: Record<string, string> = {}) => ({
    SmsSid: "SM_test_1", SmsStatus: status, MessageStatus: status, To: PHONE, MessagingServiceSid: "MG_test",
    MessageSid: "SM_test_1", AccountSid: "AC_test", From: TWILIO_NUMBER, ApiVersion: "2010-04-01", ...extra
  });
  const row = async () => (await db.query(`select status, error_code, error_message from public.time_card_sms_messages`)).rows[0];

  for (const post of [statusRoute.POST, productStatusRoute.POST] as Post[]) {
    const refused = await post(twilioPost(STATUS_URL, callback("delivered"), { signature: null }));
    assert.equal(refused.status, 403);
  }
  assert.equal((await row()).status, "queued");

  for (const status of ["sent", "delivered"]) {
    const response = await statusRoute.POST(twilioPost(STATUS_URL, callback(status)) as never);
    assert.equal(response.status, 204);
    assert.equal((await row()).status, status);
  }

  await statusRoute.POST(twilioPost(STATUS_URL, callback("undelivered", { ErrorCode: "30003", ErrorMessage: "Unreachable destination handset" })) as never);
  assert.deepEqual(await row(), { status: "undelivered", error_code: "30003", error_message: "Unreachable destination handset" });

  // A callback for a message we never stored is accepted and changes nothing.
  const unknown = await statusRoute.POST(twilioPost(STATUS_URL, callback("delivered", { MessageSid: "SM_unknown" })) as never);
  assert.equal(unknown.status, 204);
});

test("status route: GAP: callbacks that arrive out of order overwrite a final status", { skip }, async () => {
  // Twilio says status callbacks can arrive out of order. The app keeps the last one it got.
  await seed();
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  const post = (status: string) => statusRoute.POST(twilioPost(STATUS_URL, {
    MessageSid: "SM_test_1", MessageStatus: status, AccountSid: "AC_test"
  }) as never);
  await post("delivered");
  await post("sent");
  assert.equal((await db.query(`select status from public.time_card_sms_messages`)).rows[0].status, "sent");
});

// ---- 5. frozen campaign wording and pages ----------------------------------------

test("campaign: what the texts say today compared with the approved samples", { skip }, async () => {
  // Approved sample #3 (from the campaign, recorded in claude/platform/twilio-and-domain-move.md):
  const sample3 = "SLPCC63 Time Card Manager: We received your time confirmation. Your manager will review it. Reply STOP to opt out; HELP for help.";
  await seed();
  await detectMissingPunch();
  const response = await smsRoute.POST(twilioPost(SMS_URL, inbound("A")) as never);
  const receipt = await twimlMessage(response);
  // Recorded as-is: the receipt does NOT match sample #3 word for word.
  assert.equal(receipt, "SLPCC63 Time Card Manager: Response received. Your manager will review it.");
  assert.notEqual(receipt, sample3);
  // Every outbound text carries the opt-out line the campaign requires.
  await seed();
  sent.length = 0;
  await workflow.createAndSendTimeCardConfirmationRequest(weekly);
  await workflow.resendTimeCardConfirmationRequest({
    actorIdentifier: "manager@example.test",
    customerId: ids.customer,
    requestId: String((await db.query(`select id from public.time_card_confirmation_requests`)).rows[0].id)
  });
  assert.equal(texts().length, 2, "first request and the reminder");
  assert.match(texts()[1]!.Body, /^Corner Cafe Time Card Manager: Reminder—please confirm your time\./);
  for (const text of texts()) {
    assert.match(text.Body, /Reply STOP to opt out; HELP for help\.$/);
  }
});

test("campaign pages: old host keeps serving /privacy, /terms, the consent page and the response links", async () => {
  const { middleware } = await import("@/middleware");
  const { NextRequest } = await import("next/server");
  const moved = { APP_SUBDOMAIN: "app", NEXT_PUBLIC_ROOT_DOMAIN: "doxleapps.com", SMS_LINK_ORIGIN: "https://app.slpcc63.com" };
  const saved: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(moved)) {
    saved[key] = process.env[key];
    process.env[key] = value;
  }
  try {
    const call = (host: string, path: string) => middleware(new NextRequest(`https://${host}${path}`, { headers: { host } }));
    for (const host of ["app.slpcc63.com", "app.doxleapps.com"]) {
      for (const path of ["/privacy", "/terms", "/time-card-manager/sms-consent", "/app/time-card-response/abc", "/api/webhooks/twilio/sms", "/api/webhooks/twilio/status"]) {
        const response = call(host, path);
        assert.equal(response.headers.get("x-middleware-rewrite"), null, `${host}${path} served as-is`);
        assert.equal(response.headers.get("location"), null, `${host}${path} not redirected`);
        assert.equal(response.status, 200, `${host}${path}`);
      }
      const sampleLink = call(host, "/time-card-response/abc");
      assert.equal(new URL(sampleLink.headers.get("x-middleware-rewrite")!).pathname, "/app/time-card-response/abc", `${host} sample-style link`);
      assert.equal(sampleLink.headers.get("location"), null);
    }
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
