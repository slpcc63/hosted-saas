import assert from "node:assert/strict";
import test from "node:test";

import { getSmsLinkOrigin, parseSmsLinkOrigin } from "../lib/deployment.ts";
import { getApplicationRewritePath, isApplicationHostname } from "../lib/product-host.ts";

// Owner decision 2026-12-05: links in texts and every URL in the approved Twilio campaign stay on
// app.slpcc63.com and keep working after the app moves to app.doxleapps.com.
const movedProduction = {
  APP_SUBDOMAIN: "app",
  NEXT_PUBLIC_APP_URL: "https://app.doxleapps.com",
  NEXT_PUBLIC_ROOT_DOMAIN: "doxleapps.com",
  SMS_LINK_ORIGIN: "https://app.slpcc63.com"
} as unknown as NodeJS.ProcessEnv;

test("unset SMS_LINK_ORIGIN changes nothing", () => {
  const today = { NEXT_PUBLIC_APP_URL: "https://app.slpcc63.com" } as unknown as NodeJS.ProcessEnv;
  assert.equal(getSmsLinkOrigin(today), "https://app.slpcc63.com");
  assert.equal(isApplicationHostname("app.slpcc63.com", { NEXT_PUBLIC_ROOT_DOMAIN: "slpcc63.com" }), true);
  assert.equal(isApplicationHostname("app.doxleapps.com", { NEXT_PUBLIC_ROOT_DOMAIN: "slpcc63.com" }), false);
});

test("after the move, text links stay on the campaign address", () => {
  assert.equal(getSmsLinkOrigin(movedProduction), "https://app.slpcc63.com");
});

test("after the move, both addresses serve the app and the campaign paths", () => {
  for (const host of ["app.doxleapps.com", "app.slpcc63.com"]) {
    assert.equal(isApplicationHostname(host, movedProduction), true, host);
    assert.equal(
      getApplicationRewritePath("/time-card-response/abc", host, movedProduction),
      "/app/time-card-response/abc"
    );
  }
  assert.equal(isApplicationHostname("www.slpcc63.com", movedProduction), false);
  assert.equal(isApplicationHostname("", { SMS_LINK_ORIGIN: "" }), false);
});

test("only a plain https origin is accepted", () => {
  assert.equal(parseSmsLinkOrigin("https://app.slpcc63.com"), "https://app.slpcc63.com");
  assert.equal(parseSmsLinkOrigin("https://app.slpcc63.com/"), "https://app.slpcc63.com");
  assert.equal(parseSmsLinkOrigin("http://app.slpcc63.com"), null);
  assert.equal(parseSmsLinkOrigin("https://app.slpcc63.com/path"), null);
  assert.equal(parseSmsLinkOrigin("not a url"), null);
  assert.equal(parseSmsLinkOrigin(""), null);
});
