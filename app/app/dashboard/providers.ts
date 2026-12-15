import "server-only";

import type { DashboardProvider } from "@/packages/runtime-kit/dashboard";
import { getCadenceDashboardSummary } from "@/lib/cadence-dashboard";
import { getTimeCardManagerDashboardSummary } from "@/lib/square-time-card-manager-dashboard";

// The only place the hub dashboard connects to extensions: one summary provider per extension.
// The dashboard page itself imports no extension code. Each extension adds its own provider here.
export const dashboardProviders: readonly DashboardProvider[] = [
  getCadenceDashboardSummary,
  getTimeCardManagerDashboardSummary
];
