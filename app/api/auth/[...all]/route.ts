import { auth } from "@/packages/identity/auth";
import { ensureHearth } from "@/packages/identity/hearth-registry";
import { toNextJsHandler } from "better-auth/next-js";

const handlers = toNextJsHandler(auth);

// Hearth's client is registered from its settings before the first sign-in request is answered.
export async function GET(request: Request) {
  await ensureHearth();
  return handlers.GET(request);
}

export async function POST(request: Request) {
  await ensureHearth();
  return handlers.POST(request);
}
