import { findQaAppOrigin } from "./extension-registry.ts";

function getVercelPreviewOrigin(environment: NodeJS.ProcessEnv) {
  const vercelUrl = environment.VERCEL_URL?.trim();
  return vercelUrl ? `https://${vercelUrl}` : null;
}

// The branch address Vercel gives every Preview (hosted-saas-git-<branch>-…vercel.app). It is the
// "Preview" link on pull requests, but it differs from VERCEL_URL, so sign-in rejected it as an
// untrusted origin. Trusted only on Preview, and only as a plain *.vercel.app host name.
export function getVercelBranchOrigin(
  environment: NodeJS.ProcessEnv = process.env
) {
  if (environment.VERCEL_ENV !== "preview") {
    return null;
  }

  const branchHost = environment.VERCEL_BRANCH_URL?.trim().toLowerCase();

  if (!branchHost || !/^[a-z0-9-]+\.vercel\.app$/.test(branchHost)) {
    return null;
  }

  return `https://${branchHost}`;
}

export function getAuthPreviewOrigin(
  environment: NodeJS.ProcessEnv = process.env
) {
  if (environment.VERCEL_ENV !== "preview") {
    return null;
  }

  const configuredOrigin = environment.AUTH_PREVIEW_ORIGIN?.trim();

  if (!configuredOrigin) {
    return null;
  }

  try {
    const parsed = new URL(configuredOrigin);

    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== "/" ||
      parsed.search ||
      parsed.hash
    ) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}

export function isPreviewDeployment(
  environment: NodeJS.ProcessEnv = process.env
) {
  return (
    environment.VERCEL_ENV === "preview" &&
    Boolean(
      getVercelPreviewOrigin(environment) || getAuthPreviewOrigin(environment)
    )
  );
}


export function getAppOrigin(environment: NodeJS.ProcessEnv = process.env) {
  const qaOrigin = findQaAppOrigin(environment);

  if (qaOrigin) {
    return qaOrigin;
  }

  const previewOrigin = getVercelPreviewOrigin(environment);

  if (isPreviewDeployment(environment) && previewOrigin) {
    return previewOrigin;
  }

  return environment.NEXT_PUBLIC_APP_URL ?? "http://app.localhost:3000";
}

export function getMarketingOrigin(
  environment: NodeJS.ProcessEnv = process.env
) {
  const qaOrigin = findQaAppOrigin(environment);

  if (qaOrigin) {
    return qaOrigin;
  }

  const previewOrigin = getVercelPreviewOrigin(environment);

  if (isPreviewDeployment(environment) && previewOrigin) {
    return previewOrigin;
  }

  return environment.NEXT_PUBLIC_MARKETING_SITE_URL ?? "http://localhost:3000";
}

export function getBetterAuthOrigin(
  environment: NodeJS.ProcessEnv = process.env
) {
  const authPreviewOrigin = getAuthPreviewOrigin(environment);

  if (authPreviewOrigin) {
    return authPreviewOrigin;
  }

  if (environment.BETTER_AUTH_URL && !isPreviewDeployment(environment)) {
    return environment.BETTER_AUTH_URL;
  }

  return getAppOrigin(environment);
}

export function getBetterAuthTrustedOrigins(
  environment: NodeJS.ProcessEnv = process.env
) {
  return Array.from(
    new Set(
      [
        getAppOrigin(environment),
        getMarketingOrigin(environment),
        getAuthPreviewOrigin(environment),
        getVercelBranchOrigin(environment),
        ...(environment.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
          .split(",")
          .map((origin) => origin.trim())
      ].filter((origin): origin is string => Boolean(origin))
    )
  );
}

// Address used in links sent to employees by text or opt-in email (time-card response and digest
// pages). Set SMS_LINK_ORIGIN to keep those links on the address the approved Twilio A2P campaign
// lists (https://app.slpcc63.com) after the app's own address changes (owner decision, 2026-12-05).
// Unset: same as getAppOrigin(), i.e. no change.
export function getSmsLinkOrigin(environment: NodeJS.ProcessEnv = process.env) {
  return parseSmsLinkOrigin(environment.SMS_LINK_ORIGIN) ?? getAppOrigin(environment);
}

export function parseSmsLinkOrigin(value: string | undefined) {
  const configured = value?.trim();

  if (!configured) {
    return null;
  }

  try {
    const parsed = new URL(configured);

    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}
