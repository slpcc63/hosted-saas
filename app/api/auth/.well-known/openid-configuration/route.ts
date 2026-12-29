import { auth } from "@/packages/identity/auth";

// The OpenID settings for "Login with Doxle". Better Auth keeps them server-only, so this route serves them.
export async function GET() {
  return Response.json(await auth.api.getOpenIdConfig(), {
    headers: { "cache-control": "public, max-age=300" }
  });
}
