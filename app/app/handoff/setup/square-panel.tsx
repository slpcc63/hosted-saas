import { clockOutLevels, type ClockOutLevel } from "@/packages/closeout-core";
import type { HandoffSquareStatus } from "@/lib/handoff-square";

import { setClockOutLevelAction } from "./actions";

// What each clock-out level means, in the words managers see (levels: Shannon, Dec 9; wording: Claude's).
const clockOutLevelLabels: Record<ClockOutLevel, { label: string; help: string }> = {
  off: { label: "Off", help: "Handoff doesn't mention clocking out. Staff clock out in Square as usual." },
  nudge: { label: "Nudge", help: "When the checklist is done, Handoff reminds them to clock out in Square." },
  unlock: { label: "Unlock", help: "Once the checklist is done, a Clock me out button appears in Handoff and ends their shift in Square." },
  auto: { label: "Auto", help: "When the last item is done, Handoff offers to clock them out right away (they tap to confirm, or close the page to stay)." }
};

// Square connection and clock-out level. Handoff has its own Square app (owner decision, Dec 28).
export function SquarePanel({ status, level, redirectTo, connectHref }: { status: HandoffSquareStatus; level: ClockOutLevel; redirectTo: string; connectHref: string }) {
  const needsWrite = level === "unlock" || level === "auto";
  return (
    <section aria-labelledby="square-title" className="doxle-panel" id="square">
      <h2 id="square-title">Square and clocking out</h2>
      {!status.configured ? (
        <p className="doxle-panel-help">Handoff&apos;s Square app isn&apos;t set up on this site yet, so staff type their clock-in time. Once it is, you can connect Square here.</p>
      ) : status.connected ? (
        <p className="doxle-panel-help">
          Square is connected. When staff open Handoff, it finds their clock-in in Square (matched by the email or phone number on their Square team profile) and opens the right shift.
          {status.canRead ? "" : " Square didn't give Handoff permission to read timecards and team members, so reconnect below."}
        </p>
      ) : (
        <p className="doxle-panel-help">Connect Square so Handoff can see when staff clock in and open the right shift for them.</p>
      )}
      {status.configured ? (
        <p><a className={`pill pill-button${status.connected ? "" : " primary"}`} href={connectHref}>{status.connected ? "Reconnect Square" : "Connect Square"}</a></p>
      ) : null}

      <form action={setClockOutLevelAction} className="doxle-form">
        <input name="redirectTo" type="hidden" value={redirectTo} />
        <input name="anchor" type="hidden" value="square" />
        <fieldset className="doxle-field">
          <legend>When someone finishes their checklist</legend>
          {[...clockOutLevels].reverse().map((value) => (
            <label className="handoff-option" key={value}>
              <input defaultChecked={value === level} name="level" type="radio" value={value} />
              <span><strong>{clockOutLevelLabels[value].label}.</strong> {clockOutLevelLabels[value].help}</span>
            </label>
          ))}
        </fieldset>
        {needsWrite && !status.canClockOut ? (
          <p className="doxle-field-help">Until Square is connected with permission to edit timecards, Handoff falls back to reminding people to clock out in Square.</p>
        ) : null}
        <div className="doxle-form-actions">
          <button className="pill primary pill-button" type="submit">Save</button>
        </div>
      </form>
    </section>
  );
}
