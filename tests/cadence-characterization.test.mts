// PLAN 4.1: characterization tests for Cadence (calendar sink + iCal feed).
// They record what the code does today, so the Phase 4 moves (apps/cadence, ScheduleSource)
// can prove nothing changed. No product code is changed by this file.
// If one of these fails after a "move" PR, the move changed behavior.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { buildSquareShiftCalendar } from "../lib/icalendar.ts";
import { getCalendarSinkAccessState } from "../lib/calendar-sink-access.ts";
import { getCalendarSinkDeliveryPlan } from "../lib/calendar-sink-delivery-plan.ts";
import { getCalendarSinkReplyToEmail } from "../lib/calendar-sink-email.ts";
import { getPrivateCalendarCacheHeaders } from "../lib/calendar-sink-cache.ts";
import {
  alexEvening,
  alexMorning,
  characterizationInput
} from "./fixtures/cadence/characterization-input.ts";

const fixtureUrl = new URL("./fixtures/cadence/characterization.ics", import.meta.url);
const source = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("feed body matches the recorded calendar byte for byte", async () => {
  const expected = await readFile(fixtureUrl, "utf8");
  // Input is a readonly fixture; the builder only reads it.
  const calendar = buildSquareShiftCalendar(characterizationInput as never);
  assert.equal(calendar.body, expected);
});

test("ETag is the quoted SHA-256 of the body and changes when a shift changes", () => {
  const calendar = buildSquareShiftCalendar(characterizationInput as never);
  const hash = createHash("sha256").update(calendar.body).digest("hex");
  assert.equal(calendar.etag, `"${hash}"`);

  const moved = {
    ...characterizationInput,
    shifts: [
      { ...alexMorning, published_shift_details: { ...alexMorning.published_shift_details, end_at: "2026-08-21T18:00:00-07:00" } },
      alexEvening
    ]
  };
  assert.notEqual(buildSquareShiftCalendar(moved as never).etag, calendar.etag);
});

test("event identities never change (changing them duplicates events in subscribed calendars)", () => {
  const body = buildSquareShiftCalendar(characterizationInput as never).body;
  const uids = body.split("\r\n").filter((line) => line.startsWith("UID:"));
  assert.deepEqual(uids, [
    "UID:SHIFT_ALEX_1-TM_ALEX@square-calendar-sync.slpcc63.com",
    "UID:SHIFT_ALEX_2-TM_ALEX@square-calendar-sync.slpcc63.com"
  ]);
});

test("every folded line is at most 75 bytes and no character is split", () => {
  const body = buildSquareShiftCalendar(characterizationInput as never).body;
  for (const line of body.split("\r\n")) {
    assert.ok(Buffer.byteLength(line, "utf8") <= 75, `too long: ${line}`);
    assert.ok(!line.includes("�"), `split character: ${line}`);
  }
  assert.match(body.replaceAll("\r\n ", ""), /with Zoë-Amélie Ñúñez-Fernández de la Cruz Montenegro \(Shift Lead\\, Mornings\)/);
});

test("today's coworker rules: same location, real overlap, not deleted, each person once, ids as fallback", () => {
  const summary = buildSquareShiftCalendar(characterizationInput as never)
    .body.replaceAll("\r\n ", "")
    .split("\r\n")
    .find((line) => line.startsWith("SUMMARY:Alex Rivera shift as Barista"));
  assert.equal(
    summary,
    "SUMMARY:Alex Rivera shift as Barista with Zoë-Amélie Ñúñez-Fernández de la Cruz Montenegro (Shift Lead\\, Mornings) and TM_NAMELESS (JOB_BLANK)"
  );
});

test("an empty feed is still a valid calendar", () => {
  const calendar = buildSquareShiftCalendar({
    calendarName: "Empty",
    coworkerShifts: [],
    jobs: [],
    locations: [],
    shifts: [],
    teamMembers: []
  });
  assert.equal(
    calendar.body,
    "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//SLPCC63//Square Calendar Sink//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nX-WR-CALNAME:Empty\r\nX-PUBLISHED-TTL:PT15M\r\nEND:VCALENDAR\r\n"
  );
});

