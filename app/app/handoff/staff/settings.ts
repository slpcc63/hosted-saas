type Environment = Readonly<Record<string, string | undefined>>;

// The one switch for texting staff their sign-in codes. Off until the new Twilio campaign is approved:
// set HANDOFF_STAFF_TEXTS_LIVE=true in Vercel to turn it on. Until then codes go by email only.
export function areStaffTextsLive(environment: Environment, twilioConfigured: boolean) {
  return environment.HANDOFF_STAFF_TEXTS_LIVE === "true" && twilioConfigured;
}

export function getStaffCodeSecret(environment: Environment = process.env) {
  const secret = environment.BETTER_AUTH_SECRET?.trim();
  if (secret) return secret;
  if (environment.VERCEL_ENV) throw new Error("BETTER_AUTH_SECRET is not configured");
  return "handoff-local-development-only";
}
