import "server-only";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

import { db } from "@/lib/db";
import { loadStaffSession, type StaffSession } from "@/packages/closeout-core/staff";

// Staff have their own cookie, separate from business accounts: it only ever opens Handoff checklists.
const sessionCookie = "handoff_staff";
// Remembers which address a code was sent to while the person types it in.
const challengeCookie = "handoff_staff_code";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/"
} as const;

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getStaffToken() {
  return (await cookies()).get(sessionCookie)?.value ?? null;
}

export async function getStaffSession(): Promise<StaffSession | null> {
  const token = await getStaffToken();
  return token ? loadStaffSession(query, token) : null;
}

export async function rememberStaffSession(token: string) {
  const jar = await cookies();
  // 400 days is the longest browsers allow; the server ends unused sessions sooner (staffSessionIdleDays).
  jar.set(sessionCookie, token, { ...cookieOptions, maxAge: 400 * 24 * 60 * 60 });
  jar.delete(challengeCookie);
}

export async function forgetStaffSession() {
  (await cookies()).delete(sessionCookie);
}

export async function getChallenge(): Promise<{ id: string; destination: string } | null> {
  const value = (await cookies()).get(challengeCookie)?.value ?? "";
  const separator = value.indexOf("|");
  const id = value.slice(0, separator);
  const destination = value.slice(separator + 1);
  return separator > 0 && uuid.test(id) && destination ? { id, destination } : null;
}

// Asking again for the same address keeps the same challenge, so a code that is still on its way works.
export async function startChallenge(destination: string) {
  const current = await getChallenge();
  const id = current?.destination === destination ? current.id : randomUUID();
  (await cookies()).set(challengeCookie, `${id}|${destination}`, { ...cookieOptions, maxAge: 30 * 60 });
  return { id, destination };
}

export async function forgetChallenge() {
  (await cookies()).delete(challengeCookie);
}
