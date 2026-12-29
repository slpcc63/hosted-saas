// One switch for every text Sentinel sends or answers: SMS_CAMPAIGN.
//
//   unset / "legacy"  -> today's texts, exactly as approved under the old Twilio campaign
//                        (wording frozen by the owner on 2026-12-05). Links use SMS_LINK_ORIGIN.
//   "doxle"           -> the Doxle Sentinel texts for the new campaign. Links use the app's own
//                        address (app.doxleapps.com), and the opt-in form shows the consent
//                        sentence published at https://www.doxleapps.com/sentinel/sms-consent.
//
// The owner flips this in Vercel only after Twilio approves the new campaign, in the same step
// as the new Messaging Service SID (owner decision 2026-12-04). Any other value means "legacy",
// so a typo can never switch campaigns by accident.
//
// The "doxle" wording below is a draft for the owner's approval; the new campaign's sample
// messages must be copied from it word for word.
import { getAppOrigin, getSmsLinkOrigin } from "./deployment.ts";
import { buildMissingPunchSmsBody, type MissingPunchKind } from "./time-card-missing-punch.ts";
import { buildWeeklyMissingPunchDigestSmsBody } from "./time-card-missing-punch.ts";
import { buildTimeCardConfirmationSmsBody } from "./twilio-webhook.ts";

export type SmsCampaign = "legacy" | "doxle";

type Environment = Readonly<Record<string, string | undefined>>;

export function getSmsCampaign(environment: Environment = process.env): SmsCampaign {
  return environment.SMS_CAMPAIGN?.trim().toLowerCase() === "doxle" ? "doxle" : "legacy";
}

// Origin for links inside texts. Legacy keeps the address listed in the old campaign.
export function getCampaignSmsLinkOrigin(environment: Environment = process.env) {
  return getSmsCampaign(environment) === "doxle"
    ? getAppOrigin(environment as NodeJS.ProcessEnv)
    : getSmsLinkOrigin(environment as NodeJS.ProcessEnv);
}

const DOXLE_PREFIX = "via Doxle Sentinel:";
const DOXLE_FOOTER = "Reply STOP to opt out, HELP for help.";

// Keeps Doxle texts in the plain GSM-7 character set (2 billed segments instead of 4-5):
// Intl puts a narrow no-break space before AM/PM, and dashes force UCS-2.
function plain(value: string) {
  return value.replace(/[\u00a0\u202f]/g, " ").replace(/[\u2013\u2014]/g, "-");
}

export function buildConfirmationSms(
  input: { companyName: string; reminder?: boolean; responseUrl: string },
  environment: Environment = process.env
) {
  if (getSmsCampaign(environment) === "legacy") {
    return buildTimeCardConfirmationSmsBody(input);
  }
  return plain([
    `${input.companyName} ${DOXLE_PREFIX} ${input.reminder ? "Reminder, please confirm your hours." : "Please confirm your hours."}`,
    "Reply A if you did not work, or B + 9am - 5pm if you worked.",
    `Secure form: ${input.responseUrl}`,
    DOXLE_FOOTER
  ].join(" "));
}

function formatShiftTime(value: string, timezone: string) {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: timezone }).format(new Date(value));
}

function formatShiftDate(value: string, timezone: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: timezone }).format(new Date(value));
}

export function buildMissingPunchSms(
  input: {
    companyName: string;
    kind: MissingPunchKind;
    responseUrl: string;
    scheduledEndAt: string;
    scheduledStartAt: string;
    timezone: string;
  },
  environment: Environment = process.env
) {
  if (getSmsCampaign(environment) === "legacy") {
    return buildMissingPunchSmsBody(input);
  }
  const label = input.kind === "missing_clock_in" ? "clock-in" : "clock-out";
  return plain([
    `${input.companyName} ${DOXLE_PREFIX} We're missing your ${label} for ${formatShiftDate(input.scheduledStartAt, input.timezone)}`,
    `(${formatShiftTime(input.scheduledStartAt, input.timezone)} to ${formatShiftTime(input.scheduledEndAt, input.timezone)}).`,
    "Reply A if you did not work, or B + 9am - 5pm with your real hours.",
    `Secure form: ${input.responseUrl}`,
    DOXLE_FOOTER
  ].join(" "));
}

