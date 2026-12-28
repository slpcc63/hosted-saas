import { getManagedSenderDomain } from "@/lib/email";
import { requiredSquareLaborScopes } from "@/lib/square-time-card-manager";

// The one-line result shown after a form is saved or an action fails.
// Wording carried over from the old Sentinel pages; only the location on the page changed.
export function SentinelMessages({ saved, error, count, dryRun }: { saved?: string; error?: string; count?: string; dryRun?: boolean }) {
  const success = saved ? (dryRun ? dryRunText(saved, count) : null) ?? successText(saved, count) : null;
  const failure = error ? errorText(error) : null;
  if (!success && !failure) return null;
  return (
    <div aria-live="polite" className="doxle-messages">
      {success ? <p className="form-success" role="status">{success}</p> : null}
      {failure ? <p className="form-error" role="alert">{failure}</p> : null}
    </div>
  );
}

// On Dry Run nothing is ever sent, so anything that would say "sent" points at the Outbox instead.
function dryRunText(saved: string, count?: string): string | null {
  switch (saved) {
    case "test_email":
    case "missed_clock_out":
    case "confirmation_sent":
    case "confirmation_resent":
      return "Nothing was sent. The message is in your Outbox.";
    case "square_scan_sent":
      return `Nothing was sent. ${count ?? "0"} missed clock-out alert${count === "1" ? " is" : "s are"} in your Outbox.`;
    case "approved":
      return "Approved and added to the record. Square was not changed.";
    case "dry_run_checked":
      return "Square checked. Anything Sentinel would have sent is below.";
    default:
      return null;
  }
}

function successText(saved: string, count?: string): string | null {
  switch (saved) {
    case "settings":
      return "Sentinel settings saved.";
    case "settings_manual_only":
      return "Email settings saved. Scheduled runs remain temporarily unavailable.";
    case "settings_sms_pending":
      return "Email settings saved. Sentinel sends email only for now.";
    case "schedule":
      return "Check time added.";
    case "schedule_removed":
      return "Check time removed.";
    case "sender":
      return "Sender address saved.";
    case "square_connection":
      return "Square connected successfully.";
    case "test_email":
      return "Test email sent. Check your inbox.";
    case "missed_clock_out":
      return "Sample missed clock-out alert sent to your email.";
    case "square_scan_none":
      return "No open Square timecards met the missed clock-out threshold.";
    case "square_scan_sent":
      return `Live Square scan sent ${count ?? "0"} missed clock-out alert${count === "1" ? "" : "s"}.`;
    case "employees_synced":
      return `Synced ${count ?? "0"} active Square employees.`;
    case "employee_contact":
      return "Employee email saved.";
    case "confirmation_sent":
      return "Request sent. Opted-in employees also receive a text when texting is live.";
    case "confirmation_resent":
      return "A new secure response link was emailed to the employee.";
    case "confirmation_settings":
      return "Missing-punch rules saved.";
    case "approved":
      return "Approved and added to the record.";
    case "rejected":
      return "Rejected and added to the record.";
    default:
      return null;
  }
}

function errorText(error: string): string | null {
  if (error.startsWith("employee_sync")) {
    return "Square employees could not be synced. Reconnect Square with employee access and try again.";
  }
  switch (error) {
    case "dry_run_check_problem":
      return "The Square check didn't finish. The reason is below.";
    case "schedule_invalid":
      return "Add a valid weekday and time for the check.";
    case "sender_invalid":
      return `Choose a sender address with at least 3 letters or numbers. We add @${getManagedSenderDomain()} automatically.`;
    case "sender_subscription_missing":
      return "You need an active Sentinel plan before you can save a sender address.";
    case "test_email_subscription_missing":
      return "Choose a Sentinel plan before sending a test email.";
    case "test_email_delivery_disabled":
    case "missed_clock_out_delivery_disabled":
      return "Email delivery is off in your contact settings. Switch to Email only or Email and text, then try again.";
    case "test_email_failed":
      return "The test email couldn't be sent. Check the sender address and try again. If it keeps failing, contact support.";
    case "missed_clock_out_invalid":
      return "Add an employee name, shift date and clock-in time before sending the sample alert.";
    case "missed_clock_out_subscription_missing":
      return "Choose a Sentinel plan before sending a sample alert.";
    case "missed_clock_out_failed":
      return "The sample alert could not be sent. Double-check the email setup and try again.";
    case "square_scan_invalid":
      return "Choose a threshold between 1 and 24 hours before scanning Square timecards.";
    case "square_authorization_failed":
      return "Square wasn't connected: the Square sign-in was cancelled or didn't finish. Try again.";
    case "square_state_invalid":
      return "Square wasn't connected because the sign-in link expired. Try again.";
    case "square_token_exchange_failed":
      return "Square wasn't connected: Square answered, but we couldn't finish the connection. Try again.";
    case "square_scan_not_connected":
      return "Connect Square for this account before scanning live timecards.";
    case "square_scan_missing_scopes":
      return `Your Square connection is missing labor permissions. Reconnect Square to grant ${requiredSquareLaborScopes.join(" and ")}.`;
    case "square_scan_send_failed":
    case "square_scan_failed":
      return "The live Square scan could not finish. Check the Square connection and email setup, then try again.";
    case "employee_contact_invalid":
      return "Enter a valid employee email address and timezone.";
    case "confirmation_subscription_missing":
      return "You need an active Sentinel plan for this.";
    case "confirmation_employee_email_missing":
      return "Save a valid email for that employee before sending.";
    case "confirmation_period_invalid":
      return "Choose a valid date range.";
    case "confirmation_duplicate":
      return "A request already exists for that employee and date range.";
    case "confirmation_send_failed":
      return "The request couldn't be sent. Try again; if it keeps failing, contact support.";
    case "confirmation_resend_failed":
      return "The reminder could not be sent, or the request is no longer open.";
    case "confirmation_settings_invalid":
      return "Choose a valid weekly schedule, timezone and number of days.";
    case "review_invalid":
      return "That answer is no longer waiting for review, or the shift details aren't valid.";
    default:
      return null;
  }
}
