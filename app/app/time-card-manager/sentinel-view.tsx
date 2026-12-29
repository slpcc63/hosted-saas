import {
  addTimeCardManagerScheduleEntryAction,
  removeTimeCardManagerScheduleEntryAction,
  resendTimeCardConfirmationRequestAction,
  reviewTimeCardConfirmationRequestAction,
  saveTimeCardConfirmationSettingsAction,
  saveTimeCardEmployeeContactAction,
  saveTimeCardManagerSenderAction,
  saveTimeCardManagerSettingsAction,
  scanSquareMissedClockOutsAction,
  sendTimeCardConfirmationRequestAction,
  sendTimeCardManagerMissedClockOutEmailAction,
  sendTimeCardManagerTestEmailAction,
  syncTimeCardEmployeesAction
} from "@/app/app/actions";
import { ConfirmFormSubmit } from "@/components/confirm-form-submit";
import { PageHeader } from "@/components/doxle/page-header";
import { getManagedSenderDomain } from "@/lib/email";
import { getOutbox, prepareSentinelAccount } from "@/lib/sentinel-delivery";
import type { getPublicRouting } from "@/lib/request-routing";
import {
  getTimeCardManagerOverview,
  getTimeCardManagerSquareStatus,
  isTimeCardManagerAutomationLive
} from "@/lib/square-time-card-manager";
import { buildDefaultManualConfirmationPeriod } from "@/lib/time-card-confirmation-schedule";
import {
  getOrCreateTimeCardConfirmationSettings,
  getTimeCardConfirmationAuditEvents,
  getTimeCardConfirmationRequests,
  getTimeCardConfirmationRuns,
  getTimeCardEmployeeContacts
} from "@/lib/time-card-email-workflow";
import { isMissingPunchWorkflowLive } from "@/lib/time-card-missing-punch-workflow";
import { filterTimeCardConfirmationRequests, isTimeCardRequestOverdue } from "@/lib/time-card-report";
import { isTimeCardSmsLive } from "@/lib/twilio";
import { getActiveSubscriptionForProduct } from "@/packages/billing/subscriptions";

import { SentinelMessages } from "./sentinel-messages";
import { SentinelOutbox } from "./sentinel-outbox";
import { buildSentinelSetup } from "./sentinel-setup";
import { type SentinelTab, sentinelTabs } from "./sentinel-tabs";

export type SentinelQuery = {
  count?: string;
  employee?: string;
  error?: string;
  periodEnd?: string;
  periodStart?: string;
  saved?: string;
  status?: string;
  tab?: string;
};

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const timezones = [
  { value: "America/Los_Angeles", label: "Pacific Time" },
  { value: "America/Denver", label: "Mountain Time" },
  { value: "America/Chicago", label: "Central Time" },
  { value: "America/New_York", label: "Eastern Time" }
];

function formatClock(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  if (Number.isNaN(hour)) return value;
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    new Date(Date.UTC(2026, 0, 1, hour, minute || 0))
  );
}

function timezoneLabel(value: string) {
  return timezones.find((zone) => zone.value === value)?.label ?? value;
}

