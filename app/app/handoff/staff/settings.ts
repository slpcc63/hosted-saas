type Environment = Readonly<Record<string, string | undefined>>;

// Texting staff their sign-in codes is off until the new Twilio campaign is approved. Then set both in Vercel:
// SMS_CAMPAIGN=doxle (the new campaign is in use, shared with Sentinel) and HANDOFF_STAFF_TEXTS_LIVE=true.
// The old campaign was never approved for these texts, so they can't go out while it is in use.
export function areStaffTextsLive(environment: Environment, twilioConfigured: boolean) {
  return (
    environment.HANDOFF_STAFF_TEXTS_LIVE === "true" &&
    environment.SMS_CAMPAIGN?.trim().toLowerCase() === "doxle" &&
    twilioConfigured
  );
}

export function getStaffCodeSecret(environment: Environment = process.env) {
  const secret = environment.BETTER_AUTH_SECRET?.trim();
  if (secret) return secret;
  if (environment.VERCEL_ENV) throw new Error("BETTER_AUTH_SECRET is not configured");
  return "handoff-local-development-only";
}
