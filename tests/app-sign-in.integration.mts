// "Login with Doxle" against a real (local, throwaway) database, through Better Auth's own handler: an app's
// sign-in through the website's sign-in page, the confirmation email, and deleting an account.
//   APP_SIGN_IN_DATABASE_URL=postgres://postgres@127.0.0.1:5432/app_sign_in   (migrated with scripts/migrate.mjs)
//   APP_SIGN_IN_CONFIRM_DATABASE=app_sign_in
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test, { after, before } from "node:test";

const databaseUrl = process.env.APP_SIGN_IN_DATABASE_URL;
const skip = databaseUrl ? false : "APP_SIGN_IN_DATABASE_URL is not configured";

if (databaseUrl) {
  const parsed = new URL(databaseUrl);
  const name = parsed.pathname.slice(1);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname), "local database only");
  assert.match(name, /^app_sign_in/);
  assert.equal(process.env.APP_SIGN_IN_CONFIRM_DATABASE, name);
}

const origin = "http://127.0.0.1:3999";
const hearthCallback = "http://127.0.0.1:4100/auth/callback";
const hearthSecret = randomBytes(32).toString("hex");
for (const key of ["DATABASE_URL_UNPOOLED", "SLPCC63_PRODUCT_RUNTIME", "TCM_QA_HOST", "TCM_QA_APP_ORIGIN", "TCM_QA_DATABASE_URL", "VERCEL_ENV", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
  delete process.env[key];
}
Object.assign(process.env, {
  DATABASE_URL: databaseUrl ?? "postgres://unused@127.0.0.1:1/unused",
  BETTER_AUTH_URL: origin,
  BETTER_AUTH_TRUSTED_ORIGINS: origin,
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  HEARTH_OAUTH_CLIENT_SECRET: hearthSecret,
  HEARTH_OAUTH_REDIRECT_URI: hearthCallback,
  RESEND_API_KEY: "test-only"
});

// Mail goes through Resend's API with fetch. Here it is caught instead of sent.
const outbox: { to: string[]; subject: string; text: string }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  if (String(input instanceof Request ? input.url : input).startsWith("https://api.resend.com/")) {
    outbox.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ id: `email-${outbox.length}` }), { status: 200, headers: { "content-type": "application/json" } });
  }
  return realFetch(input, init);
}) as typeof fetch;

const { db } = await import("@/lib/db");
const { auth } = await import("@/packages/identity/auth");
const { ensureHearth } = await import("@/packages/identity/hearth-registry");
const openid = await import("@/app/api/auth/.well-known/openid-configuration/route");
const { createLocalJWKSet, jwtVerify } = await import("jose");

after(async () => {
  globalThis.fetch = realFetch;
  await db.end();
});

before(async () => {
  if (skip) return;
  await db.query(`truncate public."oauthAccessToken", public."oauthRefreshToken", public."oauthConsent", public."oauthClient", public."verification", public."session", public."account", public.customer_profiles, public.subscriptions cascade`);
  await db.query(`delete from public."user"`);
  await ensureHearth();
});

/** A browser for one person: it keeps the website's session cookie and follows nothing by itself. */
function browser() {
  const cookies = new Map<string, string>();
  return async (path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) => {
    const headers: Record<string, string> = { origin, ...(init.headers ?? {}) };
    if (cookies.size) headers.cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    if (init.body !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
    const response = await auth.handler(new Request(new URL(path, origin), {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body)
    }));
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair!.indexOf("=");
      const value = pair!.slice(at + 1);
      if (/max-age=0/i.test(line) || !value) cookies.delete(pair!.slice(0, at)); else cookies.set(pair!.slice(0, at), value);
    }
    return response;
  };
}

const password = "a long test password";
async function signUp(email: string) {
  const go = browser();
  const made = await go("/api/auth/sign-up/email", { method: "POST", body: { email, password, name: "Test" } });
  assert.equal(made.status, 200, await made.clone().text());
  return go;
}

/** What Hearth does: sends the browser to authorize with PKCE, then trades the code for tokens with its secret. */
async function hearthSignIn(go: ReturnType<typeof browser>, email: string) {
  const verifier = randomBytes(32).toString("base64url");
  const authorize = new URL("/api/auth/oauth2/authorize", origin);
  for (const [name, value] of Object.entries({
    response_type: "code", client_id: "hearth", redirect_uri: hearthCallback, scope: "openid email profile", state: "s", nonce: "n",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256"
  })) authorize.searchParams.set(name, value);

  const fresh = browser();
  const toLogin = await fresh(authorize.pathname + authorize.search);
  assert.equal(toLogin.status, 302);
  const login = new URL(toLogin.headers.get("location")!, origin);
  assert.equal(login.pathname, "/sign-in");
  assert.ok(login.searchParams.get("sig"), "the sign-in page gets a signed request");
  void go;

  // The sign-in form posts with the page's query, as the client plugin does.
  const signedIn = await fresh("/api/auth/sign-in/email", { method: "POST", headers: { accept: "application/json" }, body: { email, password, oauth_query: login.search.slice(1) } });
  assert.equal(signedIn.status, 200, await signedIn.clone().text());
  const { url } = await signedIn.json() as { url: string };
  const back = new URL(url);
  assert.equal(back.origin + back.pathname, hearthCallback);
  assert.equal(back.searchParams.get("state"), "s");

  const token = await auth.handler(new Request(new URL("/api/auth/oauth2/token", origin), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", authorization: `Basic ${Buffer.from(`hearth:${hearthSecret}`).toString("base64")}` },
    body: new URLSearchParams({ grant_type: "authorization_code", code: back.searchParams.get("code")!, redirect_uri: hearthCallback, code_verifier: verifier })
  }));
  assert.equal(token.status, 200, await token.clone().text());
  const { id_token: idToken } = await token.json() as { id_token: string };
  const config = await (await openid.GET()).json() as { issuer: string; jwks_uri: string };
  const keys = await (await auth.handler(new Request(config.jwks_uri))).json();
  const { payload } = await jwtVerify(idToken, createLocalJWKSet(keys), { issuer: config.issuer, audience: "hearth" });
  return payload;
}