function formatDay(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

function formatRange(start: string, end: string) {
  return start === end ? formatDay(start) : `${formatDay(start)} to ${formatDay(end)}`;
}

function sentenceCase(text: string) {
  const plain = text.replaceAll("_", " ");
  return plain ? plain[0].toUpperCase() + plain.slice(1) : plain;
}

export async function SentinelView({
  customerId,
  query,
  routing,
  tab: requestedTab
}: {
  customerId: string;
  query: SentinelQuery;
  routing: Awaited<ReturnType<typeof getPublicRouting>>;
  tab: SentinelTab;
}) {
  const appPath = (path: string) => (routing.appHost ? path : `/app${path}`);
  const sentinelPath = appPath("/time-card-manager");
  // Forms keep the address they always returned to, so the actions behind them don't change.
  const settingsReturn = sentinelPath;
  const workflowReturn = appPath("/time-card-manager/responses");
  const subscriptionsPath = appPath("/subscriptions");
  const level = await prepareSentinelAccount(customerId);
  const dryRun = level.mode === "dry_run";
  const levelEnded = level.mode === "stopped";
  const tab = requestedTab === "outbox" && !dryRun ? "inbox" : requestedTab;
  const outbox = dryRun && tab === "outbox" ? await getOutbox(customerId) : null;
  const squareConnectHref = "/api/integrations/square/connect?plugin=square-time-card-manager";

  const [overview, squareStatus, employees, requests, auditEvents, runs, confirmationSettings, subscription] =
    await Promise.all([
      getTimeCardManagerOverview(customerId),
      getTimeCardManagerSquareStatus(customerId),
      getTimeCardEmployeeContacts(customerId),
      getTimeCardConfirmationRequests(customerId, 250),
      getTimeCardConfirmationAuditEvents(customerId),
      getTimeCardConfirmationRuns(customerId),
      getOrCreateTimeCardConfirmationSettings(customerId),
      getActiveSubscriptionForProduct({ customerId, productSlug: "square-time-card-manager" })
    ]);

  const now = new Date();
  const automationLive = isTimeCardManagerAutomationLive();
  const missingPunchLive = dryRun || isMissingPunchWorkflowLive();
  const smsLive = isTimeCardSmsLive();
  const awaitingReview = requests.filter((request) => request.status === "responded");
  const waitingOnEmployees = requests.filter(
    (request) => request.status === "pending" || request.status === "delivery_failed"
  );
  const overdueCount = requests.filter((request) => isTimeCardRequestOverdue(request, now)).length;
  const activeEmployees = employees.filter((employee) => employee.active);
  const emailReadyCount = activeEmployees.filter((employee) => employee.email).length;
  const squareReady = squareStatus.connected && squareStatus.missingScopes.length === 0;

  const setup = buildSentinelSetup({
    hasPlan: Boolean(subscription),
    planName: overview.entitlement?.packageName ?? null,
    squareConnected: squareStatus.connected,
    squareMissingScopes: squareStatus.missingScopes.length,
    activeEmployees: activeEmployees.length,
    employeesWithEmail: emailReadyCount,
    checkTimes: overview.scheduleEntries.length,
    missingPunchRulesOn: confirmationSettings.automationEnabled
  });
  const setupTargets = {
    subscriptions: subscriptionsPath,
    square: squareConnectHref,
    team: `${sentinelPath}?tab=team`,
    rules: `${sentinelPath}?tab=rules`,
    settings: `${sentinelPath}?tab=settings`
  };
  const showSetup = tab === "inbox" && !setup.complete;

  const status = !setup.complete
    ? { label: `Setup ${setup.doneCount} of ${setup.total}`, tone: "attention" as const }
    : !subscription
    ? { label: levelEnded ? "Ended" : "No plan yet", tone: "attention" as const }
    : !squareReady
      ? { label: "Square needs attention", tone: "attention" as const }
      : dryRun
        ? { label: "Dry Run: nothing is sent", tone: "neutral" as const }
        : { label: level.level === "preview" ? "Preview: live and free" : "Plan active", tone: "good" as const };

  return (
    <main className="shell dashboard doxle-page sentinel-page">
      <PageHeader
        description="Sentinel spots missed clock-ins and clock-outs in Square, asks the employee for their real times by email, and sends the answers to you to approve."
        product="sentinel"
        status={status}
        title="Sentinel"
      >
        <nav aria-label="Sentinel sections" className="doxle-tabs">
          {sentinelTabs.filter((item) => item.id !== "outbox" || dryRun).map((item) => (
            <a
              aria-current={item.id === tab ? "page" : undefined}
              href={`${sentinelPath}?tab=${item.id}`}
              key={item.id}
            >
              {item.label}
              {item.id === "inbox" && awaitingReview.length ? (
                <span className="doxle-tab-count">{awaitingReview.length}</span>
              ) : null}
            </a>
          ))}
        </nav>
      </PageHeader>

      <SentinelMessages count={query.count} dryRun={dryRun} error={query.error} saved={query.saved} />

      {dryRun && tab !== "outbox" ? (
        <div className="doxle-banner">
          <div>
            <strong>You&apos;re on Dry Run.</strong> Sentinel works on your real Square data, but no email or
            text goes out and Square is never changed.
          </div>
          <a className="pill primary" href={`${sentinelPath}?tab=outbox`}>
            See what would have sent
          </a>
        </div>
      ) : null}
      {level.level === "preview" && !levelEnded ? (
        <div className="doxle-banner">
          <div>
            <strong>You&apos;re on Preview.</strong> Sentinel is live, and it&apos;s free
            {level.accessEndsAt
              ? ` until ${level.accessEndsAt.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: confirmationSettings.timezone })}.`
              : "."}
          </div>
          {level.accessEndsAt ? (
            <a className="pill" href={subscriptionsPath}>
              See plans
            </a>
          ) : null}
        </div>
      ) : null}

      {!subscription && !showSetup ? (
        <div className="doxle-banner attention">
          <div>
            {levelEnded ? (
              <>
                <strong>Your {level.level === "preview" ? "Preview" : "Dry Run"} has ended.</strong> Sentinel has
                stopped. Your team and settings are saved for when you choose a plan.
              </>
            ) : (
              <>
                <strong>Choose a plan to start sending.</strong> Until then you can set up your team and look
                around, but Sentinel won&apos;t email anyone.
              </>
            )}
          </div>
          <a className="pill primary" href={subscriptionsPath}>
            See plans
          </a>
        </div>
      ) : null}
      {subscription && !squareReady && tab !== "settings" && !showSetup ? (
        <div className="doxle-banner attention">
          <div>
            <strong>{squareStatus.connected ? "Square needs more access." : "Connect Square."}</strong> Sentinel
            can&apos;t find missed punches until it can read your Square timecards.
          </div>
          <a className="pill primary" href={squareConnectHref}>
            {squareStatus.connected ? "Reconnect Square" : "Connect Square"}
          </a>
        </div>
      ) : null}
      {overview.alertMessage ? (
        <div className="doxle-banner attention">
          <div>
            <strong>
              {overview.delivery.textingBlockedReason === "quota_exhausted" ? "Text limit reached." : "Email only for now."}
            </strong>{" "}
            {overview.alertMessage}
          </div>
          <a className="pill" href={subscriptionsPath}>
            Manage plan
          </a>
        </div>
      ) : null}

      {showSetup ? (
        <section aria-labelledby="setup-heading" className="doxle-panel doxle-setup">
          <h2 id="setup-heading">Get Sentinel running</h2>
          <p className="doxle-panel-help">Do these in order. Each one takes a minute or two.</p>
          <ol className="doxle-setup-steps">
            {setup.steps.map((step, index) => (
              <li
                className={`doxle-setup-step${step.done ? " done" : ""}${step.id === setup.next ? " current" : ""}`}
                key={step.id}
              >
                <span aria-hidden="true" className="doxle-setup-mark">
                  {step.done ? "✓" : index + 1}
                </span>
                <div className="doxle-setup-text">
                  <strong>
                    {step.title}
                    {step.done ? <span className="visually-hidden"> (done)</span> : null}
                  </strong>
                  <span>{step.detail}</span>
                </div>
                {step.done && step.id !== "plan" ? null : (
                  <a
                    className={step.id === setup.next ? "pill primary" : step.done ? "doxle-text-link" : "pill"}
                    href={setupTargets[step.action.target]}
                  >
                    {step.action.label}
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {outbox ? (
        <SentinelOutbox
          counts={outbox.counts}
          lastCheckAt={level.lastCheckAt}
          lastCheckProblem={level.lastCheckProblem}
          messages={outbox.messages}
          returnTo={sentinelPath}
          squareConnectHref={squareConnectHref}
          squareReady={squareReady}
          timezone={confirmationSettings.timezone}
        />
      ) : null}

      {tab === "inbox" ? (
        <>
          <div className="doxle-stat-grid">
            <div className="doxle-stat">
              <strong>{awaitingReview.length}</strong>
              Waiting for your review
            </div>
            <div className="doxle-stat">
              <strong>{waitingOnEmployees.length}</strong>
              Waiting on employees
            </div>
            <div className="doxle-stat">
              <strong>{overdueCount}</strong>
              Overdue
            </div>
          </div>

          <section className="doxle-panel">
            <h2>Waiting for your review</h2>
            <p className="doxle-panel-help">
              Employees told us their real times. Approve to accept them, or reject.
            </p>
            {awaitingReview.length ? (
              <div className="doxle-rows">
                {awaitingReview.map((request) => (
                  <details className="doxle-row-card" key={request.id}>
                    <summary>
                      <span className="doxle-row-name">{request.employeeName}</span>
                      <span className="doxle-row-detail">{formatRange(request.periodStart, request.periodEnd)}</span>
                      <span className="doxle-row-detail">
                        {request.responseCode === "a"
                          ? "Says they didn't work"
                          : `Says ${formatDay(request.reportedShiftDate)}, ${formatClock(request.reportedTimeIn ?? "")} to ${formatClock(request.reportedTimeOut ?? "")}`}
                      </span>
                      <span className="pill primary doxle-row-action">Review</span>
                    </summary>
                    <form action={reviewTimeCardConfirmationRequestAction} className="doxle-form doxle-row-form">
                      <input name="redirectTo" type="hidden" value={workflowReturn} />
                      <input name="requestId" type="hidden" value={request.id} />
                      {request.responseNote ? (
                        <p className="doxle-quote">
                          <strong>Their note:</strong> {request.responseNote}
                        </p>
                      ) : null}
                      {request.responseCode === "b" ? (
                        <fieldset className="doxle-fieldset">
                          <legend>Times to approve (change them if needed)</legend>
                          <div className="doxle-field-row">
                            <div className="doxle-field">
                              <label htmlFor={`date-${request.id}`}>Shift date</label>
                              <input
                                defaultValue={request.reportedShiftDate ?? ""}
                                id={`date-${request.id}`}
                                name="shiftDate"
                                type="date"
                              />
                            </div>
                            <div className="doxle-field">
                              <label htmlFor={`in-${request.id}`}>Time in</label>
                              <input defaultValue={request.reportedTimeIn ?? ""} id={`in-${request.id}`} name="timeIn" type="time" />
                            </div>
                            <div className="doxle-field">
                              <label htmlFor={`out-${request.id}`}>Time out</label>
                              <input
                                defaultValue={request.reportedTimeOut ?? ""}
                                id={`out-${request.id}`}
                                name="timeOut"
                                type="time"
                              />
                            </div>
                          </div>
                        </fieldset>
                      ) : null}
                      <div className="doxle-field">
                        <label htmlFor={`note-${request.id}`}>Your note (optional)</label>
                        <textarea id={`note-${request.id}`} maxLength={2000} name="managerNote" rows={2} />
                      </div>
                      <div className="doxle-form-actions">
                        <button className="pill primary pill-button" name="decision" type="submit" value="approved">
                          Approve
                        </button>
                        <button className="pill pill-button" name="decision" type="submit" value="rejected">
                          Reject
                        </button>
                      </div>
                    </form>
                  </details>
                ))}
              </div>
            ) : (
              <p className="doxle-empty">Nothing to review right now.</p>
            )}
          </section>

          <section className="doxle-panel">
            <h2>Waiting on employees</h2>
            <p className="doxle-panel-help">
              {dryRun
                ? "Sentinel would have asked these people. To try the next step, open a message in your Outbox and answer it as the employee."
                : "We've asked these people for their times. You can send a reminder."}
            </p>
            {waitingOnEmployees.length ? (
              <div className="doxle-table-wrap">
                <table className="doxle-table">
                  <thead>
                    <tr>
                      <th scope="col">Employee</th>
                      <th scope="col">Shifts</th>
                      <th scope="col">Asked</th>
                      <th scope="col">Status</th>
                      <th scope="col">
                        <span className="visually-hidden">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {waitingOnEmployees.map((request) => {
                      const overdue = isTimeCardRequestOverdue(request, now);
                      const failed = request.status === "delivery_failed";
                      return (
                        <tr key={request.id}>
                          <th scope="row">{request.employeeName}</th>
                          <td>{formatRange(request.periodStart, request.periodEnd)}</td>
                          <td>
                            {request.sentAt ? request.sentAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Not sent"}
                            {request.reminderCount
                              ? ` · ${request.reminderCount} reminder${request.reminderCount === 1 ? "" : "s"}`
                              : ""}
                          </td>
                          <td>
                            <span className={`doxle-chip ${failed || overdue ? "attention" : "neutral"}`}>
                              {failed ? "Email failed" : overdue ? "Overdue" : dryRun ? "In your Outbox" : "Email sent"}
                            </span>
                          </td>
                          <td className="doxle-table-action">
                            <form action={resendTimeCardConfirmationRequestAction}>
                              <input name="redirectTo" type="hidden" value={workflowReturn} />
                              <input name="requestId" type="hidden" value={request.id} />
                              {subscription ? (
                                <ConfirmFormSubmit
                                  action="resend_confirmation"
                                  buttonClassName="pill pill-button"
                                  buttonLabel={failed ? "Retry email" : "Send reminder"}
                                  confirmLabel={failed ? "Retry email now" : "Send reminder now"}
                                  employeeEmail={request.employeeEmail}
                                  employeeName={request.employeeName}
                                  periodEnd={request.periodEnd}
                                  periodStart={request.periodStart}
                                />
                              ) : null}
                            </form>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="doxle-empty">No one owes you an answer.</p>
            )}
          </section>
        </>
      ) : null}

      {tab === "team" ? (
        <section className="doxle-panel">
          <div className="doxle-panel-head">
            <div>
              <h2>Your team</h2>
              <p className="doxle-panel-help">
                Names come from Square. Add an email for each person so Sentinel can ask them about missed punches.{" "}
                {activeEmployees.length} active · {emailReadyCount} with email.
              </p>
            </div>
            <form action={syncTimeCardEmployeesAction}>
              <input name="redirectTo" type="hidden" value={workflowReturn} />
              <button className="pill primary pill-button" type="submit">
                Update from Square
              </button>
            </form>
          </div>
          {employees.length ? (
            <div className="doxle-rows">
              {employees.map((employee) => {
                const defaultPeriod = buildDefaultManualConfirmationPeriod(now, confirmationSettings.timezone);
                return (
                  <details className="doxle-row-card" key={employee.id}>
                    <summary>
                      <span className="doxle-row-name">{employee.displayName}</span>
                      <span className="doxle-row-detail">{employee.email ?? "No email yet"}</span>
                      <span
                        className={`doxle-chip ${!employee.active ? "neutral" : employee.email ? "good" : "attention"}`}
                      >
                        {!employee.active
                          ? "Not active in Square"
                          : employee.smsConsentStatus === "opted_in"
                            ? "Email and text"
                            : employee.email
                              ? "Ready"
                              : "Needs email"}
                      </span>
                      <span className="pill doxle-row-action">Edit</span>
                    </summary>
                    <div className="doxle-row-body">
                      <form action={saveTimeCardEmployeeContactAction} className="doxle-form">
                        <input name="redirectTo" type="hidden" value={workflowReturn} />
                        <input name="employeeId" type="hidden" value={employee.id} />
                        <div className="doxle-field-row">
                          <div className="doxle-field">
                            <label htmlFor={`email-${employee.id}`}>Email</label>
                            <input
                              defaultValue={employee.email ?? ""}
                              id={`email-${employee.id}`}
                              name="email"
                              type="email"
                            />
                          </div>
                          <div className="doxle-field">
                            <label htmlFor={`tz-${employee.id}`}>Time zone</label>
                            <input defaultValue={employee.timezone} id={`tz-${employee.id}`} name="timezone" />
                          </div>
                        </div>
                        {employee.smsConsentStatus === "opted_in" && employee.phone ? (
                          <p className="doxle-field-help">Agreed to texts at the number ending {employee.phone.slice(-4)}.</p>
                        ) : null}
                        <div className="doxle-form-actions">
                          <button className="pill primary pill-button" type="submit">
                            Save
                          </button>
                        </div>
                      </form>

                      {employee.active && employee.email ? (
                        <form action={sendTimeCardConfirmationRequestAction} className="doxle-form doxle-subform">
                          <h3>Ask {employee.displayName.split(" ")[0]} to confirm their times</h3>
                          <input name="redirectTo" type="hidden" value={workflowReturn} />
                          <input name="employeeId" type="hidden" value={employee.id} />
                          <div className="doxle-field-row">
                            <div className="doxle-field">
                              <label htmlFor={`start-${employee.id}`}>From</label>
                              <input
                                defaultValue={defaultPeriod.periodStart}
                                id={`start-${employee.id}`}
                                name="periodStart"
                                type="date"
                              />
                            </div>
                            <div className="doxle-field">
                              <label htmlFor={`end-${employee.id}`}>To</label>
                              <input
                                defaultValue={defaultPeriod.periodEnd}
                                id={`end-${employee.id}`}
                                name="periodEnd"
                                type="date"
                              />
                            </div>
                          </div>
                          {subscription ? (
                            <div className="doxle-form-actions">
                              <ConfirmFormSubmit
                                action="send_confirmation"
                                buttonClassName="pill pill-button"
                                buttonLabel={smsLive && employee.smsConsentStatus === "opted_in" ? "Send email and text" : "Send request"}
                                confirmLabel={smsLive && employee.smsConsentStatus === "opted_in" ? "Send email and text now" : "Send email now"}
                                employeeEmail={employee.email}
                                employeeName={employee.displayName}
                                periodEnd={defaultPeriod.periodEnd}
                                periodStart={defaultPeriod.periodStart}
                              />
                            </div>
                          ) : (
                            <p className="doxle-field-help">Choose a plan to send requests.</p>
                          )}
                        </form>
                      ) : null}
                    </div>
                  </details>
                );
              })}
            </div>
          ) : (
            <p className="doxle-empty">
              No one here yet. Press &quot;Update from Square&quot; to bring in your team.
            </p>
          )}
        </section>
      ) : null}

      {tab === "rules" ? (
        <div className="doxle-two-col">
          <div className="doxle-stack">
            <section className="doxle-panel">
              <h2>When Sentinel checks Square</h2>
              <p className="doxle-panel-help">
                Sentinel looks for missed clock-outs at these times each week.
              </p>
              {overview.scheduleEntries.length ? (
                <div className="doxle-table-wrap">
                  <table className="doxle-table">
                    <thead>
                      <tr>
                        <th scope="col">Day</th>
                        <th scope="col">Time</th>
                        <th scope="col">
                          <span className="visually-hidden">Action</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.scheduleEntries.map((entry) => (
                        <tr key={entry.id}>
                          <th scope="row">{weekdays[entry.dayOfWeek] ?? "Day"}</th>
                          <td>
                            {formatClock(entry.runTimeLocal)} {timezoneLabel(entry.timezone)}
                          </td>
                          <td className="doxle-table-action">
                            <form action={removeTimeCardManagerScheduleEntryAction}>
                              <input name="redirectTo" type="hidden" value={settingsReturn} />
                              <input name="scheduleEntryId" type="hidden" value={entry.id} />
                              <button className="pill pill-button" type="submit">
                                Remove
                              </button>
                            </form>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="doxle-empty">No check times yet.</p>
              )}
              {overview.entitlement ? (
                <form action={addTimeCardManagerScheduleEntryAction} className="doxle-form doxle-subform">
                  <h3>Add a check time</h3>
                  <input name="redirectTo" type="hidden" value={settingsReturn} />
                  <div className="doxle-field-row">
                    <div className="doxle-field">
                      <label htmlFor="check-day">Day</label>
                      <select defaultValue="1" id="check-day" name="dayOfWeek">
                        {weekdays.map((day, index) => (
                          <option key={day} value={index}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="doxle-field">
                      <label htmlFor="check-time">Time</label>
                      <input defaultValue="09:00" id="check-time" name="runTimeLocal" type="time" />
                    </div>
                    <div className="doxle-field">
                      <label htmlFor="check-zone">Time zone</label>
                      <select defaultValue="America/Los_Angeles" id="check-zone" name="timezone">
                        {timezones.map((zone) => (
                          <option key={zone.value} value={zone.value}>
                            {zone.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="doxle-form-actions">
                    <button className="pill pill-button" type="submit">
                      Add check time
                    </button>
                  </div>
                </form>
              ) : null}

              {overview.entitlement ? (
                <form action={saveTimeCardManagerSettingsAction} className="doxle-form doxle-subform">
                  <h3>How Sentinel contacts people</h3>
                  <input name="redirectTo" type="hidden" value={settingsReturn} />
                  <div className="doxle-field">
                    <label htmlFor="notification-mode">Send by</label>
                    <select defaultValue={overview.settings.notificationMode} id="notification-mode" name="notificationMode">
                      <option value="email_only">Email only</option>
                      <option disabled={!overview.textingLive} value="text_only">
                        Text only{!overview.textingLive ? " (coming later)" : ""}
                      </option>
                      <option disabled={!overview.textingLive} value="email_and_text">
                        Email and text{!overview.textingLive ? " (coming later)" : ""}
                      </option>
                    </select>
                    {!overview.textingLive ? (
                      <p className="doxle-field-help">Text messages come in a later release.</p>
                    ) : !overview.entitlement.textingEnabled ? (
                      <p className="doxle-field-help">Your plan doesn&apos;t include texts, so Sentinel sends email only.</p>
                    ) : null}
                  </div>
                  <label className="checkbox-row doxle-switch-row">
                    <input
                      defaultChecked={overview.settings.automationEnabled}
                      disabled={!overview.automationLive}
                      name="automationEnabled"
                      type="checkbox"
                    />
                    <span>
                      <strong>Run the checks above automatically</strong>
                      <small>
                        {overview.automationLive
                          ? "Off means nothing runs on its own."
                          : "Automatic checks aren't available yet. You can still check by hand in Settings."}
                      </small>
                    </span>
                  </label>
                  <div className="doxle-form-actions">
                    <button className="pill primary pill-button" type="submit">
                      Save
                    </button>
                  </div>
                </form>
              ) : null}
            </section>

            <section className="doxle-panel">
              <h2>When a punch is missing</h2>
              <p className="doxle-panel-help">What Sentinel does, step by step.</p>
              <form action={saveTimeCardConfirmationSettingsAction} className="doxle-form doxle-form-wide">
                <input name="redirectTo" type="hidden" value={workflowReturn} />
                <label className="checkbox-row doxle-switch-row">
                  <input
                    defaultChecked={confirmationSettings.automationEnabled}
                    disabled={!automationLive || !subscription}
                    name="automationEnabled"
                    type="checkbox"
                  />
                  <span>
                    <strong>Handle missing punches automatically</strong>
                    <small>Turns on everything below. Off means Sentinel only acts when you press a button.</small>
                  </span>
                </label>
                <label className="checkbox-row doxle-switch-row">
                  <input
                    defaultChecked={confirmationSettings.sameDayEnabled}
                    disabled={!automationLive || !subscription}
                    name="sameDayEnabled"
                    type="checkbox"
                  />
                  <span>
                    <strong>Ask the employee the same day</strong>
                    <small>Sent a little while after the scheduled start or end.</small>
                  </span>
                </label>
                <div className="doxle-field doxle-indent">
                  <label htmlFor="grace-minutes">Wait this many minutes first</label>
                  <input
                    defaultValue={confirmationSettings.graceMinutes}
                    disabled={!subscription}
                    id="grace-minutes"
                    max="240"
                    min="0"
                    name="graceMinutes"
                    type="number"
                  />
                </div>

                <fieldset className="doxle-fieldset">
                  <legend>Weekly catch-up email</legend>
                  <p className="doxle-field-help">One email listing anything still unconfirmed.</p>
                  <div className="doxle-field-row">
                    <div className="doxle-field">
                      <label htmlFor="digest-day">Day</label>
                      <select
                        defaultValue={confirmationSettings.sendDayOfWeek}
                        disabled={!subscription}
                        id="digest-day"
                        name="sendDayOfWeek"
                      >
                        {weekdays.map((day, index) => (
                          <option key={day} value={index}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="doxle-field">
                      <label htmlFor="digest-time">Time</label>
                      <input
                        defaultValue={confirmationSettings.sendTimeLocal}
                        disabled={!subscription}
                        id="digest-time"
                        name="sendTimeLocal"
                        type="time"
                      />
                    </div>
                    <div className="doxle-field">
                      <label htmlFor="digest-days">Days it covers</label>
                      <input
                        defaultValue={confirmationSettings.periodDays}
                        disabled={!subscription}
                        id="digest-days"
                        max="31"
                        min="1"
                        name="periodDays"
                        type="number"
                      />
                    </div>
                  </div>
                  <div className="doxle-field">
                    <label htmlFor="digest-zone">Time zone</label>
                    <select
                      defaultValue={confirmationSettings.timezone}
                      disabled={!subscription}
                      id="digest-zone"
                      name="timezone"
                    >
                      {timezones.map((zone) => (
                        <option key={zone.value} value={zone.value}>
                          {zone.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </fieldset>

                <fieldset className="doxle-fieldset">
                  <legend>Your summary</legend>
                  <label className="checkbox-row doxle-switch-row">
                    <input
                      defaultChecked={confirmationSettings.managerReminderEnabled}
                      disabled={!automationLive || !subscription}
                      name="managerReminderEnabled"
                      type="checkbox"
                    />
                    <span>
                      <strong>Email me who hasn&apos;t replied</strong>
                      <small>Sent on the same day as the catch-up email.</small>
                    </span>
                  </label>
                  <div className="doxle-field doxle-indent">
                    <label htmlFor="summary-time">At</label>
                    <input
                      defaultValue={confirmationSettings.managerReminderTimeLocal}
                      disabled={!subscription}
                      id="summary-time"
                      name="managerReminderTimeLocal"
                      type="time"
                    />
                  </div>
                </fieldset>

                <div className="doxle-field">
                  <label htmlFor="worked-handling">When an employee says they worked</label>
                  <select
                    defaultValue={confirmationSettings.workedResponseHandling}
                    disabled={!subscription}
                    id="worked-handling"
                    name="workedResponseHandling"
                  >
                    <option value="require_approval">Wait for me to approve</option>
                    <option value="automatic">Update Square without me when it&apos;s clear</option>
                  </select>
                  <p className="doxle-field-help">
                    Anything unusual, changed in Square, or refused by Square always waits for you.
                  </p>
                </div>

                {!automationLive || !missingPunchLive ? (
                  <p className="doxle-note">
                    Automatic missing-punch messages aren&apos;t switched on for your account yet. You can set
                    these now and they&apos;ll apply once they are.
                  </p>
                ) : null}

                <div className="doxle-form-actions">
                  {subscription ? (
                    <ConfirmFormSubmit
                      action="save_schedule"
                      buttonClassName="pill primary pill-button"
                      buttonLabel="Save rules"
                      confirmLabel="Save these rules"
                      employeeCount={emailReadyCount}
                    />
                  ) : (
                    <a className="pill primary" href={subscriptionsPath}>
                      Choose a plan to turn these on
                    </a>
                  )}
                </div>
              </form>
            </section>
          </div>

          <aside className="doxle-panel">
            <h2>At a glance</h2>
            <dl className="doxle-facts">
              <div>
                <dt>Next check</dt>
                <dd>{overview.nextRunLabel ?? "None scheduled"}</dd>
              </div>
              <div>
                <dt>Missing punches handled automatically</dt>
                <dd>
                  {!subscription
                    ? "Needs a plan"
                    : confirmationSettings.automationEnabled && automationLive && missingPunchLive
                      ? "On"
                      : confirmationSettings.automationEnabled
                        ? "Set, not switched on yet"
                        : "Off"}
                </dd>
              </div>
              <div>
                <dt>Weekly catch-up</dt>
                <dd>
                  {weekdays[confirmationSettings.sendDayOfWeek]} at {formatClock(confirmationSettings.sendTimeLocal)}
                </dd>
              </div>
              <div>
                <dt>Your summary</dt>
                <dd>
                  {confirmationSettings.managerReminderEnabled
                    ? `${weekdays[confirmationSettings.sendDayOfWeek]} at ${formatClock(confirmationSettings.managerReminderTimeLocal)}`
                    : "Off"}
                </dd>
              </div>
              <div>
                <dt>Team members with email</dt>
                <dd>{emailReadyCount}</dd>
              </div>
            </dl>
          </aside>
        </div>
      ) : null}

      {tab === "reports" ? (
        <>
          <section className="doxle-panel">
            <div className="doxle-panel-head">
              <div>
                <h2>Find requests</h2>
                <p className="doxle-panel-help">Filter every request, then download the results as a spreadsheet (CSV).</p>
              </div>
              <a
                className="pill"
                href={`/api/time-card-manager/export${reportQueryString(query) ? `?${reportQueryString(query)}` : ""}`}
              >
                Download CSV
              </a>
            </div>
            <form action={workflowReturn} className="doxle-form doxle-form-wide" method="get">
              <input name="tab" type="hidden" value="reports" />
              <div className="doxle-field-row">
                <div className="doxle-field">
                  <label htmlFor="filter-employee">Employee</label>
                  <input defaultValue={query.employee ?? ""} id="filter-employee" name="employee" placeholder="Search by name" />
                </div>
                <div className="doxle-field">
                  <label htmlFor="filter-status">Status</label>
                  <select defaultValue={query.status ?? ""} id="filter-status" name="status">
                    <option value="">Any status</option>
                    <option value="responded">Waiting for your review</option>
                    <option value="pending">Waiting on employee</option>
                    <option value="overdue">Overdue</option>
                    <option value="delivery_failed">Email failed</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <div className="doxle-field">
                  <label htmlFor="filter-from">Shifts from</label>
                  <input defaultValue={query.periodStart ?? ""} id="filter-from" name="periodStart" type="date" />
                </div>
                <div className="doxle-field">
                  <label htmlFor="filter-to">Shifts to</label>
                  <input defaultValue={query.periodEnd ?? ""} id="filter-to" name="periodEnd" type="date" />
                </div>
              </div>
              <div className="doxle-form-actions">
                <button className="pill primary pill-button" type="submit">
                  Show results
                </button>
                <a className="pill" href={`${sentinelPath}?tab=reports`}>
                  Clear
                </a>
              </div>
            </form>
            <ReportsTable now={now} requests={filterTimeCardConfirmationRequests(
              requests,
              { employee: query.employee, periodEnd: query.periodEnd, periodStart: query.periodStart, status: query.status },
              now
            )} />
          </section>

          <details className="doxle-panel doxle-fold">
            <summary>
              <h2>Activity log</h2>
              <span className="doxle-panel-help">
                {auditEvents.length} recent events · {runs.length} automatic runs
              </span>
            </summary>
            <h3>Automatic runs</h3>
            {runs.length ? (
              <div className="doxle-table-wrap">
                <table className="doxle-table">
                  <thead>
                    <tr>
                      <th scope="col">Shifts covered</th>
                      <th scope="col">Result</th>
                      <th scope="col">Started</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((run) => (
                      <tr key={run.id}>
                        <th scope="row">{formatRange(run.periodStart, run.periodEnd)}</th>
                        <td>
                          {run.sentCount} sent · {run.skippedCount} skipped · {run.failedCount} failed
                        </td>
                        <td>{run.createdAt.toLocaleString("en-US")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="doxle-empty">No automatic runs yet.</p>
            )}
            <h3>Recent events</h3>
            {auditEvents.length ? (
              <div className="doxle-table-wrap">
                <table className="doxle-table">
                  <thead>
                    <tr>
                      <th scope="col">Employee</th>
                      <th scope="col">What happened</th>
                      <th scope="col">By</th>
                      <th scope="col">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditEvents.map((event) => (
                      <tr key={event.id}>
                        <th scope="row">{event.employeeName}</th>
                        <td>{sentenceCase(event.eventType)}{dryRun ? " (dry run)" : ""}</td>
                        <td>{sentenceCase(event.actorType)}</td>
                        <td>{event.createdAt.toLocaleString("en-US")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="doxle-empty">No events yet.</p>
            )}
          </details>
        </>
      ) : null}

      {tab === "settings" ? (
        <div className="doxle-stack">
          <section className="doxle-panel">
            <div className="doxle-panel-head">
              <div>
                <h2>Square connection</h2>
                <p className="doxle-panel-help">
                  {squareStatus.connected
                    ? squareStatus.missingScopes.length
                      ? `Connected, but Sentinel needs more access: ${squareStatus.missingScopes.join(", ")}.`
                      : "Connected. Sentinel can read timecards and your team list."
                    : "Not connected yet. Sentinel needs Square to find missed punches."}
                </p>
              </div>
              {!squareReady ? (
                <a className="pill primary" href={squareConnectHref}>
                  {squareStatus.connected ? "Reconnect Square" : "Connect Square"}
                </a>
              ) : (
                <span className="doxle-chip good">Connected</span>
              )}
            </div>
          </section>

          {overview.entitlement ? (
            <section className="doxle-panel">
              <h2>Email sender</h2>
              <p className="doxle-panel-help">
                The address your team sees on Sentinel emails. Now: <strong>{overview.senderProfile.fromEmail}</strong>
              </p>
              <form action={saveTimeCardManagerSenderAction} className="doxle-form">
                <input name="redirectTo" type="hidden" value={settingsReturn} />
                <div className="doxle-field">
                  <label htmlFor="sender-local">Sender name</label>
                  <div className="inline-suffix-field">
                    <input
                      defaultValue={overview.senderProfile.configuredLocalPart ?? ""}
                      id="sender-local"
                      name="senderLocalPart"
                      placeholder="yourbusiness"
                    />
                    <span className="field-suffix">@{getManagedSenderDomain()}</span>
                  </div>
                  <p className="doxle-field-help">
                    Leave blank to use {overview.senderProfile.defaultFromEmail}.
                  </p>
                </div>
                <div className="doxle-form-actions">
                  <button className="pill primary pill-button" type="submit">
                    Save sender
                  </button>
                </div>
              </form>
              <form action={sendTimeCardManagerTestEmailAction} className="doxle-subform doxle-inline-action">
                <input name="redirectTo" type="hidden" value={settingsReturn} />
                <p>Send a test email to yourself from this address.</p>
                <button className="pill pill-button" type="submit">
                  Send test email
                </button>
              </form>
            </section>
          ) : null}

          <section className="doxle-panel">
            <div className="doxle-panel-head">
              <div>
                <h2>Plan</h2>
                <p className="doxle-panel-help">
                  {overview.entitlement
                    ? `${overview.entitlement.packageName}. ${overview.textingLive ? `${overview.delivery.textsRemaining} texts left this month.` : "Email only for now."}`
                    : "No plan yet."}
                </p>
              </div>
              <a className="pill" href={subscriptionsPath}>
                {overview.entitlement ? "Manage plan" : "See plans"}
              </a>
            </div>
          </section>

          {overview.entitlement ? (
            <details className="doxle-panel doxle-fold">
              <summary>
                <h2>Testing tools</h2>
                <span className="doxle-panel-help">Try Sentinel by hand. Nothing here runs on its own.</span>
              </summary>
              <form action={scanSquareMissedClockOutsAction} className="doxle-form doxle-subform">
                <h3>Check Square now</h3>
                <p className="doxle-field-help">
                  Looks at open timecards right now and emails a missed clock-out alert for anyone clocked in
                  longer than this.
                </p>
                <input name="redirectTo" type="hidden" value={settingsReturn} />
                <div className="doxle-field">
                  <label htmlFor="scan-hours">Clocked in for more than (hours)</label>
                  <input defaultValue="12" id="scan-hours" max="24" min="1" name="thresholdHours" type="number" />
                </div>
                <div className="doxle-form-actions">
                  <button className="pill pill-button" disabled={!squareReady} type="submit">
                    Check Square and send alerts
                  </button>
                </div>
              </form>

              <form action={sendTimeCardManagerMissedClockOutEmailAction} className="doxle-form doxle-subform">
                <h3>See a sample alert</h3>
                <p className="doxle-field-help">
                  Sends a made-up missed clock-out alert to your own email, so you can see what managers get.
                </p>
                <input name="redirectTo" type="hidden" value={settingsReturn} />
                <div className="doxle-field-row">
                  <div className="doxle-field">
                    <label htmlFor="sample-name">Employee name</label>
                    <input defaultValue="Jamie Rivera" id="sample-name" name="employeeName" />
                  </div>
                  <div className="doxle-field">
                    <label htmlFor="sample-location">Location</label>
                    <input defaultValue="Main Cafe" id="sample-location" name="locationName" />
                  </div>
                </div>
                <div className="doxle-field-row">
                  <div className="doxle-field">
                    <label htmlFor="sample-date">Shift date</label>
                    <input
                      defaultValue={now.toISOString().slice(0, 10)}
                      id="sample-date"
                      name="shiftDate"
                      type="date"
                    />
                  </div>
                  <div className="doxle-field">
                    <label htmlFor="sample-in">Clocked in</label>
                    <input defaultValue="08:00" id="sample-in" name="clockInTime" type="time" />
                  </div>
                  <div className="doxle-field">
                    <label htmlFor="sample-out">Should have clocked out</label>
                    <input defaultValue="16:30" id="sample-out" name="expectedClockOutTime" type="time" />
                  </div>
                </div>
                <div className="doxle-form-actions">
                  <button className="pill pill-button" type="submit">
                    Send me the sample
                  </button>
                </div>
              </form>
            </details>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}

function reportQueryString(query: SentinelQuery) {
  const params = new URLSearchParams();
  for (const key of ["employee", "status", "periodStart", "periodEnd"] as const) {
    if (query[key]) params.set(key, query[key] as string);
  }
  return params.toString();
}

type RequestRow = Awaited<ReturnType<typeof getTimeCardConfirmationRequests>>[number];

function requestStatusLabel(request: RequestRow, now: Date) {
  if (isTimeCardRequestOverdue(request, now)) return { label: "Overdue", tone: "attention" };
  switch (request.status) {
    case "responded":
      return { label: "Waiting for you", tone: "attention" };
    case "pending":
      return { label: "Waiting on employee", tone: "neutral" };
    case "delivery_failed":
      return { label: "Email failed", tone: "attention" };
    case "approved":
      return { label: "Approved", tone: "good" };
    case "rejected":
      return { label: "Rejected", tone: "neutral" };
    default:
      return { label: sentenceCase(request.status), tone: "neutral" };
  }
}

function ReportsTable({ requests, now }: { requests: RequestRow[]; now: Date }) {
  if (!requests.length) return <p className="doxle-empty">No requests match.</p>;
  return (
    <div className="doxle-table-wrap">
      <p className="doxle-table-caption">{requests.length} matching</p>
      <table className="doxle-table">
        <thead>
          <tr>
            <th scope="col">Employee</th>
            <th scope="col">Shifts</th>
            <th scope="col">Their answer</th>
            <th scope="col">Status</th>
            <th scope="col">Note</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => {
            const status = requestStatusLabel(request, now);
            return (
              <tr key={request.id}>
                <th scope="row">{request.employeeName}</th>
                <td>{formatRange(request.periodStart, request.periodEnd)}</td>
                <td>
                  {request.responseCode === "a"
                    ? "Didn't work"
                    : request.responseCode === "b"
                      ? `${formatDay(request.reportedShiftDate)}, ${formatClock(request.reportedTimeIn ?? "")} to ${formatClock(request.reportedTimeOut ?? "")}`
                      : "No answer yet"}
                </td>
                <td>
                  <span className={`doxle-chip ${status.tone}`}>{status.label}</span>
                </td>
                <td>{request.managerNote ?? ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