test("feed access: missing feed is not found, disabled feed is paused, enabled feed is active", () => {
  assert.equal(getCalendarSinkAccessState(null), "not_found");
  assert.equal(getCalendarSinkAccessState({ enabled: false }), "paused");
  assert.equal(getCalendarSinkAccessState({ enabled: true }), "active");
});

test("delivery plan: setup link is the base plus the encoded token, email is trimmed and lowercased", () => {
  assert.deepEqual(
    getCalendarSinkDeliveryPlan({
      emailAddress: "  Alex@Example.TEST ",
      feedToken: "abc/def",
      mode: "email",
      setupBaseUrl: "https://app.example.test/calendar-sink/subscribe/"
    }),
    {
      channel: "email",
      recipient: "alex@example.test",
      setupUrl: "https://app.example.test/calendar-sink/subscribe/abc%2Fdef",
      status: "ready"
    }
  );
});

test("reply-to order today: Cadence setting, then support setting, then the built-in fallback", () => {
  assert.equal(getCalendarSinkReplyToEmail({ CALENDAR_SINK_REPLY_TO_EMAIL: " A@X.TEST ", NEXT_PUBLIC_SUPPORT_EMAIL: "b@x.test" } as never), "a@x.test");
  assert.equal(getCalendarSinkReplyToEmail({ NEXT_PUBLIC_SUPPORT_EMAIL: "B@X.TEST" } as never), "b@x.test");
  assert.equal(getCalendarSinkReplyToEmail({} as never), "support@doxleapps.com");
});

test("feed responses are never cached", () => {
  assert.deepEqual(getPrivateCalendarCacheHeaders(), {
    "Cache-Control": "private, no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
    "X-Robots-Tag": "noindex"
  });
});

test("feed route: 404 for unknown/paused, 304 on matching ETag, 503 with Retry-After on errors", async () => {
  const route = await source("app/api/calendar/square/[token]/route.ts");
  assert.match(route, /new Response\("Calendar not found",\s*\{\s*status: 404/);
  assert.match(route, /if-none-match"\) === calendar\.etag/);
  assert.match(route, /status: 304/);
  assert.match(route, /"Content-Type": "text\/calendar; charset=utf-8"/);
  assert.match(route, /new Response\("Calendar temporarily unavailable",\s*\{\s*status: 503/);
  assert.match(route, /"Retry-After": "60"/);
});

test("feed window and data today: 7 days back, 62 days ahead, coworkers from the employee's locations", async () => {
  const sink = await source("lib/square-calendar-sink.ts");
  const feed = sink.slice(sink.indexOf("export async function getSquareCalendarSinkFeed"));
  assert.match(feed, /startAt\.setDate\(startAt\.getDate\(\) - 7\)/);
  assert.match(feed, /endAt\.setDate\(endAt\.getDate\(\) \+ 62\)/);
  assert.match(feed, /teamMemberIds: \[settings\.teamMemberId\]/);
  assert.match(feed, /locationIds,/);
  assert.match(feed, /isSquareAuthenticationError\(error\)\)\s*\{\s*return null;/);
});

test("invitation email wording today (subject and text version)", async () => {
  const delivery = await source("lib/square-calendar-sink-delivery.ts");
  assert.match(delivery, /const subject = `\$\{companyName\}: add your work schedule`;/);
  assert.match(delivery, /const senderName = `\$\{companyName\} via Doxle`;/);
  assert.doesNotMatch(delivery, /SLPCC63/);
  for (const line of [
    "`${companyName} created a private, read-only calendar for your published Square shifts.`",
    "\"You do not need a Doxle account. Open the page and set up your calendar once.\"",
    "`Open your private setup page: ${setupUrl}`",
    "\"Do not forward this link. Anyone with it can view your work schedule.\"",
    "\"Schedule changes must still be made in Square. The subscribed calendar is read-only.\""
  ]) {
    assert.ok(delivery.includes(line), `missing: ${line}`);
  }
});
