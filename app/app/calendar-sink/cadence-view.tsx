import { PageHeader } from "@/components/doxle/page-header";
import type { SquareCalendarSinkEmployeeFeed } from "@/lib/square-calendar-sink";

import {
  createMissingSquareCalendarSinkFeedsAction,
  createSquareCalendarSinkFeedAction,
  deleteSquareCalendarSinkFeedAction,
  disconnectSquareCalendarSinkAction,
  resendSquareCalendarSinkFeedAction,
  rotateSquareCalendarSinkFeedAction,
  setSquareCalendarSinkEnabledAction
} from "./actions";
import { ConfirmBulkInvitationForm, CopyPrivateSetupLinkButton } from "./manager-controls";

type TeamMember = { id: string; given_name?: string; family_name?: string; email_address?: string };

export type CadenceViewProps = {
  connected: boolean;
  connectionError: string | null;
  missingScopes: string[];
  feeds: SquareCalendarSinkEmployeeFeed[];
  /** Square team members who don't have a calendar yet. */
  membersWithoutCalendar: TeamMember[];
  /** Builds the private setup page and feed addresses for a feed token. */
  links: (feedToken: string) => { setupUrl: string; feedUrl: string };
  messages: React.ReactNode;
};

function memberName(member: TeamMember) {
  return [member.given_name, member.family_name].filter(Boolean).join(" ") || member.id;
}

type RowStatus = { label: string; tone: "good" | "attention" | "neutral"; detail: string };

export function feedStatus(feed: SquareCalendarSinkEmployeeFeed): RowStatus {
  const shifts = `${feed.upcomingShiftCount} upcoming ${feed.upcomingShiftCount === 1 ? "shift" : "shifts"}`;
  if (!feed.enabled) return { label: "Paused", tone: "neutral", detail: "Their calendar shows nothing while paused." };
  const delivery = feed.lastDelivery;
  if (!delivery) return { label: "Link not sent", tone: "attention", detail: `${shifts} · setup link not sent yet` };
  if (delivery.status === "failed") {
    return { label: "Email failed", tone: "attention", detail: `${shifts} · couldn't email ${delivery.recipient ?? "them"}` };
  }
  if (delivery.status === "needs_contact") {
    return { label: "Needs email", tone: "attention", detail: `${shifts} · no email in Square, share the link yourself` };
  }
  if (delivery.status === "manual") return { label: "Live", tone: "good", detail: `${shifts} · link ready to share yourself` };
  return { label: "Live", tone: "good", detail: `${shifts} · setup emailed to ${delivery.recipient ?? "them"}` };
}

