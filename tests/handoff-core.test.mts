import assert from "node:assert/strict";
import test from "node:test";

import {
  cashLines,
  checkShiftSetup,
  findClockFor,
  findObjectType,
  localClockIn,
  formatCents,
  parseMoney,
  registerCount,
  currentSectionId,
  weekdayOf,
  coffeeShopExample,
  describeTime,
  describeWeekdays,
  isChecklistFinished,
  isWithinShift,
  itemsToCheck,
  matchShiftForClockIn,
  maxShiftsPerBusiness,
  type ChecklistItem,
  type Shift
} from "../packages/closeout-core/index.ts";

const shift = (id: string, position: number, startsAt: string, endsAt: string, name = id): Shift => ({
  id, position, name, startsAt, endsAt
});

const opening = shift("opening", 1, "06:00", "12:00");
const mid = shift("mid", 2, "12:00", "17:00");
const closing = shift("closing", 3, "17:00", "22:00");

test("a business may have at most three shifts", () => {
  assert.equal(maxShiftsPerBusiness, 3);
  assert.deepEqual(checkShiftSetup([opening, mid, closing]), []);
  const four = [opening, mid, closing, shift("late", 3, "22:00", "23:00")];
  assert.ok(checkShiftSetup(four).some((p) => p.code === "too_many_shifts"));
});

test("shift setup refuses overlaps, bad times, blank names and repeated positions", () => {
  const codes = (shifts: Shift[]) => checkShiftSetup(shifts).map((p) => p.code);
  assert.deepEqual(codes([opening, shift("x", 2, "11:00", "15:00")]), ["overlap"]);
  assert.deepEqual(codes([shift("x", 1, "9:00", "12:00")]), ["bad_time"]);
  assert.deepEqual(codes([shift("x", 1, "09:00", "09:00")]), ["zero_length"]);
  assert.deepEqual(codes([shift("x", 1, "09:00", "12:00", "  ")]), ["missing_name"]);
  assert.deepEqual(codes([opening, shift("y", 1, "13:00", "14:00")]), ["duplicate_position"]);
  assert.deepEqual(codes([shift("x", 4, "09:00", "12:00")]), ["bad_position"]);
});

test("back-to-back shifts do not overlap (end time is not part of the shift)", () => {
  assert.equal(isWithinShift(opening, "12:00"), false);
  assert.equal(isWithinShift(mid, "12:00"), true);
});

test("clock-in time inside a shift picks that shift", () => {
  assert.deepEqual(matchShiftForClockIn([closing, opening, mid], "06:00"), { shift: opening, reason: "within" });
  assert.deepEqual(matchShiftForClockIn([opening, mid, closing], "12:30"), { shift: mid, reason: "within" });
  assert.deepEqual(matchShiftForClockIn([opening, mid, closing], "21:59"), { shift: closing, reason: "within" });
});

test("clock-in between shifts picks the nearest one", () => {
  // 05:50 is 10 minutes before opening and 7h50m after closing ended.
  assert.deepEqual(matchShiftForClockIn([opening, mid, closing], "05:50"), { shift: opening, reason: "nearest" });
  // 22:10 is 10 minutes after closing ended.
  assert.deepEqual(matchShiftForClockIn([opening, mid, closing], "22:10"), { shift: closing, reason: "nearest" });
});

test("overnight shifts match across midnight", () => {
  const overnight = shift("overnight", 1, "22:00", "06:00");
  assert.deepEqual(checkShiftSetup([overnight, shift("day", 2, "06:00", "22:00")]), []);
  assert.equal(matchShiftForClockIn([overnight], "02:15")?.reason, "within");
  assert.equal(matchShiftForClockIn([overnight], "21:45")?.reason, "nearest");
});

test("no shifts set up means no match", () => {
  assert.equal(matchShiftForClockIn([], "09:00"), null);
});

const item = (id: string, kind: ChecklistItem["kind"], weekdays: ChecklistItem["weekdays"]) => ({ id, kind, weekdays });

