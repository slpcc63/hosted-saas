import { headers } from "next/headers";

import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { requireCurrentCustomer } from "@/packages/identity/customers";
import { getPublicRouting } from "@/lib/request-routing";
import { getSquareCalendarSinkOverview } from "@/lib/square-calendar-sink";
import { CadenceView } from "./cadence-view";

export type CalendarSinkManagerPageProps = {
  searchParams?: Promise<{
    created?: string;
    error?: string;
    failed?: string;
    manual?: string;
    missing?: string;
    saved?: string;
    sent?: string;
  }>;
};

function distributionResultMessage(params: {
  created?: string;
  failed?: string;
  manual?: string;
  missing?: string;
  sent?: string;
}) {
  const created = Number(params.created ?? 0);
  const sent = Number(params.sent ?? 0);
  const manual = Number(params.manual ?? 0);
  const missing = Number(params.missing ?? 0);
  const failed = Number(params.failed ?? 0);
  const details = [
    sent ? `${sent} emailed` : null,
    manual ? `${manual} ready for manual sharing` : null,
    missing ? `${missing} missing an email address` : null,
    failed ? `${failed} email ${failed === 1 ? "failure" : "failures"}` : null
  ].filter(Boolean);

  return `${created} employee ${created === 1 ? "calendar" : "calendars"} created${details.length ? ` — ${details.join(", ")}` : ""}.`;
}

export async function CalendarSinkManagerPage({ searchParams }: CalendarSinkManagerPageProps) {
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/calendar-sink" : "/app/calendar-sink";
  const { customer } = await requireCurrentCustomer(redirectTo);
  const [overview, requestHeaders, params] = await Promise.all([
    getSquareCalendarSinkOverview(customer.id),
    headers(),
    searchParams
  ]);
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "hosted-saas.vercel.app";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
  const configuredTeamMemberIds = new Set(
    overview.feeds
      .map((feed) => feed.teamMemberId)
      .filter((teamMemberId): teamMemberId is string => Boolean(teamMemberId))
  );
  const availableTeamMembers = overview.teamMembers.filter(
    (member) => !configuredTeamMemberIds.has(member.id)
  );

  const subscriptionsPath = routing.appHost ? "/subscriptions" : "/app/subscriptions";

  const messages = (
    <div aria-live="polite" className="doxle-messages">
      {!overview.hasAccess ? (
        <p className="form-error">
          Cadence needs an active plan. Employee calendars are paused until you choose one.{" "}
          <a href={subscriptionsPath}>See plans</a>
        </p>
      ) : null}
      {params?.error === "subscription_required" && overview.hasAccess ? (
        <p className="form-error">That needs an active Cadence plan.</p>
      ) : null}
      {params?.saved === "feed_created" ? (
        <p className="form-success">{distributionResultMessage(params)}</p>
      ) : null}
      {params?.saved === "bulk_created" ? (
        <p className="form-success">{distributionResultMessage(params)}</p>
      ) : null}
      {params?.saved === "bulk_none" ? (
        <p className="form-success">Every active Square employee already has a calendar.</p>
      ) : null}
      {params?.saved === "square_connection" ? (
        <p className="form-success">Square connected successfully.</p>
      ) : null}
      {params?.saved === "disconnected" ? (
        <p className="form-success">Square disconnected. Every employee calendar feed is now paused.</p>
      ) : null}
      {params?.saved === "already_disconnected" ? (
        <p className="form-success">Square was already disconnected. Every employee calendar feed is paused.</p>
      ) : null}
      {params?.saved === "feed_rotated" ? (
        <p className="form-success">A new private address was created. Give the employee their new setup page.</p>
      ) : null}
      {params?.saved === "feed_disabled" ? (
        <p className="form-success">Employee calendar paused. Its feed now returns Not Found.</p>
      ) : null}
      {params?.saved === "feed_enabled" ? (
        <p className="form-success">Employee calendar enabled.</p>
      ) : null}
      {params?.saved === "feed_deleted" ? (
        <p className="form-success">Employee calendar deleted. Its private addresses no longer work.</p>
      ) : null}
      {params?.saved === "feed_resent" && Number(params.sent ?? 0) > 0 ? (
        <p className="form-success">Setup email sent. The employee can use the same private setup page.</p>
      ) : null}
      {params?.saved === "feed_resent" && Number(params.failed ?? 0) > 0 ? (
        <p className="form-error">The setup email could not be sent. Try again, or use Copy link in their row and send it yourself.</p>
      ) : null}
      {params?.saved === "feed_resent" && Number(params.missing ?? 0) > 0 ? (
        <p className="form-error">This employee has no email address in Square. Copy the private setup link and share it directly.</p>
      ) : null}
      {params?.error === "team_member_required" ? (
        <p className="form-error">Choose an employee from the Square roster.</p>
      ) : null}
      {params?.error === "feed_required" ? (
        <p className="form-error">Choose an employee calendar to manage.</p>
      ) : null}
      {params?.error === "square_disconnect_failed" ? (
        <p className="form-error">Square could not be disconnected. The saved connection and employee feed access were left unchanged.</p>
      ) : null}
    </div>
  );

  return (
    <>
      <SiteHeader appMode />
      <CadenceView
        connected={overview.connected}
        connectionError={overview.connectionError}
        feeds={overview.feeds}
        links={(feedToken) => ({
          feedUrl: `${protocol}://${host}/api/calendar/square/${feedToken}`,
          setupUrl: `${protocol}://${host}${routing.appHost ? "" : "/app"}/calendar-sink/subscribe/${feedToken}`
        })}
        membersWithoutCalendar={availableTeamMembers}
        messages={messages}
        missingScopes={overview.missingScopes}
      />
      <AppFooter />
    </>
  );
}
