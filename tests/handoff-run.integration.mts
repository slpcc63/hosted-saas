// Handoff staff checklists against a real (local, throwaway) database.
//   HANDOFF_TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/handoff_test npm run test:handoff-setup-db
import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";

import pg from "pg";

import { loadMigrations, runMigrations } from "../scripts/migrate-lib.mjs";
import {
  addItem,
  addSection,
  addShift,
  loadRun,
  notesForNextPerson,
  runProgress,
  setItemStatus,
  startRun,
  SetupError
} from "../packages/closeout-core/index.ts";

const url = process.env.HANDOFF_TEST_DATABASE_URL;
const skip = url ? false : "HANDOFF_TEST_DATABASE_URL is not configured";
const businessA = "11111111-1111-4111-8111-111111111111";
const businessB = "22222222-2222-4222-8222-222222222222";

let client: pg.Client;
const query = (statement: string, values: unknown[]) => client.query(statement, values);
const ids: Record<string, string> = {};

before(async () => {
  if (!url) return;
  const parsed = new URL(url);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "local database only");
  assert.match(parsed.pathname.slice(1), /^handoff_test/, "database must be named handoff_test…");
  client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("drop schema public cascade; create schema public;");
  const migrations = await loadMigrations(path.resolve(import.meta.dirname, "../db/migrations"));
  await runMigrations(client, { migrations, mode: "apply", log: () => {} });
});

after(async () => {
  await client?.end();
});

// Opening 06:00–12:00 and Closing 15:00–22:00. Closing has two timed parts plus an "any time" part.
beforeEach(async () => {
  if (!url) return;
  await client.query("truncate public.handoff_run_items, public.handoff_runs, public.handoff_items, public.handoff_sections, public.handoff_shifts cascade");
  ids.opening = await addShift(query, businessA, { name: "Opening", startsAt: "06:00", endsAt: "12:00" });
  ids.closing = await addShift(query, businessA, { name: "Closing", startsAt: "15:00", endsAt: "22:00" });
  const openSection = await addSection(query, businessA, ids.opening, { name: "Open", opensAt: "06:00" });
  ids.openItem = await addItem(query, businessA, openSection, { title: "Turn on espresso machine", kind: "task", weekdays: null });
  ids.anytime = await addSection(query, businessA, ids.closing, { name: "Throughout", opensAt: null });
  ids.pre = await addSection(query, businessA, ids.closing, { name: "Pre-close", opensAt: "18:00" });
  ids.final = await addSection(query, businessA, ids.closing, { name: "Final close", opensAt: "21:00" });
  await addItem(query, businessA, ids.anytime, { title: "Keep counters clean", kind: "guidance", weekdays: null });
  ids.restock = await addItem(query, businessA, ids.pre, { title: "Restock cups", kind: "task", weekdays: null });
  ids.alley = await addItem(query, businessA, ids.pre, { title: "Sweep alley", kind: "task", weekdays: [4] }); // Thursdays
  ids.register = await addItem(query, businessA, ids.final, { title: "Count register", kind: "task", weekdays: null });
});

const maya = { workerRef: "tm-maya", workerName: "Maya", businessDate: "2026-12-17", clockIn: "14:55" }; // a Thursday
const sam = { workerRef: "tm-sam", workerName: "Sam", businessDate: "2026-12-18", clockIn: "05:50" }; // a Friday

test("clock-in picks the shift and today's items; reminders are shown, not checked", { skip }, async () => {
  const { runId, matchedBy } = await startRun(query, businessA, maya);
  assert.equal(matchedBy, "nearest"); // 14:55 is just before Closing
  const run = (await loadRun(query, businessA, runId))!;
  assert.equal(run.shiftName, "Closing");
  assert.deepEqual(run.sections.map((s) => [s.name, s.items.map((i) => i.title), s.reminders]), [
    ["Throughout", [], ["Keep counters clean"]],
    ["Pre-close", ["Restock cups", "Sweep alley"], []],
    ["Final close", ["Count register"], []]
  ]);
  assert.deepEqual(runProgress(run), { finished: 0, total: 3, allFinished: false });

  // Friday: the Thursday-only item isn't on the list.
  const friday = (await loadRun(query, businessA, (await startRun(query, businessA, { ...maya, businessDate: "2026-12-18" })).runId))!;
  assert.deepEqual(friday.sections.flatMap((s) => s.items.map((i) => i.title)), ["Restock cups", "Count register"]);
});

