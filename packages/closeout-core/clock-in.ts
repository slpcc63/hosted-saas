// Reading a person's clock-in from the point-of-sale (step 3c), vendor-neutral. The app's connector turns
// the POS's open timecards into OpenClock records; this file only matches and converts them.
import { clockOutLevels, defaultClockOutLevel, type ClockOutLevel } from "./model.ts";
import type { Query } from "./setup-store.ts";
import { SetupError } from "./setup-store.ts";

export type OpenClock = {
  clockRef: string; // the POS's timecard id
  personRef: string; // the POS's team member id
  personName: string | null;
  personEmail: string | null;
  personPhone: string | null; // as the POS stores it; compared by digits
  placeRef: string; // the POS's location id
  startedAt: string; // ISO time
};

export type ClockPerson = { email: string | null; phone: string | null };

const digits = (value: string | null | undefined) => (value ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

// The person's open clock-in, matched by email first, then by phone. Latest start wins.
export function findClockFor(person: ClockPerson, clocks: readonly OpenClock[]): OpenClock | null {
  const email = person.email?.trim().toLowerCase() || null;
  const phone = digits(person.phone) || null;
  const matches = clocks.filter((clock) =>
    (email && clock.personEmail?.trim().toLowerCase() === email) || (phone && phone.length >= 10 && digits(clock.personPhone) === phone));
  return matches.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null;
}

// ISO time → the business's local date and HH:MM, e.g. for matching a shift.
export function localClockIn(iso: string, timeZone: string): { businessDate: string; clockIn: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value])
  );
  return { businessDate: `${parts.year}-${parts.month}-${parts.day}`, clockIn: `${parts.hour}:${parts.minute}` };
}

export const defaultTimeZone = "America/Los_Angeles";

export type HandoffSettings = { clockOutLevel: ClockOutLevel; timeZone: string };

export async function loadSettings(query: Query, customerId: string): Promise<HandoffSettings> {
  const result = await query(`select clock_out_level, time_zone from public.handoff_settings where customer_id = $1`, [customerId]);
  const row = result.rows[0];
  return { clockOutLevel: row?.clock_out_level ?? defaultClockOutLevel, timeZone: row?.time_zone || defaultTimeZone };
}

export async function setClockOutLevel(query: Query, customerId: string, level: string): Promise<void> {
  if (!(clockOutLevels as readonly string[]).includes(level)) throw new SetupError("Pick one of the clock-out choices.");
  await query(
    `insert into public.handoff_settings (customer_id, clock_out_level) values ($1, $2)
     on conflict (customer_id) do update set clock_out_level = excluded.clock_out_level, updated_at = now()`,
    [customerId, level]
  );
}

// What each clock-out level means, in the words managers see.
export const clockOutLevelLabels: Record<ClockOutLevel, { label: string; help: string }> = {
  off: { label: "Off", help: "Handoff doesn't mention clocking out. Staff clock out in Square as usual." },
  nudge: { label: "Remind", help: "When the checklist is done, Handoff reminds them to clock out in Square." },
  unlock: { label: "Clock out from Handoff", help: "Once the checklist is done, a Clock out button appears in Handoff and ends their shift in Square." },
  auto: { label: "Clock out automatically", help: "When the last item is done, Handoff asks them to confirm, then ends their shift in Square." }
};
