"use server";

import { notFound, redirect } from "next/navigation";
import { after } from "next/server";

import { db } from "@/lib/db";
import { sendTransactionalEmail } from "@/lib/email";
import { isTwilioMessagingConfigured, sendTwilioMessage } from "@/lib/twilio";
import { SetupError, startRun } from "@/packages/closeout-core";
import {
  businessDateForClockIn,
  codeEmail,
  codeText,
  createStaffCode,
  endStaffSession,
  parseDestination,
  signInWithStaffCode,
  switchBusiness,
  type Destination
} from "@/packages/closeout-core/staff";

import { localNow } from "../local-time";
import { isHandoffPreviewEnabled } from "../preview";
import {
  forgetChallenge,
  forgetStaffSession,
  getChallenge,
  getStaffSession,
  getStaffToken,
  rememberStaffSession,
  startChallenge
} from "./session";
import { areStaffTextsLive, getStaffCodeSecret } from "./settings";

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const staffPath = (formData: FormData) => (text(formData, "appHost") === "1" ? "/handoff/staff" : "/app/handoff/staff");

async function deliverCode(challengeId: string, destination: Destination, secret: string) {
  try {
    const created = await createStaffCode(query, { challengeId, destination: destination.address, secret });
    if (!created) return;
    if (destination.channel === "text") {
      await sendTwilioMessage({ to: destination.address, body: codeText(created.code) });
    } else {
      await sendTransactionalEmail({ fromName: "Handoff by Doxle", to: destination.address, ...codeEmail(created.code) });
    }
  } catch (error) {
    // Never log the address or the code.
    console.error("Handoff sign-in code could not be sent", error instanceof Error ? error.message : "unknown error");
  }
}

// Step 1: ask for a code. The answer is the same whether or not the address is enrolled, and the sending
// happens after the reply, so the page can't be used to find out who works where.
export async function requestStaffCodeAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = staffPath(formData);
  const destination = parseDestination(text(formData, "address"), areStaffTextsLive(process.env, isTwilioMessagingConfigured()));
  if (!destination) redirect(`${base}/sign-in?problem=address`);
  const secret = getStaffCodeSecret();
  const challenge = await startChallenge(destination.address);
  after(() => deliverCode(challenge.id, destination, secret));
  redirect(`${base}/sign-in${text(formData, "again") === "1" ? "?sent=again" : ""}`);
}

// Step 2: check the code and keep this phone signed in.
export async function verifyStaffCodeAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = staffPath(formData);
  const challenge = await getChallenge();
  if (!challenge) redirect(`${base}/sign-in?problem=expired`);
  const signedIn = await signInWithStaffCode(query, {
    challengeId: challenge.id,
    destination: challenge.destination,
    code: text(formData, "code"),
    secret: getStaffCodeSecret()
  });
  if (!signedIn) redirect(`${base}/sign-in?problem=code`);
  const previous = await getStaffToken();
  if (previous) await endStaffSession(query, previous);
  await rememberStaffSession(signedIn.token);
  redirect(base);
}

export async function changeStaffAddressAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  await forgetChallenge();
  redirect(`${staffPath(formData)}/sign-in`);
}

export async function signOutStaffAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const token = await getStaffToken();
  if (token) await endStaffSession(query, token);
  await forgetStaffSession();
  redirect(`${staffPath(formData)}/sign-in`);
}

export async function switchBusinessAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = staffPath(formData);
  const staff = await getStaffSession();
  if (!staff) redirect(`${base}/sign-in`);
  try {
    await switchBusiness(query, staff, text(formData, "staffId"));
  } catch (error) {
    if (!(error instanceof SetupError)) console.error("Handoff business switch failed", error);
    redirect(`${base}?problem=switch`);
  }
  redirect(base);
}

// Until clock-ins come from the connected scheduling service (step 3c), staff type when they clocked in.
export async function openChecklistAction(formData: FormData) {
  if (!isHandoffPreviewEnabled()) notFound();
  const base = staffPath(formData);
  const staff = await getStaffSession();
  if (!staff) redirect(`${base}/sign-in`);
  let target: string;
  try {
    const clockIn = text(formData, "clockIn");
    const { runId, matchedBy } = await startRun(query, staff.customerId, {
      workerRef: staff.workerRef,
      workerName: staff.name,
      clockIn,
      businessDate: businessDateForClockIn(clockIn, localNow(null))
    });
    target = `${base.replace(/staff$/, "checklist")}/${runId}?matched=${matchedBy}`;
  } catch (error) {
    if (!(error instanceof SetupError)) console.error("Handoff checklist could not be opened", error);
    target = `${base}?problem=${error instanceof SetupError ? "clock-in" : "unexpected"}`;
  }
  redirect(target);
}
