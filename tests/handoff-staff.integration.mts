// Handoff staff enrollment and sign-in against a real (local, throwaway) database.
//   HANDOFF_TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/handoff_test npm run test:handoff-setup-db
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";

import pg from "pg";

import { loadMigrations, runMigrations } from "../scripts/migrate-lib.mjs";
import { addShift, startRun } from "../packages/closeout-core/index.ts";
import {
  addStaff,
  claimInvite,
  createStaffCode,
  endStaffSession,
  listStaff,
  loadStaffSession,
  otherBusinesses,
  recentRuns,
  releaseInvite,
  removeStaff,
  signInWithStaffCode,
  signOutStaffPhones,
  staffCodesPerWindow,
  switchBusiness,
  updateStaff
} from "../packages/closeout-core/staff.ts";

const url = process.env.HANDOFF_TEST_DATABASE_URL;
const skip = url ? false : "HANDOFF_TEST_DATABASE_URL is not configured";
const businessA = "11111111-1111-4111-8111-111111111111";
const businessB = "22222222-2222-4222-8222-222222222222";
const secret = "test-secret";
const maya = { name: "Maya Lee", email: "Maya@Example.com", phone: "" };
const mayaEmail = "maya@example.com";

let pool: pg.Pool;
const query = (statement: string, values: unknown[]) => pool.query(statement, values);

before(async () => {
  if (!url) return;
  const parsed = new URL(url);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "local database only");
  assert.match(parsed.pathname.slice(1), /^handoff_test/, "database must be named handoff_test…");
  pool = new pg.Pool({ connectionString: url, max: 10 });
  const client = await pool.connect();
  await client.query("drop schema public cascade; create schema public;");
  const migrations = await loadMigrations(path.resolve(import.meta.dirname, "../db/migrations"));
  await runMigrations(client, { migrations, mode: "apply", log: () => {} });
  client.release();
});

after(async () => {
  await pool?.end();
});

beforeEach(async () => {
  if (!url) return;
  await pool.query("truncate public.handoff_staff, public.handoff_staff_codes, public.handoff_staff_code_limits, public.handoff_staff_sessions, public.handoff_runs, public.handoff_shifts cascade");
});

const allowAnotherCode = () => pool.query("update public.handoff_staff_code_limits set last_sent_at = now() - interval '1 minute'");
const wrongCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

async function signIn(destination = mayaEmail) {
  await allowAnotherCode();
  const challengeId = randomUUID();
  const created = await createStaffCode(query, { challengeId, destination, secret });
  assert.ok(created);
  const result = await signInWithStaffCode(query, { challengeId, destination, code: created.code, secret });
  assert.ok(result);
  return result.token;
}

test("enrolled person signs in with a code and stays signed in as themselves", { skip }, async () => {
  const id = await addStaff(query, businessA, maya);
  const session = await loadStaffSession(query, await signIn());
  assert.equal(session?.staffId, id);
  assert.equal(session?.customerId, businessA);
  assert.equal(session?.workerRef, `staff:${id}`);
  const [listed] = await listStaff(query, businessA);
  assert.equal(listed.signedInPhones, 1);
  assert.ok(listed.firstSignedInAt);
  // Neither the code nor the cookie is stored as is.
  const codes = await pool.query("select code_hash from public.handoff_staff_codes");
  assert.match(codes.rows[0].code_hash, /^[0-9a-f]{64}$/);
});

test("nobody gets a code for an address that isn't enrolled", { skip }, async () => {
  assert.equal(await createStaffCode(query, { challengeId: randomUUID(), destination: "stranger@example.com", secret }), null);
  assert.equal((await pool.query("select 1 from public.handoff_staff_code_limits")).rows.length, 0);
});

