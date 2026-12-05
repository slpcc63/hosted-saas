import "server-only";

import { headers } from "next/headers";

import { getMarketingOrigin, isPreviewDeployment } from "@/lib/deployment";
import { isApplicationHostname, isQaFocusHostname } from "@/lib/product-host";
import { getProductRuntime } from "@/lib/product-runtime";
import { computePublicRouting } from "@/lib/public-routing";

export async function getPublicRouting() {
  const requestHeaders = await headers();
  const hostname = requestHeaders.get("host")?.split(":")[0] ?? "";
  const hostMatchesApplication = isApplicationHostname(hostname);
  // QA opens the normal dashboard like live (owner, Dec 2026); links stay on QA's own host.
  const qaHost = isQaFocusHostname(hostname);
  const preview = isPreviewDeployment() && hostname.endsWith(".vercel.app");
  const productRuntime = getProductRuntime();
  const { appHomePath, appHost, dashboardPath, signInPath } = computePublicRouting({
    appHost: hostMatchesApplication,
    hostname,
    preview,
    productRuntime,
    qaFocusHomePath: null
  });
  const launchProductHref = qaHost
    ? signInPath
    : preview
    ? `/sign-in?next=${encodeURIComponent("/app/dashboard")}`
    : `${process.env.NEXT_PUBLIC_APP_URL ?? "https://app.slpcc63.com"}/sign-in?next=/dashboard`;
  const marketingHref = preview || !appHost ? "/" : getMarketingOrigin();

  return {
    appHomePath,
    appHost,
    dashboardPath,
    launchProductHref,
    marketingHref,
    signInPath
  };
}
