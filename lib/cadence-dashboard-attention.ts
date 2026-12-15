import type { DashboardAttentionItem, DashboardContext } from "../packages/runtime-kit/dashboard.ts";

export type CadenceAttentionFacts = {
  readonly squareConnected: boolean;
  /** Calendars whose latest setup email failed. */
  readonly emailsFailed: number;
  /** Calendars whose team member has no email in Square and no link sent yet. */
  readonly needsContact: number;
};

// Cadence's lines for the dashboard's "Needs your attention" list. Read from the database only.
export function buildCadenceAttention(
  facts: CadenceAttentionFacts,
  context: Pick<DashboardContext, "appPath">
): DashboardAttentionItem[] {
  if (!facts.squareConnected) return [];
  const cadence = context.appPath("/calendar-sink");
  const items: DashboardAttentionItem[] = [];
  if (facts.emailsFailed > 0) {
    items.push({
      message: `Cadence: ${facts.emailsFailed} calendar setup ${facts.emailsFailed === 1 ? "email" : "emails"} didn't go through.`,
      action: { label: "Resend", href: cadence }
    });
  }
  if (facts.needsContact > 0) {
    items.push({
      message: `Cadence: ${facts.needsContact} ${facts.needsContact === 1 ? "person has" : "people have"} no email in Square. Send them their calendar link yourself.`,
      action: { label: "Copy links", href: cadence }
    });
  }
  return items;
}
