import type { DashboardAttentionItem, DashboardContext } from "../packages/runtime-kit/dashboard.ts";

export type SentinelAttentionFacts = {
  readonly hasPlan: boolean;
  readonly squareConnected: boolean;
  readonly squareMissingScopes: number;
  readonly answersToReview: number;
  readonly activeWithoutEmail: number;
};

// Sentinel's lines for the dashboard's "Needs your attention" list, most urgent first.
export function buildSentinelAttention(
  facts: SentinelAttentionFacts,
  context: Pick<DashboardContext, "appPath">
): DashboardAttentionItem[] {
  const sentinel = (tab: string) => `${context.appPath("/time-card-manager")}?tab=${tab}`;
  const items: DashboardAttentionItem[] = [];
  if (facts.answersToReview > 0) {
    items.push({
      message: `Sentinel: ${facts.answersToReview} ${facts.answersToReview === 1 ? "answer is" : "answers are"} waiting for your review.`,
      action: { label: "Review", href: sentinel("inbox"), primary: true }
    });
  }
  if (!facts.hasPlan) return items;
  if (!facts.squareConnected || facts.squareMissingScopes > 0) {
    items.push({
      message: facts.squareConnected
        ? "Sentinel needs more Square access before it can find missed punches."
        : "Sentinel can't find missed punches until Square is connected.",
      action: { label: facts.squareConnected ? "Reconnect Square" : "Connect Square", href: sentinel("settings") }
    });
  }
  if (facts.activeWithoutEmail > 0) {
    items.push({
      message: `Sentinel: ${facts.activeWithoutEmail} team ${facts.activeWithoutEmail === 1 ? "member has" : "members have"} no email, so Sentinel can't ask them about missed punches.`,
      action: { label: "Add emails", href: sentinel("team") }
    });
  }
  return items;
}
