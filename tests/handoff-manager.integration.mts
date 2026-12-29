import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";

import pg from "pg";

import { loadMigrations, runMigrations } from "../scripts/migrate-lib.mjs";
import {
  addItem, addSection, addShift, cashLines, deleteShift, loadManagerDay, moneyFields,
  removeItem, setItemObject, setItemStatus, startRun, submitObject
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
  assert.equal(parsed.search, "");
  assert.match(parsed.pathname, /^\/handoff_test\w*$/);
  client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("drop schema public cascade; create schema public;");
  const migrations = await loadMigrations(path.resolve(import.meta.dirname, "../db/migrations"));
  await runMigrations(client, { migrations, mode: "apply", log: () => {} });
});

after(async () => {
  await client?.end();
});

const day = "2026-12-28";
const shift = { name: "Closing", startsAt: "15:00", endsAt: "22:00" };
const count = Object.fromEntries([...cashLines, ...moneyFields].map(({ key }) => [key, "0"]));

async function setup(owner: string) {
  const id = await addShift(query, owner, shift);
  const section = await addSection(query, owner, id, { name: "Close", opensAt: null });
  const task = await addItem(query, owner, section, { title: "Restock", kind: "task", weekdays: null });
  const form = await addItem(query, owner, section, { title: "Till", kind: "task", weekdays: null });
  await setItemObject(query, owner, form, "register_count", { alertDollars: "2" });
  return { task, form };
}

function start(owner: string, name: string, businessDate = day) {
  return startRun(query, owner, { workerName: name, workerRef: "preview-" + name, clockIn: "16:00", businessDate });
}

test("each business sees only its own day, notes and counts, including after midnight", { skip }, async () => {
  for (const [owner, name, credit] of [[businessA, "Maya", "1"], [businessB, "Kai", "3"]]) {
    const { task, form } = await setup(owner);
    const { runId } = await start(owner, name);
    await setItemStatus(query, owner, runId, task, "not_done", name + " needs cups");
    await submitObject(query, owner, runId, form, { ...count, credit });
    await query("update handoff_runs set finished_at = '2026-12-29T09:30:00Z' where id = $1 and customer_id = $2", [runId, owner]);
    await start(owner, "Tomorrow", "2026-12-29");
  }
  for (const [owner, name, amount] of [[businessA, "Maya", "$1.00"], [businessB, "Kai", "$3.00"]]) {
    const { runs, notes, forms } = await loadManagerDay(query, owner, day);
    assert.deepEqual(runs.map((r) => [r.workerName, r.preview, r.finishedAt?.toISOString()]), [[name, true, "2026-12-29T09:30:00.000Z"]]);
    assert.deepEqual(notes.map((n) => [n.workerName, n.shiftName, n.title, n.note]), [[name, "Closing", "Restock", name + " needs cups"]]);
    assert.deepEqual(forms.map((f) => [f.workerName, f.summary]), [[name, `Cash $0.00 · ${amount} over · next bank $0.00`]]);
  }
});

test("counts use the saved alert setting, notes sort newest first and archived items remain", { skip }, async () => {
  const owner = "33333333-3333-4333-8333-333333333333";
  const { task, form } = await setup(owner);
  for (const [name, credit, sales] of [["Dee", "", ""], ["Ben", "3", "0"], ["Cam", "0", "4"], ["Ana", "2", "0"]]) {
    const { runId } = await start(owner, name);
    if (credit) await submitObject(query, owner, runId, form, { ...count, credit, register_sales: sales });
    await setItemStatus(query, owner, runId, task, "not_done", "Need lids");
    await query("update handoff_run_items set updated_at = $1 where run_id = $2 and item_id = $3",
      [day + "T1" + "ABCD".indexOf(name[0]) + ":00:00Z", runId, task]);
  }
  assert.equal(await removeItem(query, owner, task), "archived");
  const { runs, forms, notes } = await loadManagerDay(query, owner, day);
  assert.equal(runs[0].items[0].title, "Restock");
  assert.deepEqual(notes.map((n) => n.workerName), ["Dee", "Cam", "Ben", "Ana"]);
  assert.deepEqual(forms.map((f) => [f.workerName, f.attention]), [
    ["Ana", null], ["Ben", "Register $3.00 over (flag set at $2.00)."],
    ["Cam", "Register $4.00 short (flag set at $2.00)."], ["Dee", null]
  ]);
  assert.equal(forms[3].summary, "Not counted yet");
});

test("an empty run keeps its saved name after its shift is deleted and sorts last", { skip }, async () => {
  const owner = "44444444-4444-4444-8444-444444444444";
  const id = await addShift(query, owner, { name: "Opening", startsAt: "06:00", endsAt: "11:00" });
  await startRun(query, owner, { workerName: "", workerRef: "tm-a", clockIn: "07:00", businessDate: day });
  await addShift(query, owner, shift);
  await start(owner, "Zoe");
  await deleteShift(query, owner, id);
  const { runs, forms, notes } = await loadManagerDay(query, owner, day);
  assert.deepEqual(runs.map((r) => [r.workerName, r.shiftName, r.items]), [["Zoe", "Closing", []], ["Someone", "Opening", []]]);
  assert.deepEqual(forms, []);
  assert.deepEqual(notes, []);
});
