// Handoff staff: the manager's list of people, their sign-in codes, and their signed-in phones.
// Like setup-store.ts it takes a `query` function. Everything a manager does is scoped by customer_id;
// everything a staff member does is scoped by their session.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { SetupError, type Query } from "./setup-store.ts";
import { isLocalTime, minutesForward, toMinutes } from "./time.ts";
import type { LocalTime } from "./model.ts";

export const staffCodeMinutes = 10;
export const staffCodeMaxAttempts = 5;
export const staffCodeResendSeconds = 30;
// At most this many codes to one address per window, so 40 guesses in 6 hours at the very most.
export const staffCodeWindowHours = 6;
export const staffCodesPerWindow = 8;
// A phone stays signed in until it goes unused for this long.
export const staffSessionIdleDays = 180;
export const maxStaffPerBusiness = 200;

export type Destination = { channel: "email" | "text"; address: string };

export type StaffMember = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  invitedAt: string | null;
  firstSignedInAt: string | null;
  signedInPhones: number;
};

export type StaffSession = {
  sessionId: string;
  staffId: string;
  customerId: string;
  name: string;
  businessName: string | null;
  // The id this person's checklists are saved under.
  workerRef: string;
};

const emailPattern = /^[^\s@<>,;:"'()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && emailPattern.test(email) ? email : null;
}

// US numbers however people type them, or any number already written with "+" and a country code.
export function normalizePhone(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  if (/^[2-9]\d{9}$/.test(digits)) return `+1${digits}`;
  return /^1[2-9]\d{9}$/.test(digits) ? `+${digits}` : null;
}

export function describePhone(phone: string): string {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return us ? `(${us[1]}) ${us[2]}-${us[3]}` : phone;
}

// What someone typed on the sign-in page. Phone numbers only count once texting is switched on.
export function parseDestination(value: string, textsLive: boolean): Destination | null {
  const email = normalizeEmail(value);
  if (email) return { channel: "email", address: email };
  const phone = textsLive ? normalizePhone(value) : null;
  return phone ? { channel: "text", address: phone } : null;
}

// Which day a clock-in belongs to when someone types only the time: normally today, but yesterday when the
// time is well ahead of now (clocked in at 22:00, opening the checklist at 01:00).
export function businessDateForClockIn(clockIn: LocalTime, now: { date: string; time: LocalTime }): string {
  if (!isLocalTime(clockIn)) throw new SetupError("Enter the time you clocked in, like 9:30 AM.");
  const later = toMinutes(clockIn) > toMinutes(now.time);
  if (!later || minutesForward(toMinutes(now.time), toMinutes(clockIn)) <= 60) return now.date;
  const [year, month, day] = now.date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

/* ---------- The manager's list ---------- */

type StaffInput = { name: string; email: string; phone: string };

function cleanStaff(input: StaffInput) {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) throw new SetupError("Enter the person's name.");
  if (name.length > 80) throw new SetupError("Keep the name under 80 characters.");
  const email = input.email.trim() ? normalizeEmail(input.email) : null;
  if (input.email.trim() && !email) throw new SetupError("That email address doesn't look right.");
  const phone = input.phone.trim() ? normalizePhone(input.phone) : null;
  if (input.phone.trim() && !phone) throw new SetupError("That mobile number doesn't look right. Use 10 digits, like 503 555 0123.");
  if (!email && !phone) throw new SetupError("Enter an email address so they can sign in.");
  return { name, email, phone };
}

function explainDuplicate(error: unknown): never {
  if ((error as { code?: string })?.code === "23505") {
    throw new SetupError("Someone on your team list already uses that email or mobile number.");
  }
  throw error;
}

export async function listStaff(query: Query, customerId: string): Promise<StaffMember[]> {
  const result = await query(
    `select st.id, st.name, st.email, st.phone, st.invited_at, st.first_signed_in_at,
            (select count(*)::int from public.handoff_staff_sessions s
             where s.staff_id = st.id and s.revoked_at is null
               and s.verified_destination in (st.email, st.phone)
               and s.last_seen_at > now() - make_interval(days => $2)) as phones
     from public.handoff_staff st
     where st.customer_id = $1 and st.removed_at is null
     order by lower(st.name), st.created_at`,
    [customerId, staffSessionIdleDays]
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    invitedAt: row.invited_at ? new Date(row.invited_at).toISOString() : null,
    firstSignedInAt: row.first_signed_in_at ? new Date(row.first_signed_in_at).toISOString() : null,
    signedInPhones: row.phones
  }));
}

export async function addStaff(query: Query, customerId: string, input: StaffInput): Promise<string> {
  const { name, email, phone } = cleanStaff(input);
  const count = await query(`select count(*)::int as n from public.handoff_staff where customer_id = $1 and removed_at is null`, [customerId]);
  if (count.rows[0].n >= maxStaffPerBusiness) throw new SetupError(`A business can have up to ${maxStaffPerBusiness} people on Handoff.`);
  try {
    const result = await query(
      `insert into public.handoff_staff (customer_id, name, email, phone) values ($1, $2, $3, $4) returning id`,
      [customerId, name, email, phone]
    );
    return result.rows[0].id;
  } catch (error) {
    return explainDuplicate(error);
  }
}

