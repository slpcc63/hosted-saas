import { getAppOrigin } from "@/lib/deployment";

// The address staff open Handoff from: handoff.doxleapps.com once HANDOFF_HOST is set (Shannon, Dec 29),
// otherwise the app's own /app/handoff/staff page.
export function getHandoffStaffUrl(environment: Readonly<Record<string, string | undefined>> = process.env) {
  const host = environment.HANDOFF_HOST?.trim().toLowerCase();
  return host && /^[a-z0-9.-]+$/.test(host) ? `https://${host}` : `${getAppOrigin(environment as NodeJS.ProcessEnv)}/app/handoff/staff`;
}
