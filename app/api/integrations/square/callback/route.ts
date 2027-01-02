import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/packages/identity/auth";
import { getOrCreateCustomerProfile } from "@/packages/identity/customers";
import { getPublicRouting } from "@/lib/request-routing";
import { upsertSquareConnection } from "@/lib/square-connections";
import { installSquareCalendarSink } from "@/lib/square-calendar-sink";
import { SquarePluginId, squarePluginIds, upsertSquarePluginInstallation } from "@/lib/square-plugin-installations";
import { exchangeSquareAuthorizationCode } from "@/lib/square";
import { installSquareTimeCardManager } from "@/lib/square-time-card-manager";

const stateCookieName = "square_oauth_state";

function parseStoredState(value: string | undefined) {
  if (!value) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as {
      pluginId?: string;
      state?: string;
    };

    if (!parsed.state || !parsed.pluginId) {
      return null;
    }

    if (!squarePluginIds.includes(parsed.pluginId as SquarePluginId)) {
      return null;
    }

    return {
      pluginId: parsed.pluginId as SquarePluginId,
      state: parsed.state
    };
  } catch {
    return null;
  }
}

async function installSquarePlugin(pluginId: SquarePluginId, customerId: string) {
  if (pluginId === "square-calendar-sink") {
    return installSquareCalendarSink(customerId);
  }

  if (pluginId === "square-handoff") {
    return upsertSquarePluginInstallation({ customerId, pluginId, config: {} });
  }

  return installSquareTimeCardManager(customerId);
}

function getPluginRedirectPath(pluginId: SquarePluginId, appHost: boolean) {
  if (pluginId === "square-handoff") {
    return appHost ? "/handoff/setup" : "/app/handoff/setup";
  }

  if (pluginId === "square-time-card-manager") {
    return appHost ? "/time-card-manager" : "/app/time-card-manager";
  }

  return appHost ? "/calendar-sink" : "/app/calendar-sink";
}

export async function GET(request: NextRequest) {
  const routing = await getPublicRouting();
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const state = requestUrl.searchParams.get("state");
  const returnedError = requestUrl.searchParams.get("error");
  const storedState = parseStoredState(request.cookies.get(stateCookieName)?.value);

  if (returnedError) {
    return NextResponse.redirect(
      new URL(
        `${getPluginRedirectPath(storedState?.pluginId ?? "square-time-card-manager", routing.appHost)}?error=${encodeURIComponent("square_authorization_failed")}`,
        request.url
      )
    );
  }

  if (!code || !state || !storedState || state !== storedState.state) {
    return NextResponse.redirect(
      new URL(
        `${getPluginRedirectPath(storedState?.pluginId ?? "square-time-card-manager", routing.appHost)}?error=square_state_invalid`,
        request.url
      )
    );
  }

  const session = await auth.api.getSession({
    headers: await headers()
  });

  if (!session?.user) {
    return NextResponse.redirect(new URL(routing.signInPath, request.url));
  }
  const customer = await getOrCreateCustomerProfile({
    userId: session.user.id,
    email: session.user.email,
    companyName: session.user.name ?? session.user.email.split("@")[0] ?? "",
    contactName: session.user.name ?? "",
    status: "active"
  });

  let callbackStage = "token_exchange";

  try {
    const tokenResponse = await exchangeSquareAuthorizationCode(
      storedState.pluginId,
      code
    );

    callbackStage = "connection_storage";
    await upsertSquareConnection({
      customerId: customer.id,
      pluginId: storedState.pluginId,
      merchantId: tokenResponse.merchant_id,
      accessToken: tokenResponse.access_token,
      refreshToken: tokenResponse.refresh_token,
      expiresAt: tokenResponse.expires_at,
      authorizedScopes: tokenResponse.scopes ?? []
    });

    callbackStage = "plugin_installation";
    await installSquarePlugin(storedState.pluginId, customer.id);

    const response = NextResponse.redirect(
      new URL(
        `${getPluginRedirectPath(storedState.pluginId, routing.appHost)}?saved=${encodeURIComponent("square_connection")}`,
        request.url
      )
    );

    response.cookies.delete(stateCookieName);
    return response;
  } catch (error) {
    console.error("[square-oauth] callback failed", {
      error: error instanceof Error ? error.message : String(error),
      pluginId: storedState.pluginId,
      stage: callbackStage
    });

    const response = NextResponse.redirect(
      new URL(
        `${getPluginRedirectPath(storedState.pluginId, routing.appHost)}?error=square_token_exchange_failed`,
        request.url
      )
    );

    response.cookies.delete(stateCookieName);
    return response;
  }
}
