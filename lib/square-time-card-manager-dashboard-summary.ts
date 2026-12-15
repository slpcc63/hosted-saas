import type { DashboardContext, DashboardSummary } from "../packages/runtime-kit/dashboard.ts";
import type { TimeCardManagerOverview } from "./square-time-card-manager.ts";

// Sentinel's dashboard card. Figures are as before PLAN 2.8; wording updated to the Doxle names
// (App UX step 3, Dec 2026). Pinned by tests/dashboard-registry.test.mts.
export function buildTimeCardManagerDashboardSummary(
  overview: TimeCardManagerOverview,
  context: Pick<DashboardContext, "appPath">
): DashboardSummary {
  const subscriptionsPath = context.appPath("/subscriptions");
  const timeCardPath = context.appPath("/time-card-manager");
  const entitlement = overview.entitlement;

  const nextRun = overview.nextRunLabel
    ? overview.automationLive
      ? overview.nextRunLabel
      : `${overview.nextRunLabel} (automatic checks not on yet)`
    : overview.automationLive
      ? "Automatic checks off"
      : "Automatic checks not on yet";

  return {
    extensionId: "time-card-manager",
    alert: overview.alertMessage
      ? {
          title: "Sentinel texts paused",
          message: overview.alertMessage,
          action: { label: "Manage subscription", href: subscriptionsPath }
        }
      : undefined,
    headlineStats: [
      { label: "Subscriptions", value: entitlement ? entitlement.packageName : "No Sentinel plan yet" },
      {
        label: "Billing",
        value: overview.currentUsage
          ? `${overview.currentUsage.textsSentCount}/${entitlement?.monthlyTextLimit ?? 0} texts used`
          : "No text usage yet"
      }
    ],
    card: {
      title: "Sentinel",
      description: entitlement
        ? `Sends by: ${overview.settings.notificationMode.replaceAll("_", " ")}`
        : "Catch missed punches before they pile up. Choose a plan to switch Sentinel on.",
      statusLabel: entitlement
        ? overview.textingLive
          ? sentenceCase(overview.delivery.effectiveMode.replaceAll("_", " "))
          : "Email on"
        : "No plan yet",
      stats: entitlement
        ? [
            { label: "Package", value: entitlement.packageName },
            { label: "Texts left", value: String(overview.delivery.textsRemaining) },
            { label: "Next check", value: nextRun },
            { label: "Email sender", value: overview.senderProfile.fromEmail }
          ]
        : [],
      actions: entitlement
        ? [
            { label: "Open Sentinel", href: timeCardPath, primary: true },
            { label: "Manage subscription", href: subscriptionsPath }
          ]
        : [{ label: "Choose a plan", href: subscriptionsPath, primary: true }]
    }
  };
}

function sentenceCase(text: string) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}
