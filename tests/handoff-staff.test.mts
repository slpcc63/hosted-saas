import assert from "node:assert/strict";
import test from "node:test";

import {
  businessDateForClockIn,
  codeEmail,
  codeText,
  normalizeEmail,
  normalizePhone,
  parseDestination,
  signUpEmail
} from "../packages/closeout-core/staff.ts";
import { areStaffTextsLive, getStaffCodeSecret } from "../app/app/handoff/staff/settings.ts";

test("emails and mobile numbers are cleaned up the same way every time", () => {
  assert.equal(normalizeEmail("  Maya@Example.COM "), "maya@example.com");
  for (const bad of ["maya", "maya@", "a b@example.com", "x@y", "<a@b.com>", "a@b.com,c@d.com"]) assert.equal(normalizeEmail(bad), null, bad);
  for (const good of ["503 555 0123", "(503) 555-0123", "1-503-555-0123", "+1 503.555.0123"]) assert.equal(normalizePhone(good), "+15035550123", good);
  for (const bad of ["555-0123", "maya", "0035550123", "+12"]) assert.equal(normalizePhone(bad), null, bad);
});

test("a mobile number only works on the sign-in page once texting is switched on", () => {
  assert.equal(parseDestination("503 555 0123", false), null);
  assert.deepEqual(parseDestination("503 555 0123", true), { channel: "text", address: "+15035550123" });
  assert.deepEqual(parseDestination("Maya@example.com", false), { channel: "email", address: "maya@example.com" });
});

test("staff texting stays off unless its switch is on, the new campaign is in use, and Twilio is set up", () => {
  assert.equal(areStaffTextsLive({}, true), false);
  assert.equal(areStaffTextsLive({ HANDOFF_STAFF_TEXTS_LIVE: "1", SMS_CAMPAIGN: "doxle" }, true), false);
  assert.equal(areStaffTextsLive({ HANDOFF_STAFF_TEXTS_LIVE: "true", SMS_CAMPAIGN: "doxle" }, false), false);
  assert.equal(areStaffTextsLive({ HANDOFF_STAFF_TEXTS_LIVE: "true", SMS_CAMPAIGN: "doxle" }, true), true);
  // Never under the old campaign, which wasn't approved for these texts.
  assert.equal(areStaffTextsLive({ HANDOFF_STAFF_TEXTS_LIVE: "true" }, true), false);
  assert.equal(areStaffTextsLive({ HANDOFF_STAFF_TEXTS_LIVE: "true", SMS_CAMPAIGN: "legacy" }, true), false);
  // Sentinel's switch must not turn Handoff's texts on.
  assert.equal(areStaffTextsLive({ TIME_CARD_TEXTING_LIVE: "true", SMS_CAMPAIGN: "doxle" }, true), false);
});

test("a deployed app refuses to make codes without its own secret", () => {
  assert.equal(getStaffCodeSecret({ BETTER_AUTH_SECRET: "abc" }), "abc");
  assert.ok(getStaffCodeSecret({}));
  assert.throws(() => getStaffCodeSecret({ VERCEL_ENV: "preview" }), /not configured/);
});

test("a clock-in time typed after midnight belongs to the day before", () => {
  const at = (time: string) => ({ date: "2026-03-01", time });
  assert.equal(businessDateForClockIn("09:00", at("09:05")), "2026-03-01");
  assert.equal(businessDateForClockIn("09:30", at("09:05")), "2026-03-01"); // a little early
  assert.equal(businessDateForClockIn("22:00", at("01:00")), "2026-02-28");
  assert.throws(() => businessDateForClockIn("9am", at("09:05")));
});

test("messages carry the code and escape names", () => {
  assert.match(codeEmail("012345").subject, /^012345 /);
  assert.match(codeText("012345"), /012345/);
  assert.ok(codeText("012345").length <= 160);
  const email = signUpEmail({ name: "<b>Maya</b> Lee", businessName: "Joe's <Cafe>\r\nBcc: x", signInUrl: "https://example.com/a?b=1&c=2" });
  assert.ok(!email.html.includes("<b>") && !email.html.includes("<Cafe>"));
  assert.ok(!/[\r\n]/.test(email.subject));
  assert.match(signUpEmail({ name: "Maya", businessName: null, signInUrl: "https://x.test" }).subject, /^Your team added you/);
});