export async function updateStaff(query: Query, customerId: string, staffId: string, input: StaffInput): Promise<void> {
  const { name, email, phone } = cleanStaff(input);
  try {
    const result = await query(
      `update public.handoff_staff set name = $3, email = $4, phone = $5, updated_at = now()
       where id = $2 and customer_id = $1 and removed_at is null returning 1`,
      [customerId, staffId, name, email, phone]
    );
    if (!result.rows.length) throw new SetupError("That person is no longer on your team list.");
  } catch (error) {
    explainDuplicate(error);
  }
  // A phone signed in through an address they no longer have is signed out for good, so putting the old
  // address back later doesn't quietly sign it in again.
  await query(
    `update public.handoff_staff_sessions s set revoked_at = now()
     from public.handoff_staff st
     where st.id = s.staff_id and st.id = $2 and st.customer_id = $1 and s.revoked_at is null
       and (s.verified_destination in (st.email, st.phone)) is not true`,
    [customerId, staffId]
  );
}

export async function signOutStaffPhones(query: Query, customerId: string, staffId: string): Promise<void> {
  await query(
    `update public.handoff_staff_sessions s set revoked_at = now()
     from public.handoff_staff st
     where st.id = s.staff_id and st.id = $2 and st.customer_id = $1 and s.revoked_at is null`,
    [customerId, staffId]
  );
}

// Ends access straight away; their past checklists stay.
export async function removeStaff(query: Query, customerId: string, staffId: string): Promise<void> {
  const result = await query(
    `update public.handoff_staff set removed_at = now(), updated_at = now()
     where id = $2 and customer_id = $1 and removed_at is null returning 1`,
    [customerId, staffId]
  );
  if (!result.rows.length) throw new SetupError("That person is no longer on your team list.");
  await signOutStaffPhones(query, customerId, staffId);
}

// Claims the right to send one sign-up email (at most one a minute per person). Returns who it goes to.
export async function claimInvite(query: Query, customerId: string, staffId: string): Promise<{ name: string; email: string }> {
  const result = await query(
    `update public.handoff_staff set invited_at = now(), updated_at = now()
     where id = $2 and customer_id = $1 and removed_at is null and email is not null
       and (invited_at is null or invited_at < now() - interval '1 minute')
     returning name, email`,
    [customerId, staffId]
  );
  if (!result.rows.length) throw new SetupError("The sign-up email was just sent, or this person has no email address. Wait a minute and try again.");
  return result.rows[0];
}

// The email didn't go out: show "not sent yet" again and let the manager retry straight away.
export async function releaseInvite(query: Query, customerId: string, staffId: string): Promise<void> {
  await query(`update public.handoff_staff set invited_at = null where id = $2 and customer_id = $1`, [customerId, staffId]);
}

/* ---------- Signing in ---------- */

const hashCode = (secret: string, challengeId: string, destination: string, code: string) =>
  createHmac("sha256", secret).update(`handoff-staff-code:${challengeId}:${destination}:${code}`).digest("hex");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const matchesDestination = `removed_at is null and (email = $1 or phone = $1)`;

// Makes a code for an enrolled person. Returns null (and the caller must not tell the visitor) when nobody
// is enrolled with that address, or codes were asked for too often.
export async function createStaffCode(
  query: Query,
  input: { challengeId: string; destination: string; secret: string }
): Promise<{ code: string } | null> {
  const { challengeId, destination, secret } = input;
  const enrolled = await query(`select 1 from public.handoff_staff where ${matchesDestination} limit 1`, [destination]);
  if (!enrolled.rows.length) return null;

  // One statement, so two requests at the same moment can't both get past the limit.
  const allowed = await query(
    `insert into public.handoff_staff_code_limits as l (destination) values ($1)
     on conflict (destination) do update set
       window_started_at = case when l.window_started_at < now() - make_interval(hours => $2) then now() else l.window_started_at end,
       sent_count = case when l.window_started_at < now() - make_interval(hours => $2) then 1 else l.sent_count + 1 end,
       last_sent_at = now()
     where l.last_sent_at < now() - make_interval(secs => $3)
       and (l.sent_count < $4 or l.window_started_at < now() - make_interval(hours => $2))
     returning 1`,
    [destination, staffCodeWindowHours, staffCodeResendSeconds, staffCodesPerWindow]
  );
  if (!allowed.rows.length) return null;

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await query(`delete from public.handoff_staff_codes where destination = $1 and created_at < now() - interval '1 day'`, [destination]);
  await query(
    `insert into public.handoff_staff_codes (challenge_id, destination, code_hash, expires_at)
     values ($1, $2, $3, now() + make_interval(mins => $4))`,
    [challengeId, destination, hashCode(secret, challengeId, destination, code), staffCodeMinutes]
  );
  return { code };
}