test("a code works once, only in the browser that asked, and only for that address", { skip }, async () => {
  await addStaff(query, businessA, maya);
  await addStaff(query, businessA, { name: "Sam", email: "sam@example.com", phone: "" });
  const challengeId = randomUUID();
  const { code } = (await createStaffCode(query, { challengeId, destination: mayaEmail, secret }))!;
  assert.equal(await signInWithStaffCode(query, { challengeId: randomUUID(), destination: mayaEmail, code, secret }), null);
  assert.equal(await signInWithStaffCode(query, { challengeId, destination: "sam@example.com", code, secret }), null);
  assert.ok(await signInWithStaffCode(query, { challengeId, destination: mayaEmail, code: `${code.slice(0, 3)} ${code.slice(3)}`, secret }));
  assert.equal(await signInWithStaffCode(query, { challengeId, destination: mayaEmail, code, secret }), null);
});

test("the same code sent twice at once signs in only one phone", { skip }, async () => {
  await addStaff(query, businessA, maya);
  const challengeId = randomUUID();
  const { code } = (await createStaffCode(query, { challengeId, destination: mayaEmail, secret }))!;
  const results = await Promise.all(Array.from({ length: 5 }, () => signInWithStaffCode(query, { challengeId, destination: mayaEmail, code, secret })));
  assert.equal(results.filter(Boolean).length, 1);
});

test("five wrong tries end a code, even when the guesses arrive together", { skip }, async () => {
  await addStaff(query, businessA, maya);
  const challengeId = randomUUID();
  const { code } = (await createStaffCode(query, { challengeId, destination: mayaEmail, secret }))!;
  await Promise.all(Array.from({ length: 12 }, () => signInWithStaffCode(query, { challengeId, destination: mayaEmail, code: wrongCode(code), secret })));
  assert.equal((await pool.query("select attempts from public.handoff_staff_codes")).rows[0].attempts, 5);
  assert.equal(await signInWithStaffCode(query, { challengeId, destination: mayaEmail, code, secret }), null);
});

test("an expired code and a replaced code don't work", { skip }, async () => {
  await addStaff(query, businessA, maya);
  const challengeId = randomUUID();
  const first = (await createStaffCode(query, { challengeId, destination: mayaEmail, secret }))!;
  await allowAnotherCode();
  const second = (await createStaffCode(query, { challengeId, destination: mayaEmail, secret }))!;
  if (first.code !== second.code) assert.equal(await signInWithStaffCode(query, { challengeId, destination: mayaEmail, code: first.code, secret }), null);
  await pool.query("update public.handoff_staff_codes set expires_at = now() - interval '1 second'");
  assert.equal(await signInWithStaffCode(query, { challengeId, destination: mayaEmail, code: second.code, secret }), null);
});

test("codes are limited per address: 30 seconds apart, and a cap per window", { skip }, async () => {
  await addStaff(query, businessA, maya);
  const ask = () => createStaffCode(query, { challengeId: randomUUID(), destination: mayaEmail, secret });
  const together = await Promise.all(Array.from({ length: 6 }, ask));
  assert.equal(together.filter(Boolean).length, 1);
  for (let sent = 1; sent < staffCodesPerWindow; sent += 1) {
    await allowAnotherCode();
    assert.ok(await ask(), `code ${sent + 1}`);
  }
  await allowAnotherCode();
  assert.equal(await ask(), null);
  await pool.query("update public.handoff_staff_code_limits set window_started_at = now() - interval '7 hours', last_sent_at = now() - interval '7 hours'");
  assert.ok(await ask());
});

test("removing someone, signing out their phones, or changing their email ends access at once", { skip }, async () => {
  const id = await addStaff(query, businessA, maya);
  let token = await signIn();
  await signOutStaffPhones(query, businessA, id);
  assert.equal(await loadStaffSession(query, token), null);

  token = await signIn();
  await updateStaff(query, businessA, id, { name: "Maya L", email: mayaEmail, phone: "503 555 0123" });
  assert.equal((await loadStaffSession(query, token))?.name, "Maya L"); // same email: still in
  await updateStaff(query, businessA, id, { name: "Maya L", email: "new@example.com", phone: "" });
  assert.equal(await loadStaffSession(query, token), null);
  await updateStaff(query, businessA, id, { name: "Maya L", email: mayaEmail, phone: "" });
  assert.equal(await loadStaffSession(query, token), null); // doesn't come back

  token = await signIn();
  await removeStaff(query, businessA, id);
  assert.equal(await loadStaffSession(query, token), null);
  await allowAnotherCode();
  assert.equal(await createStaffCode(query, { challengeId: randomUUID(), destination: mayaEmail, secret }), null);
  assert.ok(await addStaff(query, businessA, maya)); // can be enrolled again
});

