import {
  currentSectionId,
  findObjectType,
  describeTime,
  runProgress,
  type NoteForNextPerson,
  type Run,
  type RunItem
} from "@/packages/closeout-core";

import { describeDate } from "../local-time";
import { setItemStatusAction, switchShiftAction } from "./actions";
import { clockOutAction } from "./clock-out-actions";

type ChecklistViewProps = {
  appHost: boolean;
  error: string | null;
  matched: "nearest" | null;
  notes: NoteForNextPerson[];
  now: string;
  otherShifts: { id: string; name: string }[];
  run: Run;
  shiftHours: { startsAt: string; endsAt: string } | null;
  // What to say about clocking out once the checklist is done (step 6). Left out = nothing.
  clockOut?: ClockOutPrompt | null;
};

export type ClockOutPrompt =
  | { kind: "remind" }
  | { kind: "button"; automatic: boolean; preview: boolean }
  | { kind: "done"; at: string };

function timeAgo(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes || 1} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} hr${hours === 1 ? "" : "s"} ago`;
}

// An item with a linked form: no tick box; a button opens the form and the item checks itself.
function ObjectItemMain({ item, runId, appHost }: { item: RunItem; runId: string; appHost: boolean }) {
  const definition = findObjectType(item.objectType)!;
  const parsed = definition.parseSettings(item.objectSettings);
  const settings = parsed.ok ? parsed.value : definition.defaultSettings;
  const display = definition.display(settings, item.objectData);
  const base = appHost ? "/handoff" : "/app/handoff";
  const summary = item.status === "done" && item.objectData ? definition.summarize(item.objectData, settings) : null;
  return (
    <div className="handoff-item-main">
      <span aria-hidden="true" className="handoff-check is-auto">{item.status === "done" ? "✓" : item.status === "not_done" ? "–" : ""}</span>
      <span className="handoff-item-title">
        {item.title}
        {summary ? <small className="handoff-item-summary">{summary}</small> : null}
        <a className="pill pill-button handoff-object-button" href={`${base}/checklist/${runId}/item/${item.itemId}`}>{display.label}</a>
      </span>
    </div>
  );
}

function ItemRow({ item, runId, appHost }: { item: RunItem; runId: string; appHost: boolean }) {
  const hidden = (
    <>
      <input name="appHost" type="hidden" value={appHost ? "1" : "0"} />
      <input name="runId" type="hidden" value={runId} />
      <input name="itemId" type="hidden" value={item.itemId} />
    </>
  );
  return (
    <li className={`handoff-item is-${item.status}`} id={`item-${item.itemId}`}>
      {findObjectType(item.objectType) ? <ObjectItemMain appHost={appHost} item={item} runId={runId} /> : (
      <form action={setItemStatusAction} className="handoff-item-main">
        {hidden}
        <input name="status" type="hidden" value={item.status === "open" ? "done" : "open"} />
        <button
          aria-label={item.status === "open" ? `Mark done: ${item.title}` : `Undo: ${item.title}`}
          className="handoff-check"
          type="submit"
        >
          <span aria-hidden="true">{item.status === "done" ? "✓" : item.status === "not_done" ? "–" : ""}</span>
        </button>
        <span className="handoff-item-title">{item.title}</span>
      </form>
      )}
      {item.status === "not_done" ? (
        <p className="handoff-item-note">Left for the next person: {item.note}</p>
      ) : null}
      {item.status === "open" ? (
        <details className="handoff-cant">
          <summary>Couldn&apos;t get to it?</summary>
          <form action={setItemStatusAction} className="doxle-form">
            {hidden}
            <input name="status" type="hidden" value="not_done" />
            <div className="doxle-field">
              <label htmlFor={`note-${item.itemId}`}>Leave a quick note for the next person</label>
              <textarea id={`note-${item.itemId}`} maxLength={500} name="note" placeholder="For example: out of lids, more coming Thursday" required rows={2} />
            </div>
            <div className="doxle-form-actions">
              <button className="pill pill-button" type="submit">Save note</button>
            </div>
          </form>
        </details>
      ) : null}
    </li>
  );
}

function ClockOut({ prompt, runId, appHost }: { prompt: ClockOutPrompt; runId: string; appHost: boolean }) {
  if (prompt.kind === "done") return <p className="handoff-clockout-done">You&apos;re clocked out ({prompt.at}). See you next time.</p>;
  if (prompt.kind === "remind") return <p className="handoff-clockout-remind">Don&apos;t forget to clock out in Square.</p>;
  if (prompt.preview) return <p className="handoff-clockout-remind">Preview: staff see a “Clock me out” button here, which ends their shift in Square.</p>;
  return (
    <form action={clockOutAction} className="handoff-clockout">
      <input name="appHost" type="hidden" value={appHost ? "1" : "0"} />
      <input name="runId" type="hidden" value={runId} />
      {prompt.automatic ? <p>Ready to go? Handoff will clock you out in Square.</p> : null}
      <button className="pill primary pill-button" type="submit">Clock me out</button>
      {prompt.automatic ? <small>Not leaving yet? Just close this page. You can clock out here or in Square later.</small> : null}
    </form>
  );
}

export function ChecklistView({ appHost, clockOut, error, matched, notes, now, otherShifts, run, shiftHours }: ChecklistViewProps) {
  const progress = runProgress(run);
  const current = currentSectionId(run.sections, now, shiftHours?.startsAt);
  const firstName = run.workerName?.split(" ")[0];
  const percent = progress.total ? Math.round((progress.finished / progress.total) * 100) : 100;

  return (
    <div className="handoff-checklist">
      <header className="handoff-checklist-head">
        <p className="handoff-kicker">{describeDate(run.businessDate)}</p>
        <h1>{firstName ? `Hi ${firstName}, here's your ${run.shiftName.toLowerCase()}` : run.shiftName}</h1>
        {shiftHours ? <p className="doxle-page-meta">{run.shiftName} · {describeTime(shiftHours.startsAt)} to {describeTime(shiftHours.endsAt)}</p> : null}
        <div aria-label={`${progress.finished} of ${progress.total} done`} className="handoff-progress" role="img">
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="handoff-progress-text">{progress.finished} of {progress.total} done</p>
      </header>

      <div aria-live="polite" className="doxle-messages">{error ? <p className="form-error">{error}</p> : null}</div>

      {matched === "nearest" ? (
        <p className="doxle-banner">You clocked in between shifts, so this is the closest one.</p>
      ) : null}

      {notes.length ? (
        <section aria-labelledby="notes-heading" className="handoff-notes">
          <h2 id="notes-heading">Left for you</h2>
          <ul>
            {notes.map((note, index) => (
              <li key={index}>
                <strong>{note.title}</strong>
                <span>{note.note}</span>
                <small>{note.workerName ?? "Someone"} · {note.shiftName} · {timeAgo(note.at)}</small>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {progress.allFinished ? (
        <section className="handoff-done">
          <h2>You&apos;re all set</h2>
          <p>Thanks for setting up the next shift.{run.sections.some((s) => s.items.some((i) => i.status === "not_done")) ? " Your notes will be waiting for them." : ""}</p>
          {clockOut ? <ClockOut appHost={appHost} prompt={clockOut} runId={run.id} /> : null}
        </section>
      ) : null}

      {run.sections.map((section) => {
        const isCurrent = section.sectionId === current;
        const left = section.items.filter((item) => item.status === "open").length;
        return (
          <section aria-labelledby={`sec-${section.sectionId}`} className={`handoff-run-section${isCurrent ? " is-current" : ""}`} key={section.sectionId}>
            <div className="handoff-run-section-head">
              <h2 id={`sec-${section.sectionId}`}>{section.name}</h2>
              <span className="doxle-chip">
                {isCurrent ? "Now · " : ""}
                {section.opensAt ? describeTime(section.opensAt) : "Any time"}
                {section.items.length ? ` · ${left ? `${left} left` : "done"}` : ""}
              </span>
            </div>
            {section.reminders.length ? (
              <ul className="handoff-reminders">
                {section.reminders.map((reminder, index) => <li key={index}>{reminder}</li>)}
              </ul>
            ) : null}
            {section.items.length ? (
              <ul className="handoff-items">
                {section.items.map((item) => <ItemRow appHost={appHost} item={item} key={item.itemId} runId={run.id} />)}
              </ul>
            ) : null}
          </section>
        );
      })}

      {otherShifts.length ? (
        <details className="handoff-switch">
          <summary>Not your shift?</summary>
          <div className="handoff-switch-options">
            {otherShifts.map((shift) => (
              <form action={switchShiftAction} key={shift.id}>
                <input name="appHost" type="hidden" value={appHost ? "1" : "0"} />
                <input name="runId" type="hidden" value={run.id} />
                <input name="shiftId" type="hidden" value={shift.id} />
                <button className="pill pill-button" type="submit">Switch to {shift.name}</button>
              </form>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
