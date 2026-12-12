import "server-only";

import type { DashboardContext } from "@/packages/runtime-kit/dashboard";
import { db } from "@/lib/db";
import { buildCadenceDashboardSummary } from "@/lib/cadence-dashboard-summary";

// Read-only figures for Cadence's dashboard card. Reads no tokens and makes no Square calls.
// The pre-split Square connection row (no plugin id) belongs to Cadence, as in lib/square-connections.ts.
export async function getCadenceDashboardSummary(context: DashboardContext) {
  const [connection, feeds] = await Promise.all([
    db.query(
      `select 1 from public.square_connections
       where customer_id = $1 and (plugin_id = 'square-calendar-sink' or plugin_id is null)
       limit 1`,
      [context.customerId]
    ),
    db.query(
      `select count(*)::int as total, count(*) filter (where enabled)::int as active
       from public.square_calendar_sink_feeds
       where customer_id = $1 and team_member_id is not null`,
      [context.customerId]
    )
  ]);

  return buildCadenceDashboardSummary(
    {
      squareConnected: connection.rows.length > 0,
      calendarsTotal: Number(feeds.rows[0]?.total ?? 0),
      calendarsActive: Number(feeds.rows[0]?.active ?? 0)
    },
    context
  );
}
