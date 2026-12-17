// Handoff is still being built (owner-approved plan, Dec 17, 2026). Its pages exist only outside
// production: QA and local development. In production every Handoff page answers "not found".
type Environment = Readonly<Record<string, string | undefined>>;

export function isHandoffPreviewEnabled(environment: Environment = process.env) {
  return environment.VERCEL_ENV !== "production";
}