export function buildDigestSms(
  input: { companyName: string; count: number; responseUrl: string },
  environment: Environment = process.env
) {
  if (getSmsCampaign(environment) === "legacy") {
    return buildWeeklyMissingPunchDigestSmsBody(input);
  }
  const many = input.count !== 1;
  return plain([
    `${input.companyName} ${DOXLE_PREFIX} You have ${input.count} unresolved time punch${many ? "es" : ""} from this week.`,
    `Please review ${many ? "them" : "it"} on the secure form: ${input.responseUrl}`,
    DOXLE_FOOTER
  ].join(" "));
}

export type InboundReplyKind =
  | "accepted"
  | "ambiguous_open_requests"
  | "invalid_response"
  | "no_open_request"
  | "not_opted_in";

// Text answered to an incoming reply. STOP/START/HELP and duplicates get no answer from the
// app (Twilio's own opt-out and help replies are used), so they are not listed here.
const inboundReplies: Record<SmsCampaign, Record<InboundReplyKind, string>> = {
  legacy: {
    accepted: "SLPCC63 Time Card Manager: Response received. Your manager will review it.",
    ambiguous_open_requests: "SLPCC63 Time Card Manager: More than one punch needs attention. Please use the secure link in your latest message.",
    invalid_response: "SLPCC63 Time Card Manager: Reply A if you did not work, or B + 9am - 5pm if you worked. Reply STOP to opt out.",
    no_open_request: "SLPCC63 Time Card Manager: No open time confirmation was found for this number.",
    not_opted_in: "SLPCC63 Time Card Manager: This number is not opted in. Use your secure email link to enroll."
  },
  doxle: {
    accepted: `Doxle Sentinel: We received your time confirmation. Your manager will review it. ${DOXLE_FOOTER}`,
    ambiguous_open_requests: "Doxle Sentinel: More than one request is open. Please use the secure link in your latest message.",
    invalid_response: `Doxle Sentinel: Reply A if you did not work, or B + 9am - 5pm if you worked. ${DOXLE_FOOTER}`,
    no_open_request: "Doxle Sentinel: No open time confirmation was found for this number.",
    not_opted_in: "Doxle Sentinel: This number is not signed up for texts. Use the secure link in your email to sign up."
  }
};

export function getInboundReplyText(kind: InboundReplyKind, environment: Environment = process.env) {
  return inboundReplies[getSmsCampaign(environment)][kind];
}

// Consent sentence on the employee's secure form. "doxle" must stay word for word the same as
// the public example at https://www.doxleapps.com/sentinel/sms-consent (marketing site).
export function getSmsConsentDisclosure(environment: Environment = process.env) {
  if (getSmsCampaign(environment) === "legacy") {
    return {
      campaign: "legacy" as const,
      lead: "I agree to receive recurring SLPCC63 Time Card Manager texts about weekly time confirmations, reminders, and response receipts at the number provided. Message frequency varies, typically 1–3 messages per week. Message and data rates may apply. Consent is not a condition of employment.",
      privacyHref: "/privacy",
      termsHref: "/terms"
    };
  }
  return {
    campaign: "doxle" as const,
    lead: "I agree to receive recurring Doxle Sentinel texts about weekly time confirmations, missing punches, reminders and response receipts at the number provided. Message frequency varies, typically 1–3 messages per week. Message and data rates may apply. Consent is not a condition of employment.",
    privacyHref: "https://www.doxleapps.com/privacy",
    termsHref: "https://www.doxleapps.com/terms#sms"
  };
}
