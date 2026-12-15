import "server-only";

import type { DashboardContext } from "@/packages/runtime-kit/dashboard";
import { db } from "@/lib/db";
import { buildCadenceAttention } from "@/lib/cadence-dashboard-attention";
import { buildCadenceDashboardSummary } from "@/lib/cadence-dashboard-summary";

// Read-only figures for Cadence's dashboard card. Reads no tokens and makes no Square calls.
// The pre-split Square connection row (no plugin id) belongs to Cadence, as in lib/square-connections.ts.
export async function getCadenceDashboardSummary(context: DashboardContext) {
  const [connection, feeds, deliveries] = await Promise.all([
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
    ),
    // Latest setup delivery per live calendar, for the "Needs your attention" list.
    db.query(
      `select count(*) filter (where latest.status = 'failed')::int as failed,
              count(*) filter (where latest.status = 'needs_contact')::int as needs_contact
       from public.square_calendar_sink_feeds feed
       join lateral (
         select status from public.square_calendar_sink_deliveries d
         where d.feed_id = feed.id
         order by d.created_at desc
         limit 1
       ) latest on true
       where feed.customer_id = $1 and feed.enabled and feed.team_member_id is not null`,
      [context.customerId]
    )
  ]);
  const squareConnected = connection.rows.length > 0;

  const summary = buildCadenceDashboardSummary(
    {
      squareConnected,
      calendarsTotal: Number(feeds.rows[0]?.total ?? 0),
      calendarsActive: Number(feeds.rows[0]?.active ?? 0)
    },
    context
  );
  return {
    ...summary,
    attention: buildCadenceAttention(
      {
        squareConnected,
        emailsFailed: Number(deliveries.rows[0]?.failed ?? 0),
        needsContact: Number(deliveries.rows[0]?.needs_contact ?? 0)
      },
      context
    )
  };
}
