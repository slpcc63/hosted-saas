// SMS_CAMPAIGN switch (lib/sms-campaign.ts): legacy texts unchanged, Doxle texts ready.
import assert from "node:assert/strict";
import test from "node:test";

import {
  buildConfirmationSms,
  buildDigestSms,
  buildMissingPunchSms,
  getCampaignSmsLinkOrigin,
  getInboundReplyText,
  getSmsCampaign,
  getSmsConsentDisclosure
} from "../lib/sms-campaign.ts";
import { buildMissingPunchSmsBody, buildWeeklyMissingPunchDigestSmsBody } from "../lib/time-card-missing-punch.ts";
import { buildTimeCardConfirmationSmsBody } from "../lib/twilio-webhook.ts";

const legacy = {} as Record<string, string>;
const doxle = { SMS_CAMPAIGN: "doxle" } as Record<string, string>;
const url = "https://app.doxleapps.com/app/time-card-response/" + "x".repeat(43);
const shift = {
  companyName: "Corner Cafe",
  kind: "missing_clock_in" as const,
  responseUrl: url,
  scheduledStartAt: "2026-12-02T16:00:00Z",
  scheduledEndAt: "2026-12-02T19:00:00Z",
  timezone: "America/Los_Angeles"
};

// GSM-7 basic set; anything outside it makes a text UCS-2 (67 characters per segment).
const gsm = /^[A-Za-z0-9 @£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà]*$/;
const segments = (text: string) => (gsm.test(text) ? (text.length <= 160 ? 1 : Math.ceil(text.length / 153)) : Math.ceil(text.length / 67));

test("only the exact value 'doxle' switches campaigns", () => {
  assert.equal(getSmsCampaign({}), "legacy");
  assert.equal(getSmsCampaign({ SMS_CAMPAIGN: "legacy" }), "legacy");
  assert.equal(getSmsCampaign({ SMS_CAMPAIGN: " Doxle " }), "doxle");
  for (const typo of ["doxel", "true", "1", "doxle2", ""]) {
    assert.equal(getSmsCampaign({ SMS_CAMPAIGN: typo }), "legacy", typo);
  }
});

test("legacy: every text is exactly what the app sent before the switch existed", () => {
  for (const reminder of [false, true]) {
    assert.equal(buildConfirmationSms({ companyName: "Corner Cafe", reminder, responseUrl: url }, legacy), buildTimeCardConfirmationSmsBody({ companyName: "Corner Cafe", reminder, responseUrl: url }));
  }
  assert.equal(buildMissingPunchSms(shift, legacy), buildMissingPunchSmsBody(shift));
  assert.equal(buildDigestSms({ companyName: "Corner Cafe", count: 2, responseUrl: url }, legacy), buildWeeklyMissingPunchDigestSmsBody({ companyName: "Corner Cafe", count: 2, responseUrl: url }));
  assert.equal(getInboundReplyText("accepted", legacy), "SLPCC63 Time Card Manager: Response received. Your manager will review it.");
  assert.equal(getInboundReplyText("invalid_response", legacy), "SLPCC63 Time Card Manager: Reply A if you did not work, or B + 9am - 5pm if you worked. Reply STOP to opt out.");
  assert.equal(getInboundReplyText("no_open_request", legacy), "SLPCC63 Time Card Manager: No open time confirmation was found for this number.");
  assert.equal(getInboundReplyText("ambiguous_open_requests", legacy), "SLPCC63 Time Card Manager: More than one punch needs attention. Please use the secure link in your latest message.");
  assert.equal(getInboundReplyText("not_opted_in", legacy), "SLPCC63 Time Card Manager: This number is not opted in. Use your secure email link to enroll.");
});

test("legacy links keep SMS_LINK_ORIGIN; doxle links use the app's own address", () => {
  const moved = { NEXT_PUBLIC_APP_URL: "https://app.doxleapps.com", SMS_LINK_ORIGIN: "https://app.slpcc63.com" };
  assert.equal(getCampaignSmsLinkOrigin(moved), "https://app.slpcc63.com");
  assert.equal(getCampaignSmsLinkOrigin({ ...moved, SMS_CAMPAIGN: "doxle" }), "https://app.doxleapps.com");
});

