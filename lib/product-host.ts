import type { ExtensionDefinition } from "../packages/runtime-kit/registry.ts";
import { findOwnHostExtension, findQaFocusExtension } from "./extension-registry.ts";

const defaultAppSubdomain = "app";
const defaultRootDomain = "slpcc63.com";

type ProductHostEnvironment = Readonly<Record<string, string | undefined>> & {
  APP_SUBDOMAIN?: string;
  NEXT_PUBLIC_ROOT_DOMAIN?: string;
  SMS_LINK_ORIGIN?: string;
};

// The host in SMS_LINK_ORIGIN keeps serving the app (same pages, same rewrites) so links in texts
// sent under the approved Twilio campaign keep working after the app's own address changes.
function getSmsLinkHostname(environment: ProductHostEnvironment) {
  const configured = environment.SMS_LINK_ORIGIN?.trim();

  if (!configured) {
    return null;
  }

  try {
    const parsed = new URL(configured);
    return parsed.protocol === "https:" ? parsed.hostname : null;
  } catch {
    return null;
  }
}

// App path of the product a QA hostname opens into (from the registry), or null.
export function getQaFocusHomePath(
  hostname: string,
  environment: ProductHostEnvironment = process.env as ProductHostEnvironment
) {
  return findQaFocusExtension(hostname, environment)?.homePath ?? null;
}

export function isQaFocusHostname(
  hostname: string,
  environment: ProductHostEnvironment = process.env as ProductHostEnvironment
) {
  return getQaFocusHomePath(hostname, environment) !== null;
}

export function isApplicationHostname(
  hostname: string,
  environment: ProductHostEnvironment = process.env as ProductHostEnvironment
) {
  const appSubdomain = environment.APP_SUBDOMAIN ?? defaultAppSubdomain;
  const rootDomain = environment.NEXT_PUBLIC_ROOT_DOMAIN ?? defaultRootDomain;

  return hostname === `${appSubdomain}.${rootDomain}` ||
    hostname === `${appSubdomain}.localhost` ||
    (hostname !== "" && hostname === getSmsLinkHostname(environment)) ||
    isQaFocusHostname(hostname, environment) ||
    findOwnHostExtension(hostname, environment) !== null;
}

export function getApplicationRewritePath(
  pathname: string,
  hostname: string,
  environment: ProductHostEnvironment = process.env as ProductHostEnvironment
) {
  // QA behaves like live: its home page is the normal dashboard, not one product's page
  // (owner, Dec 2026). The QA hostname is still recognized as an app host above.
  // A product's own address (e.g. handoff.doxleapps.com) opens straight into that product.
  const ownHost = (findOwnHostExtension(hostname, environment) as ExtensionDefinition | null)?.ownHost;
  if (ownHost && pathname === "/") return `/app${ownHost.rootPath}`;
  return pathname === "/" ? "/app" : `/app${pathname}`;
}
