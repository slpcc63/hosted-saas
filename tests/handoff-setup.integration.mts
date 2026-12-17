// Handoff checklist setup against a real (local, throwaway) database.
//   HANDOFF_TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/handoff_test npm run test:handoff-setup-db
// The database is wiped and rebuilt from db/migrations on every run, so it must be named handoff_test*.
import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";

import pg from "pg";

import { loadMigrations, runMigrations } from "../scripts/migrate-lib.mjs";
import {
  addItem,
  addSection,
  addShift,
  coffeeShopExample,
  deleteSection,
  deleteShift,
  loadExample,
  loadSetup,
  moveItem,
  moveSection,
  removeItem,
  SetupError,
  updateItem,
  updateShift
} from "../packages/closeout-core/index.ts";

const url = process.env.HANDOFF_TEST_DATABASE_URL;
const skip = url ? false : "HANDOFF_TEST_DATABASE_URL is not configured";

const businessA = "11111111-1111-4111-8111-111111111111";
const businessB = "22222222-2222-4222-8222-222222222222";

let client: pg.Client;
const query = (statement: string, values: unknown[]) => client.query(statement, values);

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

async function reset() {
  await client.query("truncate public.handoff_run_items, public.handoff_runs, public.handoff_items, public.handoff_sections, public.handoff_shifts cascade");
}

test("shifts: up to three, no overlaps, friendly errors", { skip }, async () => {
  await reset();
  await addShift(query, businessA, { name: "Opening", startsAt: "06:00", endsAt: "12:00" });
  await addShift(query, businessA, { name: "Mid", startsAt: "12:00", endsAt: "17:00" });
  await assert.rejects(
    addShift(query, businessA, { name: "Overlap", startsAt: "16:00", endsAt: "20:00" }),
    (error: unknown) => error instanceof SetupError && /overlap/.test(error.message)
  );
  await addShift(query, businessA, { name: "Closing", startsAt: "17:00", endsAt: "22:00" });
  await assert.rejects(
    addShift(query, businessA, { name: "Fourth", startsAt: "22:00", endsAt: "23:00" }),
    /up to 3 shifts/
  );
  await assert.rejects(addShift(query, businessB, { name: " ", startsAt: "06:00", endsAt: "07:00" }), /name/);
  await assert.rejects(addShift(query, businessB, { name: "X", startsAt: "6am", endsAt: "07:00" }), /like 09:30/);

  const setup = await loadSetup(query, businessA);
  assert.deepEqual(setup.map((s) => [s.position, s.name, s.startsAt, s.endsAt]), [
    [1, "Opening", "06:00", "12:00"],
    [2, "Mid", "12:00", "17:00"],
    [3, "Closing", "17:00", "22:00"]
  ]);

  // Editing re-checks overlaps against the other shifts.
  await assert.rejects(updateShift(query, businessA, setup[1].id, { name: "Mid", startsAt: "11:00", endsAt: "17:00" }), /overlap/);
  await updateShift(query, businessA, setup[1].id, { name: "Afternoon", startsAt: "12:00", endsAt: "16:30" });
  // Deleting frees its slot for a new shift.
  await deleteShift(query, businessA, setup[0].id);
  await addShift(query, businessA, { name: "Early", startsAt: "05:00", endsAt: "11:00" });
  assert.deepEqual((await loadSetup(query, businessA)).map((s) => [s.position, s.name]), [[1, "Early"], [2, "Afternoon"], [3, "Closing"]]);
});

test("sections and items: add, edit, reorder, remove", { skip }, async () => {
  await reset();
  const shiftId = await addShift(query, businessA, { name: "Closing", startsAt: "15:00", endsAt: "22:00" });
  const late = await addSection(query, businessA, shiftId, { name: "Final close", opensAt: "21:00" });
  const early = await addSection(query, businessA, shiftId, { name: "Pre-close", opensAt: "18:00" });
  const anytime = await addSection(query, businessA, shiftId, { name: "Throughout", opensAt: "" });
  const a = await addItem(query, businessA, late, { title: "Count register", kind: "task", weekdays: null });
  const b = await addItem(query, businessA, late, { title: "Sweep alley", kind: "task", weekdays: [4] });
  await addItem(query, businessA, anytime, { title: "Keep counters clean", kind: "guidance", weekdays: [0, 1, 2, 3, 4, 5, 6] });
  await assert.rejects(addItem(query, businessA, late, { title: "x", kind: "task", weekdays: [7] }), /Sunday to Saturday/);
  await assert.rejects(addItem(query, businessA, late, { title: "  ", kind: "task", weekdays: null }), /needs doing/);

  let setup = await loadSetup(query, businessA);
  // Sections come out in the order they were added until the owner moves them.
  assert.deepEqual(setup[0].sections.map((s) => s.name), ["Final close", "Pre-close", "Throughout"]);
  await moveSection(query, businessA, anytime, "up");
  await moveSection(query, businessA, anytime, "up");
  await moveSection(query, businessA, anytime, "up"); // already first: no change
  await moveSection(query, businessA, late, "down");
  setup = await loadSetup(query, businessA);
  assert.deepEqual(setup[0].sections.map((s) => s.name), ["Throughout", "Pre-close", "Final close"]);
  assert.equal(setup[0].sections[0].opensAt, null);
  // All seven days is stored as "every day".
  assert.equal(setup[0].sections[0].items[0].weekdays, null);
  assert.deepEqual(setup[0].sections[2].items.map((i) => [i.title, i.weekdays]), [["Count register", null], ["Sweep alley", [4]]]);

  await moveItem(query, businessA, b, "up");
  await updateItem(query, businessA, a, { title: "Count the register", kind: "task", weekdays: [1, 2] });
  setup = await loadSetup(query, businessA);
  assert.deepEqual(setup[0].sections[2].items.map((i) => [i.title, i.weekdays]), [["Sweep alley", [4]], ["Count the register", [1, 2]]]);

  assert.equal(await removeItem(query, businessA, b), "deleted");
  await deleteSection(query, businessA, early);
  setup = await loadSetup(query, businessA);
  assert.deepEqual(setup[0].sections.map((s) => s.name), ["Throughout", "Final close"]);
  assert.deepEqual(setup[0].sections[1].items.map((i) => i.title), ["Count the register"]);
});

