import "server-only";

import { db } from "@/lib/db";
import { getSquareConnection, getValidSquareConnection } from "@/lib/square-connections";
import {
  hasSquareScopes,
  isSquareConfigured,
  retrieveSquareTimecard,
  searchSquareOpenTimecards,
  searchSquareTeamMembers,
  updateSquareTimecard
} from "@/lib/square";
import { findClockFor, loadSettings, localClockIn, type ClockPerson, type OpenClock } from "@/packages/closeout-core";

// Handoff's own Square connection (owner decision, Dec 28): read who is clocked in, and end a shift when
// the business picks a clock-out level that does. Everything else in Handoff is vendor-neutral.
const pluginId = "square-handoff" as const;
export const handoffSquareConnectPath = `/api/integrations/square/connect?plugin=${pluginId}`;
const readScopes = ["TIMECARDS_READ", "EMPLOYEES_READ"];
const writeScopes = ["TIMECARDS_WRITE"];
const query = (statement: string, values: unknown[]) => db.query(statement, values);

export type HandoffSquareStatus = {
  configured: boolean; // the Handoff Square app's keys are set for this deployment
  connected: boolean;
  canRead: boolean;
  canClockOut: boolean;
  merchantId: string | null;
};

export async function getHandoffSquareStatus(customerId: string): Promise<HandoffSquareStatus> {
  const configured = isSquareConfigured(pluginId);
  const connection = configured ? await getSquareConnection({ customerId, pluginId }).catch(() => null) : null;
  return {
    configured,
    connected: Boolean(connection),
    canRead: Boolean(connection && hasSquareScopes(connection.authorizedScopes, readScopes)),
    canClockOut: Boolean(connection && hasSquareScopes(connection.authorizedScopes, writeScopes)),
    merchantId: connection?.merchantId ?? null
  };
}

async function openClocks(accessToken: string): Promise<OpenClock[]> {
  const timecards = await searchSquareOpenTimecards(accessToken);
  if (!timecards.length) return [];
  const members = new Map((await searchSquareTeamMembers(accessToken)).map((member) => [member.id, member]));
  return timecards
    .filter((timecard) => timecard.team_member_id)
    .map((timecard) => {
      const member = members.get(timecard.team_member_id!);
      return {
        clockRef: timecard.id,
        personRef: timecard.team_member_id!,
        personName: member ? [member.given_name, member.family_name].filter(Boolean).join(" ") || null : null,
        personEmail: member?.email_address ?? null,
        personPhone: member?.phone_number ?? null,
        placeRef: timecard.location_id,
        startedAt: timecard.start_at
      };
    });
}

export type HandoffClockIn = { businessDate: string; clockIn: string; startedAt: string; timecardId: string; teamMemberId: string; locationId: string };

// The person's open Square clock-in, in the business's local time; null when not connected, not
// clocked in, not matched (by email or phone), or Square can't be reached. Never throws.
export async function findHandoffClockIn(customerId: string, person: ClockPerson): Promise<HandoffClockIn | null> {
  try {
    if (!isSquareConfigured(pluginId)) return null;
    const connection = await getValidSquareConnection({ customerId, pluginId });
    if (!connection || !hasSquareScopes(connection.authorizedScopes, readScopes)) return null;
    const clock = findClockFor(person, await openClocks(connection.accessToken));
    if (!clock) return null;
    const { timeZone } = await loadSettings(query, customerId);
    return { ...localClockIn(clock.startedAt, timeZone), startedAt: clock.startedAt, timecardId: clock.clockRef, teamMemberId: clock.personRef, locationId: clock.placeRef };
  } catch (error) {
    console.error("[handoff-square] clock-in lookup failed", { error: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

export type ClockOutResult = { ok: true; endedAt: string } | { ok: false; reason: string };

// Ends the person's open Square timecard now. Only for the "clock out from Handoff" levels, and only
// for the timecard found for this person (callers pass what findHandoffClockIn returned).
export async function clockOutInSquare(customerId: string, timecardId: string, teamMemberId: string): Promise<ClockOutResult> {
  try {
    const connection = await getValidSquareConnection({ customerId, pluginId });
    if (!connection || !hasSquareScopes(connection.authorizedScopes, writeScopes)) {
      return { ok: false, reason: "Handoff isn't allowed to clock people out in Square yet. Clock out in Square as usual." };
    }
    const timecard = await retrieveSquareTimecard({ accessToken: connection.accessToken, timecardId });
    if (!timecard || timecard.team_member_id !== teamMemberId) return { ok: false, reason: "Couldn't find your shift in Square. Clock out in Square as usual." };
    if (timecard.status !== "OPEN") return { ok: true, endedAt: timecard.end_at ?? new Date().toISOString() };
    const endedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    // Send the timecard back as Square gave it (breaks included, so none are lost) with an end time.
    const { status: _status, updated_at: _updated, ...rest } = timecard;
    await updateSquareTimecard({ accessToken: connection.accessToken, timecard: { ...rest, end_at: endedAt } });
    return { ok: true, endedAt };
  } catch (error) {
    console.error("[handoff-square] clock-out failed", { error: error instanceof Error ? error.message : String(error) });
    return { ok: false, reason: "Square didn't accept the clock-out (an open break can cause this). Clock out in Square as usual." };
  }
}
