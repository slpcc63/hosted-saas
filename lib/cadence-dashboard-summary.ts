import type { DashboardContext, DashboardSummary } from "../packages/runtime-kit/dashboard.ts";

export type CadenceDashboardFacts = {
  readonly squareConnected: boolean;
  readonly calendarsTotal: number;
  readonly calendarsActive: number;
};

// Cadence's dashboard card: whether Square is connected and how many team calendars are live.
// Built only from the database (no Square calls), so the dashboard stays fast.
export function buildCadenceDashboardSummary(
  facts: CadenceDashboardFacts,
  context: Pick<DashboardContext, "appPath">
): DashboardSummary {
  const cadencePath = context.appPath("/calendar-sink");

  if (!facts.squareConnected) {
    return {
      extensionId: "calendar-sync",
      card: {
        title: "Cadence",
        description: "Square schedules in every calendar. Connect Square to start giving each team member a private calendar feed.",
        statusLabel: "Square not connected",
        stats: [],
        actions: [{ label: "Connect Square", href: cadencePath, primary: true }]
      }
    };
  }

  return {
    extensionId: "calendar-sync",
    card: {
      title: "Cadence",
      description:
        facts.calendarsTotal === 0
          ? "Square is connected. Create a calendar for each team member next."
          : "Each team member's Square shifts show up in their own calendar.",
      statusLabel: facts.calendarsActive > 0 ? "Calendars live" : "Set up",
      stats: [
        { label: "Calendars live", value: String(facts.calendarsActive) },
        { label: "Paused", value: String(facts.calendarsTotal - facts.calendarsActive) }
      ],
      actions: [
        {
          label: facts.calendarsTotal === 0 ? "Set up calendars" : "Open Cadence",
          href: cadencePath,
          primary: true
        }
      ]
    }
  };
}
