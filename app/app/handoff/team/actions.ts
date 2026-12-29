"use server";

import { notFound, redirect } from "next/navigation";

import { db } from "@/lib/db";
import { getAppOrigin } from "@/lib/deployment";
import { sendTransactionalEmail } from "@/lib/email";
import { isTwilioMessagingConfigured } from "@/lib/twilio";
import { SetupError } from "@/packages/closeout-core";
import {
  addStaff,
  claimInvite,
  releaseInvite,
  removeStaff,
  signOutStaffPhones,
  signUpEmail,
  updateStaff
} from "@/packages/closeout-core/staff";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { isHandoffPreviewEnabled } from "../preview";
import { areStaffTextsLive } from "../staff/settings";

type Business = { id: string; companyName: string | null };

const query = (statement: string, values: unknown[]) => db.query(statement, values);
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Runs one change for the signed-in business, then returns to the team page with a message.
async function change(formData: FormData, run: (business: Business) => Promise<string>) {
  if (!isHandoffPreviewEnabled()) notFound();
  const back = text(formData, "appHost") === "1" ? "/handoff/team" : "/app/handoff/team";
  const { customer } = await requireCurrentCustomer(back);
  let outcome: string;
  try {
    outcome = `saved=${await run(customer)}`;
  } catch (error) {
    if (!(error instanceof SetupError)) console.error("Handoff team change failed", error);
    outcome = `error=${error instanceof SetupError ? encodeURIComponent(error.message) : "unexpected"}`;
  }
  redirect(`${back}?${outcome}`);
}

function staffId(formData: FormData) {
  const id = text(formData, "staffId");
  if (!uuid.test(id)) throw new SetupError("That person is no longer on your team list.");
  return id;
}

function staffInput(formData: FormData) {
  const input = { name: text(formData, "name"), email: text(formData, "email"), phone: text(formData, "phone") };
  // Codes only go by email until texting is switched on, so a number alone wouldn't let them in.
  if (!input.email.trim() && !areStaffTextsLive(process.env, isTwilioMessagingConfigured())) {
    throw new SetupError("Enter an email address so they can sign in.");
  }
  return input;
}

async function sendInvite(business: Business, id: string) {
  const person = await claimInvite(query, business.id, id);
  try {
    await sendTransactionalEmail({
      fromName: "Handoff by Doxle",
      to: person.email,
      ...signUpEmail({ name: person.name, businessName: business.companyName, signInUrl: `${getAppOrigin()}/app/handoff/staff` })
    });
    return true;
  } catch (error) {
    console.error("Handoff sign-up email could not be sent", error instanceof Error ? error.message : "unknown error");
    await releaseInvite(query, business.id, id);
    return false;
  }
}

export async function addStaffAction(formData: FormData) {
  await change(formData, async (business) => {
    const input = staffInput(formData);
    const id = await addStaff(query, business.id, input);
    if (!input.email.trim()) return "added_no_email";
    return (await sendInvite(business, id)) ? "added" : "added_not_sent";
  });
}

export async function updateStaffAction(formData: FormData) {
  await change(formData, async (business) => {
    await updateStaff(query, business.id, staffId(formData), staffInput(formData));
    return "updated";
  });
}

export async function resendInviteAction(formData: FormData) {
  await change(formData, async (business) => {
    if (!(await sendInvite(business, staffId(formData)))) throw new SetupError("The email couldn't be sent. Try again, or share the link below yourself.");
    return "invited";
  });
}

export async function signOutPhonesAction(formData: FormData) {
  await change(formData, async (business) => {
    await signOutStaffPhones(query, business.id, staffId(formData));
    return "signed_out";
  });
}

export async function removeStaffAction(formData: FormData) {
  await change(formData, async (business) => {
    await removeStaff(query, business.id, staffId(formData));
    return "removed";
  });
}