test("only task items for today need a check; guidance and other days do not", () => {
  const items = [
    item("every-day", "task", null),
    item("thursday-only", "task", [4]),
    item("guidance", "guidance", null)
  ];
  assert.deepEqual(itemsToCheck(items, 4).map((i) => i.id), ["every-day", "thursday-only"]);
  assert.deepEqual(itemsToCheck(items, 2).map((i) => i.id), ["every-day"]);
});

test("the checklist is finished when every item is done or left with a note", () => {
  const required = ["a", "b"];
  assert.equal(isChecklistFinished(new Map([["a", { status: "done" }], ["b", { status: "done" }]]), required), true);
  assert.equal(
    isChecklistFinished(new Map([["a", { status: "done" }], ["b", { status: "not_done", note: "Out of lids, told Sam" }]]), required),
    true
  );
  assert.equal(isChecklistFinished(new Map([["a", { status: "done" }], ["b", { status: "not_done", note: "  " }]]), required), false);
  assert.equal(isChecklistFinished(new Map([["a", { status: "done" }], ["b", { status: "open" }]]), required), false);
  assert.equal(isChecklistFinished(new Map([["a", { status: "done" }]]), required), false);
});

test("days and times read naturally", () => {
  assert.equal(describeWeekdays(null), "Every day");
  assert.equal(describeWeekdays([4]), "Thu");
  assert.equal(describeWeekdays([5, 1, 3]), "Mon, Wed, Fri");
  assert.equal(describeWeekdays([0, 1, 2, 3, 4, 5, 6]), "Every day");
  assert.equal(describeTime("00:05"), "12:05 AM");
  assert.equal(describeTime("12:00"), "12:00 PM");
  assert.equal(describeTime("17:30"), "5:30 PM");
});

test("the coffee-shop example is a valid single shift", () => {
  assert.deepEqual(checkShiftSetup([{ id: "x", position: 1, ...coffeeShopExample }]), []);
  const items = coffeeShopExample.sections.flatMap((section) => section.items);
  assert.equal(items.length, 86);
  assert.ok(items.every((item) => item.title.trim() && (item.weekdays === null || item.weekdays.every((d) => d >= 0 && d <= 6))));
  assert.ok(coffeeShopExample.sections.every((section) => section.opensAt === null || /^\d\d:\d\d$/.test(section.opensAt)));
});

test("Handoff pages exist only outside production", async () => {
  const { isHandoffPreviewEnabled } = await import("../app/app/handoff/preview.ts");
  assert.equal(isHandoffPreviewEnabled({ VERCEL_ENV: "production" }), false);
  assert.equal(isHandoffPreviewEnabled({ VERCEL_ENV: "preview" }), true);
  assert.equal(isHandoffPreviewEnabled({}), true);
});

test("the current part of the shift is the last one whose start time has passed", () => {
  const sections = [
    { sectionId: "any", opensAt: null },
    { sectionId: "pre", opensAt: "18:00" },
    { sectionId: "final", opensAt: "21:00" }
  ];
  assert.equal(currentSectionId(sections, "17:00", "15:00"), null);
  assert.equal(currentSectionId(sections, "18:00", "15:00"), "pre");
  assert.equal(currentSectionId(sections, "21:30", "15:00"), "final");
  // Overnight shift 22:00–06:00: 02:00 is after the 23:00 part and before the 03:00 part.
  const overnight = [{ sectionId: "late", opensAt: "23:00" }, { sectionId: "early", opensAt: "03:00" }];
  assert.equal(currentSectionId(overnight, "02:00", "22:00"), "late");
  assert.equal(currentSectionId(overnight, "04:00", "22:00"), "early");
});

