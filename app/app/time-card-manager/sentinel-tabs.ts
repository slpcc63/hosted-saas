// Which Sentinel tab a page visit shows. Pure, so it can be tested without a database.
// Saving a form sends you back with ?saved=… or ?error=…; those land on the tab the form lives on,
// so the form's own addresses (and the actions behind them) stay as they were.

export const sentinelTabs = [
  { id: "inbox", label: "Inbox" },
  // Only shown on Dry Run.
  { id: "outbox", label: "Outbox" },
  { id: "team", label: "Team" },
  { id: "rules", label: "Schedule & rules" },
  { id: "reports", label: "Reports" },
  { id: "settings", label: "Settings" }
] as const;

export type SentinelTab = (typeof sentinelTabs)[number]["id"];

const resultTabs: Record<string, SentinelTab> = {
  // Inbox
  approved: "inbox",
  rejected: "inbox",
  confirmation_resent: "inbox",
  review_invalid: "inbox",
  confirmation_resend_failed: "inbox",
  // Outbox
  dry_run_checked: "outbox",
  dry_run_check_problem: "outbox",
  // Team
  employees_synced: "team",
  employee_contact: "team",
  confirmation_sent: "team",
  employee_contact_invalid: "team",
  confirmation_employee_email_missing: "team",
  confirmation_period_invalid: "team",
  confirmation_duplicate: "team",
  confirmation_send_failed: "team",
  confirmation_subscription_missing: "team",
  // Schedule & rules
  settings: "rules",
  settings_manual_only: "rules",
  settings_sms_pending: "rules",
  schedule: "rules",
  schedule_removed: "rules",
  schedule_invalid: "rules",
  confirmation_settings: "rules",
  confirmation_settings_invalid: "rules",
  // Settings
  sender: "settings",
  sender_invalid: "settings",
  sender_subscription_missing: "settings",
  square_connection: "settings",
  test_email: "settings",
  missed_clock_out: "settings",
  square_scan_none: "settings",
  square_scan_sent: "settings"
};

export function isSentinelTab(value: string | undefined): value is SentinelTab {
  return sentinelTabs.some((tab) => tab.id === value);
}

export function pickSentinelTab(query: {
  tab?: string;
  saved?: string;
  error?: string;
  employee?: string;
  status?: string;
  periodStart?: string;
  periodEnd?: string;
}): SentinelTab {
  if (isSentinelTab(query.tab)) return query.tab;
  const result = query.saved ?? query.error;
  if (result) {
    if (resultTabs[result]) return resultTabs[result];
    if (result.startsWith("employee_sync")) return "team";
    if (
      result.startsWith("test_email") ||
      result.startsWith("missed_clock_out") ||
      result.startsWith("square_")
    ) {
      return "settings";
    }
  }
  if (query.employee || query.status || query.periodStart || query.periodEnd) return "reports";
  return "inbox";
}