export function CadenceView({
  connected,
  connectionError,
  missingScopes,
  feeds,
  membersWithoutCalendar,
  links,
  messages
}: CadenceViewProps) {
  const squareReady = connected && missingScopes.length === 0;
  const live = feeds.filter((feed) => feed.enabled).length;
  const paused = feeds.length - live;
  const needsAttention = feeds.filter((feed) => feedStatus(feed).tone === "attention");
  const withEmail = membersWithoutCalendar.filter((member) => member.email_address).length;
  const missingEmail = membersWithoutCalendar.length - withEmail;

  return (
    <main className="shell dashboard doxle-page cadence-page">
      <PageHeader
        actions={
          squareReady && membersWithoutCalendar.length ? (
            <a className="pill primary" href="#add-calendars">
              + Add calendars
            </a>
          ) : null
        }
        description="Each team member gets their published Square shifts in their own calendar app. Square stays the source of truth."
        product="cadence"
        status={
          squareReady
            ? { label: `${live} ${live === 1 ? "calendar" : "calendars"} live`, tone: "good" }
            : { label: connected ? "Square needs attention" : "Square not connected", tone: "attention" }
        }
        title="Cadence"
      />

      {messages}

      {!squareReady ? (
        <section className="doxle-panel doxle-connect-panel">
          <h2>{connected ? "Reconnect Square" : "Connect Square to start"}</h2>
          <p className="doxle-panel-help">
            {connectionError === "authentication"
              ? "The saved Square connection stopped working. Reconnect to keep calendars up to date."
              : connected
                ? "Cadence needs permission to read published shifts and your team list."
                : "Cadence reads your published Square shifts and team list, then gives each person a private calendar link."}
          </p>
          <a className="pill primary" href="/api/integrations/square/connect?plugin=square-calendar-sink">
            {connected ? "Reconnect Square" : "Connect Square"}
          </a>
        </section>
      ) : null}

      {squareReady ? (
        <>
          {needsAttention.length || membersWithoutCalendar.length ? (
            <div className="doxle-banner attention">
              <div>
                {membersWithoutCalendar.length ? (
                  <>
                    <strong>
                      {membersWithoutCalendar.length} {membersWithoutCalendar.length === 1 ? "person doesn't" : "people don't"} have a
                      calendar yet.
                    </strong>{" "}
                  </>
                ) : null}
                {needsAttention.length ? (
                  <>
                    <strong>
                      {needsAttention.length} {needsAttention.length === 1 ? "calendar needs" : "calendars need"} a look
                    </strong>{" "}
                    (marked below).
                  </>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="doxle-stat-grid">
            <div className="doxle-stat">
              <strong>{live}</strong>
              Calendars live
            </div>
            <div className="doxle-stat">
              <strong>{membersWithoutCalendar.length}</strong>
              No calendar yet
            </div>
            <div className="doxle-stat">
              <strong>{paused}</strong>
              Paused
            </div>
          </div>
        </>
      ) : null}

      <section className="doxle-panel">
        <h2>Team calendars</h2>
        <p className="doxle-panel-help">
          Everyone in Square and where their calendar stands. Publish shifts in Square and calendars update on their own.
        </p>
        {feeds.length || membersWithoutCalendar.length ? (
          <div className="doxle-feed-rows">
            {feeds.map((feed) => {
              const status = feedStatus(feed);
              const { setupUrl, feedUrl } = links(feed.feedToken);
              return (
                <div className="doxle-feed-row" key={feed.id}>
                  <div className="doxle-feed-who">
                    <strong>{feed.teamMemberName}</strong>
                    <span>{status.detail}</span>
                  </div>
                  <span className={`doxle-chip ${status.tone}`}>{status.label}</span>
                  <div className="doxle-feed-actions">
                    {!feed.enabled ? (
                      <form action={setSquareCalendarSinkEnabledAction}>
                        <input name="feedId" type="hidden" value={feed.id} />
                        <input name="enabled" type="hidden" value="true" />
                        <button className="pill pill-button" type="submit">
                          Resume
                        </button>
                      </form>
                    ) : feed.emailAddress && status.tone === "attention" ? (
                      <form action={resendSquareCalendarSinkFeedAction}>
                        <input name="feedId" type="hidden" value={feed.id} />
                        <button className="pill primary pill-button" type="submit">
                          Resend email
                        </button>
                      </form>
                    ) : (
                      <CopyPrivateSetupLinkButton setupUrl={setupUrl} />
                    )}
                    <details className="doxle-more">
                      <summary>
                        More<span className="visually-hidden"> for {feed.teamMemberName}</span>
                      </summary>
                      <div className="doxle-more-panel">
                        <div className="doxle-field">
                          <label htmlFor={`setup-${feed.id}`}>Their private setup page</label>
                          <input id={`setup-${feed.id}`} readOnly value={setupUrl} />
                        </div>
                        <div className="doxle-more-links">
                          {feed.enabled ? (
                            <>
                              <a href={setupUrl} rel="noreferrer" target="_blank">
                                Open their setup page
                              </a>
                              <a href={feedUrl.replace(/^https?:/, "webcal:")}>Add to Apple Calendar on this device</a>
                            </>
                          ) : null}
                        </div>
                        {feed.emailAddress ? (
                          <form action={resendSquareCalendarSinkFeedAction}>
                            <input name="feedId" type="hidden" value={feed.id} />
                            <button className="doxle-menu-button" type="submit">
                              Resend setup email to {feed.emailAddress}
                            </button>
                          </form>
                        ) : (
                          <p className="doxle-field-help">No email in Square. Copy the link and send it yourself.</p>
                        )}
                        <form action={setSquareCalendarSinkEnabledAction}>
                          <input name="feedId" type="hidden" value={feed.id} />
                          <input name="enabled" type="hidden" value={feed.enabled ? "false" : "true"} />
                          <button className="doxle-menu-button" type="submit">
                            {feed.enabled ? "Pause calendar" : "Resume calendar"}
                          </button>
                        </form>
                        <form action={rotateSquareCalendarSinkFeedAction}>
                          <input name="feedId" type="hidden" value={feed.id} />
                          <button className="doxle-menu-button" type="submit">
                            Replace private link (old one stops working)
                          </button>
                        </form>
                        <details className="doxle-more-danger">
                          <summary>Delete calendar</summary>
                          <p className="doxle-field-help">Their setup page and calendar link stop working for good.</p>
                          <form action={deleteSquareCalendarSinkFeedAction}>
                            <input name="feedId" type="hidden" value={feed.id} />
                            <button className="pill pill-button calendar-danger-button" type="submit">
                              Delete {feed.teamMemberName}&apos;s calendar
                            </button>
                          </form>
                        </details>
                        <div className="doxle-field">
                          <label htmlFor={`ics-${feed.id}`}>Direct calendar address (ICS)</label>
                          <input id={`ics-${feed.id}`} readOnly value={feedUrl} />
                        </div>
                      </div>
                    </details>
                  </div>
                </div>
              );
            })}
            {squareReady
              ? membersWithoutCalendar.map((member) => (
                  <div className="doxle-feed-row" key={member.id}>
                    <div className="doxle-feed-who">
                      <strong>{memberName(member)}</strong>
                      <span>{member.email_address ?? "No email in Square"}</span>
                    </div>
                    <span className="doxle-chip neutral">No calendar</span>
                    <div className="doxle-feed-actions">
                      <form action={createSquareCalendarSinkFeedAction}>
                        <input name="teamMemberId" type="hidden" value={member.id} />
                        <input name="distributionMode" type="hidden" value={member.email_address ? "email" : "manual"} />
                        <button className="pill primary pill-button" type="submit">
                          {member.email_address ? "Create and email" : "Create link"}
                        </button>
                      </form>
                    </div>
                  </div>
                ))
              : null}
          </div>
        ) : (
          <p className="doxle-empty">
            {squareReady ? "No one in your Square team yet." : "Connect Square to see your team here."}
          </p>
        )}
      </section>

      {squareReady && membersWithoutCalendar.length ? (
        <section className="doxle-panel" id="add-calendars">
          <h2>Add calendars for everyone at once</h2>
          <p className="doxle-panel-help">
            {membersWithoutCalendar.length} {membersWithoutCalendar.length === 1 ? "person doesn't" : "people don't"} have a calendar yet.
            Setup emails contain only their private link, never schedule details.
          </p>
          <ConfirmBulkInvitationForm
            action={createMissingSquareCalendarSinkFeedsAction}
            calendarCount={membersWithoutCalendar.length}
            emailRecipientCount={withEmail}
            missingEmailCount={missingEmail}
          >
            <fieldset className="doxle-fieldset doxle-choice">
              <legend>How should they get their link?</legend>
              <label>
                <input defaultChecked name="distributionMode" type="radio" value="email" />
                <span>
                  <strong>Email it to them</strong>
                  <small>
                    {withEmail} will get an email.
                    {missingEmail
                      ? ` ${missingEmail} with no email in Square ${missingEmail === 1 ? "gets" : "get"} a link you share yourself.`
                      : ""}
                  </small>
                </span>
              </label>
              <label>
                <input name="distributionMode" type="radio" value="manual" />
                <span>
                  <strong>I&apos;ll share the links myself</strong>
                  <small>Creates every calendar without sending anything.</small>
                </span>
              </label>
            </fieldset>
            <details className="doxle-recipients">
              <summary>See who&apos;s included</summary>
              <ul>
                {membersWithoutCalendar.map((member) => (
                  <li key={member.id}>
                    <span>{memberName(member)}</span>
                    <span className={member.email_address ? "" : "doxle-missing"}>
                      {member.email_address || "No email, share the link yourself"}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
            <div className="doxle-form-actions">
              <button className="pill primary pill-button" type="submit">
                Create {membersWithoutCalendar.length} {membersWithoutCalendar.length === 1 ? "calendar" : "calendars"}
              </button>
            </div>
          </ConfirmBulkInvitationForm>
        </section>
      ) : null}

      {connected ? (
        <section className="doxle-panel">
          <div className="doxle-panel-head">
            <div>
              <h2>Square connection</h2>
              <p className="doxle-panel-help">
                {squareReady ? "Connected. Only published shifts are shared." : "Connected, but more access is needed."}
              </p>
            </div>
          </div>
          <details className="doxle-more-danger">
            <summary>Disconnect Square</summary>
            <p className="doxle-field-help">
              Removes only Cadence&apos;s access to Square and pauses every calendar. Sentinel keeps its own connection.
            </p>
            <form action={disconnectSquareCalendarSinkAction}>
              <button className="pill pill-button calendar-danger-button" type="submit">
                Disconnect Square and pause calendars
              </button>
            </form>
          </details>
        </section>
      ) : null}
    </main>
  );
}