test("one business can never see or change another's setup", { skip }, async () => {
  await reset();
  const shiftId = await addShift(query, businessA, { name: "Closing", startsAt: "15:00", endsAt: "22:00" });
  const sectionId = await addSection(query, businessA, shiftId, { name: "Final close", opensAt: "21:00" });
  const itemId = await addItem(query, businessA, sectionId, { title: "Count register", kind: "task", weekdays: null });

  assert.deepEqual(await loadSetup(query, businessB), []);
  await assert.rejects(updateShift(query, businessB, shiftId, { name: "Hacked", startsAt: "01:00", endsAt: "02:00" }), /no longer exists/);
  await assert.rejects(addSection(query, businessB, shiftId, { name: "Hacked", opensAt: null }), /no longer exists/);
  await assert.rejects(addItem(query, businessB, sectionId, { title: "Hacked", kind: "task", weekdays: null }), /no longer exists/);
  await assert.rejects(updateItem(query, businessB, itemId, { title: "Hacked", kind: "task", weekdays: null }), /no longer exists/);
  await assert.rejects(removeItem(query, businessB, itemId), /no longer exists/);
  await assert.rejects(deleteSection(query, businessB, sectionId), /no longer exists/);
  await assert.rejects(moveSection(query, businessB, sectionId, "up"), /no longer exists/);
  await assert.rejects(moveItem(query, businessB, itemId, "up"), /no longer exists/);
  await deleteShift(query, businessB, shiftId); // silently does nothing for another business

  const setup = await loadSetup(query, businessA);
  assert.equal(setup[0].name, "Closing");
  assert.deepEqual(setup[0].sections[0].items.map((i) => i.title), ["Count register"]);
});

test("items used on a past checklist are hidden, not deleted, and keep their shift", { skip }, async () => {
  await reset();
  const shiftId = await addShift(query, businessA, { name: "Closing", startsAt: "15:00", endsAt: "22:00" });
  const sectionId = await addSection(query, businessA, shiftId, { name: "Final close", opensAt: "21:00" });
  const itemId = await addItem(query, businessA, sectionId, { title: "Count register", kind: "task", weekdays: null });
  const run = await client.query(
    `insert into public.handoff_runs (customer_id, shift_id, shift_name, worker_ref, business_date)
     values ($1, $2, 'Closing', 'w1', '2026-12-17') returning id`,
    [businessA, shiftId]
  );
  await client.query(`insert into public.handoff_run_items (run_id, item_id, title, status) values ($1, $2, 'Count register', 'done')`, [run.rows[0].id, itemId]);

  await assert.rejects(deleteShift(query, businessA, shiftId), /past checklists/);
  await assert.rejects(deleteSection(query, businessA, sectionId), /past checklists/);
  assert.equal(await removeItem(query, businessA, itemId), "archived");
  assert.deepEqual((await loadSetup(query, businessA))[0].sections[0].items, []);
  const kept = await client.query(`select title from public.handoff_run_items`);
  assert.deepEqual(kept.rows, [{ title: "Count register" }]);
});

test("the coffee-shop example loads in one go, only into an empty setup", { skip }, async () => {
  await reset();
  await loadExample(query, businessA, coffeeShopExample);
  const setup = await loadSetup(query, businessA);
  assert.equal(setup.length, 1);
  assert.equal(setup[0].name, "Day shift");
  const items = setup[0].sections.flatMap((s) => s.items);
  const expected = coffeeShopExample.sections.flatMap((s) => s.items);
  assert.equal(items.length, expected.length);
  assert.deepEqual(
    setup[0].sections.map((s) => [s.name, s.opensAt, s.items.length]),
    coffeeShopExample.sections.map((s) => [s.name, s.opensAt, s.items.length])
  );
  assert.deepEqual(items.map((i) => [i.title, i.kind, i.weekdays]), expected.map((i) => [i.title, i.kind, i.weekdays]));
  await assert.rejects(loadExample(query, businessA, coffeeShopExample), /before any shifts/);
});