test("opening the checklist again returns the same one; switching shifts is allowed", { skip }, async () => {
  const first = await startRun(query, businessA, maya);
  const again = await startRun(query, businessA, { ...maya, clockIn: "15:30" });
  assert.equal(again.runId, first.runId);
  const switched = await startRun(query, businessA, maya, ids.opening);
  assert.notEqual(switched.runId, first.runId);
  assert.equal(switched.matchedBy, "chosen");
  assert.equal((await loadRun(query, businessA, switched.runId))!.shiftName, "Opening");
});

test("checking items off finishes the checklist; a note counts, an empty note doesn't", { skip }, async () => {
  const { runId } = await startRun(query, businessA, maya);
  await setItemStatus(query, businessA, runId, ids.restock, "done");
  await setItemStatus(query, businessA, runId, ids.register, "done");
  await assert.rejects(setItemStatus(query, businessA, runId, ids.alley, "not_done", "  "), /short note/);
  let run = (await loadRun(query, businessA, runId))!;
  assert.equal(run.status, "open");
  await setItemStatus(query, businessA, runId, ids.alley, "not_done", "Raining hard, left for the morning");
  run = (await loadRun(query, businessA, runId))!;
  assert.equal(run.status, "complete");
  assert.ok(run.finishedAt);
  assert.deepEqual(runProgress(run), { finished: 3, total: 3, allFinished: true });
  // Un-checking reopens it.
  await setItemStatus(query, businessA, runId, ids.register, "open");
  run = (await loadRun(query, businessA, runId))!;
  assert.equal(run.status, "open");
  assert.equal(run.finishedAt, null);
});

test("the next person sees notes from others in the last 24 hours, never their own", { skip }, async () => {
  const { runId } = await startRun(query, businessA, maya);
  await setItemStatus(query, businessA, runId, ids.alley, "not_done", "Raining hard, left for the morning");
  const samRun = await startRun(query, businessA, sam);
  const notes = await notesForNextPerson(query, businessA, samRun.runId);
  assert.deepEqual(notes.map((n) => [n.title, n.note, n.workerName, n.shiftName]), [["Sweep alley", "Raining hard, left for the morning", "Maya", "Closing"]]);
  assert.deepEqual(await notesForNextPerson(query, businessA, runId), []); // Maya's own
  const tomorrow = new Date(Date.now() + 25 * 3600 * 1000);
  assert.deepEqual(await notesForNextPerson(query, businessA, samRun.runId, tomorrow), []);
  assert.deepEqual(await notesForNextPerson(query, businessB, null), []); // other business
});

test("one business can't read or change another's checklist", { skip }, async () => {
  const { runId } = await startRun(query, businessA, maya);
  assert.equal(await loadRun(query, businessB, runId), null);
  await assert.rejects(setItemStatus(query, businessB, runId, ids.restock, "done"), /no longer exists/);
  await assert.rejects(startRun(query, businessB, maya), /No shifts are set up/);
  await assert.rejects(startRun(query, businessA, maya, "00000000-0000-4000-8000-000000000000"), (e: unknown) => e instanceof SetupError);
});

test("an item that isn't on this checklist can't be changed through it", { skip }, async () => {
  const { runId } = await startRun(query, businessA, maya);
  await assert.rejects(setItemStatus(query, businessA, runId, ids.openItem, "done"), /isn't on this checklist/);
});
