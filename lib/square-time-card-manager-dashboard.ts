import "server-only";

import type { DashboardContext } from "@/packages/runtime-kit/dashboard";
import { db } from "@/lib/db";
import { buildSentinelAttention } from "@/lib/sentinel-dashboard-attention";
import { getTimeCardManagerOverview, getTimeCardManagerSquareStatus } from "@/lib/square-time-card-manager";
import { buildTimeCardManagerDashboardSummary } from "@/lib/square-time-card-manager-dashboard-summary";

export async function getTimeCardManagerDashboardSummary(context: DashboardContext) {
  const [overview, squareStatus, counts] = await Promise.all([
    getTimeCardManagerOverview(context.customerId),
    getTimeCardManagerSquareStatus(context.customerId),
    // Read-only counts for the "Needs your attention" list.
    db.query(
      `select
         (select count(*)::int from public.time_card_confirmation_requests
           where customer_id = $1 and status = 'responded') as to_review,
         (select count(*)::int from public.time_card_employee_contacts
           where customer_id = $1 and active and coalesce(email, '') = '') as without_email`,
      [context.customerId]
    )
  ]);

  return {
    ...buildTimeCardManagerDashboardSummary(overview, context),
    attention: buildSentinelAttention(
      {
        hasPlan: Boolean(overview.entitlement),
        squareConnected: squareStatus.connected,
        squareMissingScopes: squareStatus.missingScopes.length,
        answersToReview: Number(counts.rows[0]?.to_review ?? 0),
        activeWithoutEmail: Number(counts.rows[0]?.without_email ?? 0)
      },
      context
    )
  };
}