test("weekday comes from the business date", () => {
  assert.equal(weekdayOf("2026-12-17"), 4); // Thursday
  assert.equal(weekdayOf("2026-12-20"), 0); // Sunday
  assert.throws(() => weekdayOf("12/17/2026"), /doesn't look right/);
});

test("register count: by count, Handoff does the maths", () => {
  const settings = registerCount.defaultSettings;
  const raw: Record<string, string> = Object.fromEntries(cashLines.map((line) => [line.key, "0"]));
  Object.assign(raw, { bill_20: "5", bill_1: "12", coin_25: "7", coin_1: "3" });
  Object.assign(raw, { am_change_box: "200", pm_change_box: "200", credit: "512.40", house_account: "0", gift_card: "25",
    cash_app: "10.5", starting_bank: "150", register_sales: "511.21", pay_outs: "0", deposit: "0" });
  const data = registerCount.parseInput(raw, settings, {});
  assert.deepEqual(registerCount.missingForCompletion(data, settings), []);
  assert.equal(data.totals.totalCashCents, 10000 + 1200 + 175 + 3); // $113.78
  assert.equal(data.totals.countedSalesCents, 11378 + 51240 + 2500 + 1050 - 15000); // $511.68
  assert.equal(data.totals.expectedSalesCents, 51121);
  assert.equal(data.totals.differenceCents, 47);
  assert.equal(data.totals.nextStartingBankCents, 11378);
  assert.equal(registerCount.summarize(data, settings), "Cash $113.78 · $0.47 over · next bank $113.78");
  assert.equal(registerCount.attention(data, settings), null);
  assert.match(registerCount.attention(data, { ...settings, alertCents: 10 })!, /\$0\.47 over/);
});

test("register count: by amount, and what counts as missing", () => {
  const settings = { ...registerCount.defaultSettings, countMode: "amount" as const };
  const data = registerCount.parseInput({ bill_20: "100", coin_25: "1.75", deposit: "abc" }, settings, {});
  assert.equal(data.totals.totalCashCents, 10175);
  const missing = registerCount.missingForCompletion(data, settings);
  assert.ok(missing.some((m) => /\$100 bills/.test(m)));
  assert.ok(missing.some((m) => /Check Deposit/.test(m)));
  assert.ok(!missing.some((m) => /\$20 bills/.test(m)));
});

test("register count: money parsing and settings", () => {
  assert.equal(parseMoney("$1,240.55"), 124055);
  assert.equal(parseMoney("12.5"), 1250);
  assert.equal(parseMoney(""), null);
  assert.ok(Number.isNaN(parseMoney("12.345")!));
  assert.equal(formatCents(-45), "-$0.45");
  assert.deepEqual(registerCount.parseSettings({}), { ok: true, value: registerCount.defaultSettings });
  assert.deepEqual(registerCount.parseSettings({ countMode: "amount", alertDollars: "10", carryStartingBank: "" }),
    { ok: true, value: { countMode: "amount", alertCents: 1000, carryStartingBank: false } });
  assert.equal(registerCount.parseSettings({ alertDollars: "lots" }).ok, false);
  assert.equal(findObjectType("register_count"), registerCount);
  assert.equal(findObjectType("nope"), null);
});

test("clock-in from the point of sale: matched by email, then phone; latest wins; local time", () => {
  const clock = (over: Record<string, string | null>) => ({ clockRef: "tc", personRef: "tm", personName: null, personEmail: null, personPhone: null, placeRef: "L1", startedAt: "2026-12-29T00:05:00Z", ...over });
  const clocks = [
    clock({ clockRef: "a", personEmail: "Maya@Example.com", startedAt: "2026-12-28T16:00:00Z" }),
    clock({ clockRef: "b", personEmail: "maya@example.com", startedAt: "2026-12-29T00:05:00Z" }),
    clock({ clockRef: "c", personPhone: "+1 (415) 555-0134" }),
    clock({ clockRef: "d", personEmail: "sam@example.com" })
  ];
  assert.equal(findClockFor({ email: "maya@example.com", phone: null }, clocks)?.clockRef, "b");
  assert.equal(findClockFor({ email: null, phone: "+14155550134" }, clocks)?.clockRef, "c");
  assert.equal(findClockFor({ email: "nobody@example.com", phone: "+15555550000" }, clocks), null);
  assert.equal(findClockFor({ email: null, phone: null }, clocks), null);
  // 00:05 UTC on Dec 29 is 4:05 PM on Dec 28 in Los Angeles.
  assert.deepEqual(localClockIn("2026-12-29T00:05:00Z", "America/Los_Angeles"), { businessDate: "2026-12-28", clockIn: "16:05" });
  assert.deepEqual(localClockIn("2026-12-29T00:05:00Z", "America/New_York"), { businessDate: "2026-12-28", clockIn: "19:05" });
});