test("doxle: the draft texts, word for word", () => {
  assert.equal(
    buildConfirmationSms({ companyName: "Corner Cafe", responseUrl: "<url>" }, doxle),
    "Corner Cafe via Doxle Sentinel: Please confirm your hours. Reply A if you did not work, or B + 9am - 5pm if you worked. Secure form: <url> Reply STOP to opt out, HELP for help."
  );
  assert.equal(
    buildConfirmationSms({ companyName: "Corner Cafe", reminder: true, responseUrl: "<url>" }, doxle),
    "Corner Cafe via Doxle Sentinel: Reminder, please confirm your hours. Reply A if you did not work, or B + 9am - 5pm if you worked. Secure form: <url> Reply STOP to opt out, HELP for help."
  );
  assert.equal(
    buildMissingPunchSms({ ...shift, responseUrl: "<url>" }, doxle),
    "Corner Cafe via Doxle Sentinel: We're missing your clock-in for Dec 2 (8:00 AM to 11:00 AM). Reply A if you did not work, or B + 9am - 5pm with your real hours. Secure form: <url> Reply STOP to opt out, HELP for help."
  );
  assert.equal(
    buildDigestSms({ companyName: "Corner Cafe", count: 1, responseUrl: "<url>" }, doxle),
    "Corner Cafe via Doxle Sentinel: You have 1 unresolved time punch from this week. Please review it on the secure form: <url> Reply STOP to opt out, HELP for help."
  );
  assert.equal(getInboundReplyText("accepted", doxle), "Doxle Sentinel: We received your time confirmation. Your manager will review it. Reply STOP to opt out, HELP for help.");
  assert.equal(getInboundReplyText("not_opted_in", doxle), "Doxle Sentinel: This number is not signed up for texts. Use the secure link in your email to sign up.");
});

test("doxle: every text stays in plain characters and 2 billed segments with a real link (a business name over ~20 characters can add one)", () => {
  const texts = [
    buildConfirmationSms({ companyName: "Corner Cafe", responseUrl: url }, doxle),
    buildConfirmationSms({ companyName: "Corner Cafe", reminder: true, responseUrl: url }, doxle),
    buildMissingPunchSms(shift, doxle),
    buildMissingPunchSms({ ...shift, kind: "missing_clock_out" }, doxle),
    buildDigestSms({ companyName: "Corner Cafe", count: 3, responseUrl: url.replace("response", "digest") }, doxle),
    ...(["accepted", "ambiguous_open_requests", "invalid_response", "no_open_request", "not_opted_in"] as const).map((kind) => getInboundReplyText(kind, doxle))
  ];
  for (const text of texts) {
    assert.match(text, gsm, `plain characters only: ${JSON.stringify(text)}`);
    assert.ok(segments(text) <= 2, `${segments(text)} segments: ${text}`);
    assert.doesNotMatch(text, /SLPCC63|Time Card Manager/, "no retired names");
  }
  for (const text of texts.slice(0, 5)) {
    assert.match(text, /^Corner Cafe via Doxle Sentinel: /, "names the business and the sender");
    assert.match(text, /Reply STOP to opt out, HELP for help\.$/);
  }
  // Legacy, for comparison (recorded in PR 51): the reminder and the missing-punch alert are UCS-2.
  assert.ok(segments(buildConfirmationSms({ companyName: "Corner Cafe", reminder: true, responseUrl: url }, legacy)) >= 4);
  assert.ok(segments(buildMissingPunchSms(shift, legacy)) >= 4);
});

test("doxle: the opt-in sentence matches www.doxleapps.com/sentinel/sms-consent word for word", () => {
  // Copied from the marketing site (release/marketing-site, app/doxle/sentinel-sms-consent/page.tsx).
  const published = "I agree to receive recurring Doxle Sentinel texts about weekly time confirmations, missing punches, reminders and response receipts at the number provided. Message frequency varies, typically 1–3 messages per week. Message and data rates may apply. Consent is not a condition of employment.";
  const consent = getSmsConsentDisclosure(doxle);
  assert.equal(consent.lead, published);
  assert.equal(consent.termsHref, "https://www.doxleapps.com/terms#sms");
  assert.equal(consent.privacyHref, "https://www.doxleapps.com/privacy");
  const old = getSmsConsentDisclosure(legacy);
  assert.match(old.lead, /^I agree to receive recurring SLPCC63 Time Card Manager texts/);
  assert.deepEqual([old.termsHref, old.privacyHref], ["/terms", "/privacy"]);
});
