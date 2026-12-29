import type { SentinelMessageKind, SentinelOutboxMessage } from "@/lib/sentinel-delivery";

import { checkSquareNowAction } from "./outbox-actions";
import "./sentinel-outbox.css";

const kindLabels: Record<SentinelMessageKind, string> = {
  missing_punch: "Missed punch",
  confirmation: "Time confirmation",
  confirmation_reminder: "Reminder",
  weekly_catch_up: "Weekly catch-up",
  manager_summary: "Your weekly summary",
  manager_reply_notice: "An employee answered",
  missed_clock_out: "Missed clock-out alert",
  test_email: "Test email",
  square_change: "Time card change"
};

const channelLabels = { email: "Email", text: "Text", square: "Square" };

// Everything Sentinel would have sent while the account is on Dry Run, newest first.
export function SentinelOutbox({
  counts,
  lastCheckAt,
  lastCheckProblem,
  messages,
  returnTo,
  squareConnectHref,
  squareReady,
  timezone
}: {
  counts: { email: number; square: number; text: number };
  lastCheckAt: Date | null;
  lastCheckProblem: string | null;
  messages: SentinelOutboxMessage[];
  returnTo: string;
  squareConnectHref: string;
  squareReady: boolean;
  timezone: string;
}) {
  const formatTime = (value: Date) =>
    new Intl.DateTimeFormat("en-US", {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: timezone
    }).format(value);
  const total = counts.email + counts.text + counts.square;

  return (
    <>
      <div className="doxle-stat-grid">
        <div className="doxle-stat">
          <strong>{counts.email}</strong>
          Emails not sent
        </div>
        <div className="doxle-stat">
          <strong>{counts.text}</strong>
          Texts not sent
        </div>
        <div className="doxle-stat">
          <strong>{counts.square}</strong>
          Square changes not made
        </div>
      </div>

      <section className="doxle-panel">
        <div className="doxle-panel-head">
          <div>
            <h2>What Sentinel would have sent</h2>
            <p className="doxle-panel-help">
              Real messages about your real team, held here. Texts only go to people who agree to them once
              you&apos;re live. Sentinel checks Square about every 15 minutes.{" "}
              {lastCheckAt ? `Last checked Square ${formatTime(lastCheckAt)}.` : "Square hasn't been checked yet."}
            </p>
          </div>
          {squareReady ? (
            <form action={checkSquareNowAction}>
              <input name="redirectTo" type="hidden" value={returnTo} />
              <button className="pill primary pill-button" type="submit">
                Check Square now
              </button>
            </form>
          ) : (
            <a className="pill primary" href={squareConnectHref}>
              Connect Square
            </a>
          )}
        </div>
        {lastCheckProblem ? (
          <p className="form-error" role="alert">
            The last check didn&apos;t finish: {lastCheckProblem}
          </p>
        ) : null}

        {messages.length ? (
          <div className="doxle-rows">
            {messages.map((message) => (
              <details className="sentinel-outbox-item" key={message.id}>
                <summary>
                  <span className="doxle-chip neutral">{channelLabels[message.channel]}</span>
                  <span className="sentinel-outbox-main">
                    <strong>{message.subject ?? kindLabels[message.kind]}</strong>
                    <span>
                      {message.channel === "square" ? "For" : "To"} {message.recipient}
                      {message.subject ? ` · ${kindLabels[message.kind]}` : ""}
                    </span>
                  </span>
                  <time className="sentinel-outbox-time" dateTime={message.createdAt.toISOString()}>
                    {formatTime(message.createdAt)}
                  </time>
                </summary>
                <div className="sentinel-outbox-body">
                  {message.sender ? <p className="doxle-field-help">From {message.sender}</p> : null}
                  {message.bodyHtml ? (
                    <iframe
                      loading="lazy"
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      srcDoc={`<base target="_blank"><body style="margin:16px">${message.bodyHtml}</body>`}
                      title={`Email: ${message.subject ?? kindLabels[message.kind]}`}
                    />
                  ) : (
                    <p className="sentinel-outbox-text">{message.bodyText}</p>
                  )}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <p className="doxle-empty">
            Nothing yet. Sentinel adds a message here each time it would have sent one.
          </p>
        )}
        {total > messages.length ? (
          <p className="doxle-panel-help">Showing the newest {messages.length} of {total}.</p>
        ) : null}
      </section>
    </>
  );
}