// Checks a typed code and signs the phone in. Returns the cookie value, or null when the code is wrong,
// used, too old or tried too often (all look the same to the visitor).
export async function signInWithStaffCode(
  query: Query,
  input: { challengeId: string; destination: string; code: string; secret: string }
): Promise<{ token: string } | null> {
  const { challengeId, destination, secret } = input;
  const code = input.code.replace(/\D/g, "");
  if (code.length !== 6) return null;

  // Counting the attempt first means parallel guesses can't get extra tries. Only the newest code works.
  const attempt = await query(
    `update public.handoff_staff_codes set attempts = attempts + 1
     where id = (select id from public.handoff_staff_codes
                 where challenge_id = $1 and destination = $2 order by created_at desc limit 1)
       and used_at is null and expires_at > now() and attempts < $3
     returning id, code_hash`,
    [challengeId, destination, staffCodeMaxAttempts]
  );
  const row = attempt.rows[0];
  if (!row) return null;
  const expected = Buffer.from(row.code_hash, "hex");
  const actual = Buffer.from(hashCode(secret, challengeId, destination, code), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  const used = await query(`update public.handoff_staff_codes set used_at = now() where id = $1 and used_at is null returning 1`, [row.id]);
  if (!used.rows.length) return null;

  // Someone who works at two businesses lands on the newest one and can switch.
  const token = randomBytes(32).toString("base64url");
  const session = await query(
    `with person as (
       select id from public.handoff_staff where ${matchesDestination} order by created_at desc limit 1
     ), signed_in as (
       update public.handoff_staff set first_signed_in_at = coalesce(first_signed_in_at, now())
       where id = (select id from person)
     )
     insert into public.handoff_staff_sessions (staff_id, token_hash, verified_destination)
     select id, $2, $1 from person returning 1`,
    [destination, hashToken(token)]
  );
  return session.rows.length ? { token } : null;
}

const liveSession = `s.revoked_at is null and st.removed_at is null
  and s.verified_destination in (st.email, st.phone)
  and s.last_seen_at > now() - make_interval(days => $2)`;

export async function loadStaffSession(query: Query, token: string): Promise<StaffSession | null> {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const result = await query(
    `select s.id as session_id, s.last_seen_at < now() - interval '1 day' as stale,
            st.id, st.customer_id, st.name, st.worker_ref, cp.company_name
     from public.handoff_staff_sessions s
     join public.handoff_staff st on st.id = s.staff_id
     left join public.customer_profiles cp on cp.id = st.customer_id
     where s.token_hash = $1 and ${liveSession}`,
    [hashToken(token), staffSessionIdleDays]
  );
  const row = result.rows[0];
  if (!row) return null;
  if (row.stale) await query(`update public.handoff_staff_sessions set last_seen_at = now() where id = $1`, [row.session_id]);
  return {
    sessionId: row.session_id,
    staffId: row.id,
    customerId: row.customer_id,
    name: row.name,
    businessName: row.company_name?.trim() || null,
    workerRef: row.worker_ref ?? `staff:${row.id}`
  };
}

export async function endStaffSession(query: Query, token: string): Promise<void> {
  await query(`update public.handoff_staff_sessions set revoked_at = now() where token_hash = $1 and revoked_at is null`, [hashToken(token)]);
}

// Other businesses that enrolled the same, already proven, address.
export async function otherBusinesses(query: Query, session: StaffSession): Promise<{ staffId: string; businessName: string | null }[]> {
  const result = await query(
    `select st.id, cp.company_name from public.handoff_staff_sessions s
     join public.handoff_staff st on st.removed_at is null and s.verified_destination in (st.email, st.phone)
     left join public.customer_profiles cp on cp.id = st.customer_id
     where s.id = $1 and s.revoked_at is null and st.id <> s.staff_id order by st.created_at`,
    [session.sessionId]
  );
  return result.rows.map((row) => ({ staffId: row.id, businessName: row.company_name?.trim() || null }));
}

export async function switchBusiness(query: Query, session: StaffSession, staffId: string): Promise<void> {
  const result = await query(
    `update public.handoff_staff_sessions s set staff_id = st.id from public.handoff_staff st
     where s.id = $1 and st.id = $2 and s.revoked_at is null and st.removed_at is null
       and s.verified_destination in (st.email, st.phone) returning 1`,
    [session.sessionId, staffId]
  );
  if (!result.rows.length) throw new SetupError("You're not on that team list any more.");
  await query(`update public.handoff_staff set first_signed_in_at = coalesce(first_signed_in_at, now()) where id = $1`, [staffId]);
}

// This person's checklists from the last two days, newest first.
export async function recentRuns(query: Query, session: StaffSession, today: string) {
  const result = await query(
    `select r.id, r.shift_name, r.business_date::text, r.status,
            count(ri.item_id)::int as total, (count(ri.item_id) filter (where ri.status <> 'open'))::int as finished
     from public.handoff_runs r left join public.handoff_run_items ri on ri.run_id = r.id
     where r.customer_id = $1 and r.worker_ref = $2 and r.business_date >= $3::date - 1
     group by r.id order by r.business_date desc, r.created_at desc limit 6`,
    [session.customerId, session.workerRef, today]
  );
  return result.rows.map((row) => ({
    id: row.id as string,
    shiftName: row.shift_name as string,
    businessDate: row.business_date as string,
    finished: row.finished as number,
    total: row.total as number
  }));
}
