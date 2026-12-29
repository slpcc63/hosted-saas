// "Login with Doxle" for the creative apps: Hearth's client settings, its registration, and the two new emails.
import assert from "node:assert/strict";
import test from "node:test";

import { createDeleteAccountContent, createVerifyEmailContent } from "../packages/identity/app-sign-in-content.ts";
import { ensureHearthClient, getHearthClientConfig, nextClientId, nextClientSecret, type HearthClientBody } from "../packages/identity/hearth-client.ts";

const secret = "s".repeat(40);

test("Hearth is registered only when both of its settings are present and sound", () => {
  assert.equal(getHearthClientConfig({}), null);
  assert.throws(() => getHearthClientConfig({ HEARTH_OAUTH_CLIENT_SECRET: secret }), /REDIRECT_URI/);
  assert.throws(() => getHearthClientConfig({ HEARTH_OAUTH_REDIRECT_URI: "https://hearth.example.com/auth/callback" }), /SECRET/);
  assert.throws(() => getHearthClientConfig({ HEARTH_OAUTH_CLIENT_SECRET: "short", HEARTH_OAUTH_REDIRECT_URI: "https://hearth.example.com/auth/callback" }), /32/);
  assert.throws(() => getHearthClientConfig({ HEARTH_OAUTH_CLIENT_SECRET: secret, HEARTH_OAUTH_REDIRECT_URI: "http://hearth.example.com/auth/callback" }), /https/);
  assert.throws(() => getHearthClientConfig({ HEARTH_OAUTH_CLIENT_SECRET: secret, HEARTH_OAUTH_REDIRECT_URI: "https://hearth.example.com/auth/callback?x=1" }), /query/);
  assert.deepEqual(getHearthClientConfig({ HEARTH_OAUTH_CLIENT_SECRET: ` ${secret} `, HEARTH_OAUTH_REDIRECT_URI: "https://hearth.example.com/auth/callback" }), {
    clientId: "hearth", clientSecret: secret, redirectUri: "https://hearth.example.com/auth/callback"
  });
  assert.ok(getHearthClientConfig({ HEARTH_OAUTH_CLIENT_SECRET: secret, HEARTH_OAUTH_REDIRECT_URI: "http://127.0.0.1:4100/auth/callback" }));
});

test("Hearth's client is registered once, with its own id and secret, and other clients keep random ones", async () => {
  const environment = { HEARTH_OAUTH_CLIENT_SECRET: secret, HEARTH_OAUTH_REDIRECT_URI: "https://hearth.example.com/auth/callback" };
  const made: { body: HearthClientBody; id: string; secret: string }[] = [];
  const registry = {
    find: async () => (made.length ? made[0] : null),
    create: async (body: HearthClientBody) => { made.push({ body, id: nextClientId(), secret: nextClientSecret() }); }
  };
  await ensureHearthClient(registry, environment);
  await ensureHearthClient(registry, environment);
  assert.equal(made.length, 1);
  assert.equal(made[0]!.id, "hearth");
  assert.equal(made[0]!.secret, secret);
  assert.deepEqual(made[0]!.body.redirect_uris, ["https://hearth.example.com/auth/callback"]);
  assert.equal(made[0]!.body.require_pkce, true);
  // Outside a registration, the provider gets nothing and makes its own random id and secret.
  assert.equal(nextClientId(), "");
  assert.equal(nextClientSecret(), "");
});

test("the confirmation and deletion emails carry their link and escape names", () => {
  const verify = createVerifyEmailContent({ displayName: "<b>Kim</b>", verifyUrl: "https://app.example.com/api/auth/verify-email?token=abc&callbackURL=%2F" });
  assert.match(verify.text, /verify-email\?token=abc/);
  assert.doesNotMatch(verify.html, /<b>Kim/);
  assert.match(verify.html, /&amp;callbackURL/);
  const remove = createDeleteAccountContent({ displayName: null, deleteUrl: 'https://app.example.com/api/auth/delete-user/callback?token=x" onclick="y' });
  assert.match(remove.text, /cannot be undone/);
  assert.doesNotMatch(remove.html, /onclick="y/);
});
