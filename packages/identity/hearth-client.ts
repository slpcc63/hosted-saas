// Hearth, the service behind the Doxle creative apps, signs people in through this website. It is registered here as
// one OAuth client, from settings, so no secret is kept in the code: HEARTH_OAUTH_CLIENT_SECRET and
// HEARTH_OAUTH_REDIRECT_URI. With neither set, nothing is registered and nothing changes.
export const HEARTH_CLIENT_ID = "hearth";

export type HearthClientConfig = { clientId: string; clientSecret: string; redirectUri: string };

export function getHearthClientConfig(environment: Readonly<Record<string, string | undefined>> = process.env): HearthClientConfig | null {
  const clientSecret = environment.HEARTH_OAUTH_CLIENT_SECRET?.trim();
  const redirectUri = environment.HEARTH_OAUTH_REDIRECT_URI?.trim();

  if (!clientSecret && !redirectUri) {
    return null;
  }

  if (!clientSecret || clientSecret.length < 32) {
    throw new Error("HEARTH_OAUTH_CLIENT_SECRET must be at least 32 characters.");
  }

  let parsed: URL;
  try {
    parsed = new URL(redirectUri ?? "");
  } catch {
    throw new Error("HEARTH_OAUTH_REDIRECT_URI must be a full address.");
  }

  const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if ((parsed.protocol !== "https:" && !(isLocal && parsed.protocol === "http:")) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("HEARTH_OAUTH_REDIRECT_URI must be an https address with no query.");
  }

  return { clientId: HEARTH_CLIENT_ID, clientSecret, redirectUri: parsed.href };
}

// While Hearth's client is being registered, the provider takes these as its new id and secret (see auth.ts). At any
// other time they are empty, and the provider makes random ones as usual.
let registering: HearthClientConfig | null = null;
export const nextClientId = () => registering?.clientId ?? "";
export const nextClientSecret = () => registering?.clientSecret ?? "";

export type HearthClientBody = {
  client_name: string;
  redirect_uris: string[];
  token_endpoint_auth_method: "client_secret_basic";
  grant_types: "authorization_code"[];
  response_types: "code"[];
  scope: string;
  skip_consent: boolean;
  require_pkce: boolean;
};

// The two things registering needs from Better Auth, passed in so that this file can be tested without a database.
export type ClientRegistry = {
  find: (clientId: string) => Promise<unknown>;
  create: (body: HearthClientBody) => Promise<unknown>;
};

let ensured: Promise<void> | null = null;

// Registers Hearth once per server, if its settings are present and it is not registered yet. To change Hearth's
// secret or address, the client row is removed by hand and registered again from the new settings.
export function ensureHearthClient(registry: ClientRegistry, environment: Readonly<Record<string, string | undefined>> = process.env) {
  ensured ??= (async () => {
    const config = getHearthClientConfig(environment);
    if (!config) return;
    if (await registry.find(config.clientId)) return;
    registering = config;
    try {
      await registry.create({
        client_name: "Hearth",
        redirect_uris: [config.redirectUri],
        token_endpoint_auth_method: "client_secret_basic",
        grant_types: ["authorization_code"],
        response_types: ["code"],
        scope: "openid email profile",
        skip_consent: true,
        require_pkce: true
      });
    } finally {
      registering = null;
    }
  })().catch((error: unknown) => {
    ensured = null;
    throw error;
  });
  return ensured;
}