test("signing out and long idle time both end the session", { skip }, async () => {
  await addStaff(query, businessA, maya);
  let token = await signIn();
  await endStaffSession(query, token);
  assert.equal(await loadStaffSession(query, token), null);
  token = await signIn();
  await pool.query("update public.handoff_staff_sessions set last_seen_at = now() - interval '170 days'");
  assert.ok(await loadStaffSession(query, token));
  await pool.query("update public.handoff_staff_sessions set last_seen_at = now() - interval '181 days'");
  assert.equal(await loadStaffSession(query, token), null);
  assert.equal(await loadStaffSession(query, "nonsense"), null);
});

test("one business can't see or change another's staff", { skip }, async () => {
  const id = await addStaff(query, businessA, maya);
  const token = await signIn();
  assert.deepEqual(await listStaff(query, businessB), []);
  await assert.rejects(updateStaff(query, businessB, id, maya), /no longer on your team/);
  await assert.rejects(removeStaff(query, businessB, id), /no longer on your team/);
  await assert.rejects(claimInvite(query, businessB, id));
  await signOutStaffPhones(query, businessB, id);
  assert.ok(await loadStaffSession(query, token));
});

test("the same address can't be enrolled twice at one business", { skip }, async () => {
  await addStaff(query, businessA, maya);
  await assert.rejects(addStaff(query, businessA, { ...maya, name: "Other" }), /already uses/);
  await assert.rejects(addStaff(query, businessA, { name: "X", email: "", phone: "" }), /Enter an email/);
});

test("someone at two businesses can switch, but only between their own", { skip }, async () => {
  const atA = await addStaff(query, businessA, maya);
  const sam = await addStaff(query, businessA, { name: "Sam", email: "sam@example.com", phone: "" });
  const atB = await addStaff(query, businessB, maya);
  const token = await signIn();
  const session = (await loadStaffSession(query, token))!;
  assert.equal(session.staffId, atB);
  assert.deepEqual((await otherBusinesses(query, session)).map((b) => b.staffId), [atA]);
  await assert.rejects(switchBusiness(query, session, sam), /not on that team/);
  await switchBusiness(query, session, atA);
  assert.equal((await loadStaffSession(query, token))?.customerId, businessA);
});

test("sign-up emails go out at most once a minute, and a failed one can be retried", { skip }, async () => {
  const id = await addStaff(query, businessA, maya);
  assert.equal((await claimInvite(query, businessA, id)).email, mayaEmail);
  await assert.rejects(claimInvite(query, businessA, id), /just sent/);
  await releaseInvite(query, businessA, id);
  assert.ok(await claimInvite(query, businessA, id));
});

test("staff only see their own recent checklists", { skip }, async () => {
  await addStaff(query, businessA, maya);
  await addShift(query, businessA, { name: "Opening", startsAt: "06:00", endsAt: "12:00" });
  const session = (await loadStaffSession(query, await signIn()))!;
  const start = (workerRef: string) => startRun(query, businessA, { workerRef, workerName: "x", clockIn: "06:05", businessDate: "2026-12-17" });
  const mine = await start(session.workerRef);
  await start("staff:someone-else");
  assert.deepEqual((await recentRuns(query, session, "2026-12-18")).map((run) => run.id), [mine.runId]);
  assert.deepEqual(await recentRuns(query, session, "2026-12-20"), []);
});