test("an app signs in through the website's sign-in page, and the ID token says whether the email is confirmed", { skip }, async () => {
  const go = await signUp("tester@example.com");
  const before = await hearthSignIn(go, "tester@example.com");
  assert.equal(before.email, "tester@example.com");
  assert.equal(before.email_verified, false);
  assert.equal(before.nonce, "n");

  // The person asks for the confirmation email on the Account page and uses its link.
  const asked = await go("/api/auth/send-verification-email", { method: "POST", body: { email: "tester@example.com", callbackURL: "/app/account" } });
  assert.equal(asked.status, 200, await asked.clone().text());
  const mail = outbox.find((one) => one.to.includes("tester@example.com") && /Confirm your email/.test(one.subject));
  assert.ok(mail, "a confirmation email was sent");
  const link = new URL(/https?:\/\/\S+verify-email\S+/.exec(mail.text)![0]);
  const verified = await go(link.pathname + link.search);
  assert.ok(verified.status < 400, String(verified.status));

  const after = await hearthSignIn(go, "tester@example.com");
  assert.equal(after.email_verified, true);
  assert.equal(after.sub, before.sub, "the person's ID never changes");
});

test("signing up sends no email by itself", { skip }, async () => {
  const sent = outbox.length;
  await signUp("quiet@example.com");
  assert.equal(outbox.length, sent);
});

test("an account with nothing else is deleted after its email link, and an account with billing stays", { skip }, async () => {
  const go = await signUp("leaving@example.com");
  // An empty business profile, as the Account page makes, goes with the account.
  const leaver = (await db.query<{ id: string }>(`select id from public."user" where email = 'leaving@example.com'`)).rows[0]!;
  await db.query(`insert into public.customer_profiles (user_id, email) values ($1, 'leaving@example.com')`, [leaver.id]);
  const asked = await go("/api/auth/delete-user", { method: "POST", body: { callbackURL: "/" } });
  assert.equal(asked.status, 200, await asked.clone().text());
  const mail = outbox.find((one) => one.to.includes("leaving@example.com") && /deleting/.test(one.subject));
  assert.ok(mail, "a confirmation email was sent");
  const link = new URL(/https?:\/\/\S+delete-user\/callback\S+/.exec(mail.text)![0]);
  const done = await go(link.pathname + link.search);
  assert.ok(done.status < 400, String(done.status));
  assert.equal((await db.query(`select 1 from public."user" where email = 'leaving@example.com'`)).rowCount, 0);
  assert.equal((await db.query(`select 1 from public.customer_profiles where user_id = $1`, [leaver.id])).rowCount, 0);

  const stays = await signUp("customer@example.com");
  const user = (await db.query<{ id: string }>(`select id from public."user" where email = 'customer@example.com'`)).rows[0]!;
  await db.query(`insert into public.customer_profiles (id, user_id, email, stripe_customer_id) values ('11111111-1111-4111-8111-111111111111', $1, 'customer@example.com', 'cus_test')`, [user.id]);
  const sentBefore = outbox.length;
  await stays("/api/auth/delete-user", { method: "POST", body: { callbackURL: "/" } });
  assert.equal(outbox.length, sentBefore, "no deletion email for an account that has to stay");
  // Even with a link made some other way, the account stays.
  const token = "a".repeat(32);
  await db.query(`insert into public."verification" (id, identifier, value, "expiresAt", "createdAt", "updatedAt") values ('v1', $1, $2, now() + interval '1 hour', now(), now())`, [`delete-account-${token}`, user.id]);
  const refused = await stays(`/api/auth/delete-user/callback?token=${token}&callbackURL=%2F`);
  assert.equal(refused.status, 403);
  assert.equal((await db.query(`select 1 from public."user" where id = $1`, [user.id])).rowCount, 1);
});

test("an account whose business profile has records of its own stays, with no billing at all", { skip }, async () => {
  const stays = await signUp("connected@example.com");
  const user = (await db.query<{ id: string }>(`select id from public."user" where email = 'connected@example.com'`)).rows[0]!;
  await db.query(`insert into public.customer_profiles (id, user_id, email) values ('22222222-2222-4222-8222-222222222222', $1, 'connected@example.com')`, [user.id]);
  await db.query(`insert into public.square_connections (customer_id, merchant_id, access_token, refresh_token, square_environment) values ('22222222-2222-4222-8222-222222222222', 'm', 'a', 'r', 'sandbox')`);
  const { whyAccountIsKept } = await import("@/packages/identity/account-lifecycle");
  assert.match((await whyAccountIsKept(user.id)) ?? "", /support/);
  const sentBefore = outbox.length;
  await stays("/api/auth/delete-user", { method: "POST", body: { callbackURL: "/" } });
  assert.equal(outbox.length, sentBefore);
});
