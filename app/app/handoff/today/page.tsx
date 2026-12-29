import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppFooter } from "@/components/doxle/app-footer";
import { PageHeader } from "@/components/doxle/page-header";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/lib/db";
import { getPublicRouting } from "@/lib/request-routing";
import { adjacentDay, loadManagerDay, managerDate, managerProgress, managerStatus } from "@/packages/closeout-core";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { defaultHandoffTimeZone, describeDate, localNow } from "../local-time";
import { isHandoffPreviewEnabled } from "../preview";
import "./today.css";

export const metadata: Metadata = { title: "Handoff checklists" };

const time = new Intl.DateTimeFormat("en-US", {
  timeZone: defaultHandoffTimeZone, hour: "numeric", minute: "2-digit"
});
const itemLabels = { done: "Done", not_done: "Left with a note", open: "Still open" };

function Person({ person }: { person: { workerName: string; shiftName: string; preview: boolean } }) {
  return (
    <>
      {person.workerName} · {person.shiftName}{" "}
      {person.preview && <span className="doxle-status-chip neutral">Preview</span>}
    </>
  );
}

type TodayProps = { searchParams?: Promise<{ date?: string | string[] }> };

export default async function HandoffTodayPage({ searchParams }: TodayProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const routing = await getPublicRouting();
  const base = routing.appHost ? "/handoff" : "/app/handoff";
  const path = `${base}/today`;
  const { customer } = await requireCurrentCustomer(path);
  const today = localNow(null).date;
  const day = managerDate((await searchParams)?.date, today);
  const { runs, notes, forms } = await loadManagerDay((s, v) => db.query(s, v), customer.id, day);

  return (
    <>
      <SiteHeader appMode />
      <main className="shell doxle-page handoff-today-page">
        <PageHeader
          actions={<a className="pill" href={`${base}/setup`}>Back to setup</a>}
          description={describeDate(day)}
          status={{ label: "Preview: customers can't see this yet", tone: "attention" }}
          title={day === today ? "Today" : day}
        >
          <nav aria-label="Checklist day" className="handoff-today-nav">
            <a className="doxle-text-link" href={`${path}?date=${adjacentDay(day, -1)}`}>Previous day</a>
            {day !== today && <a className="doxle-text-link" href={path}>Today</a>}
            <a className="doxle-text-link" href={`${path}?date=${adjacentDay(day, 1)}`}>Next day</a>
          </nav>
        </PageHeader>

        <section className="doxle-panel">
          <h2>Notes left for the next person</h2>
          {!notes.length && <p className="doxle-empty">No notes left for this day.</p>}
          {notes.map((entry) => (
            <article className="handoff-today-entry" key={entry.id}>
              <strong>{entry.title}</strong>
              <span className="handoff-today-note">{entry.note}</span>
              <small><Person person={entry} /> · <time dateTime={entry.at.toISOString()}>{time.format(entry.at)}</time></small>
            </article>
          ))}
        </section>

        {forms.length > 0 && (
          <section className="doxle-panel">
            <h2>Register</h2>
            {forms.map((form) => (
              <article className="handoff-today-entry" key={form.id}>
                <strong>{form.title}</strong>
                <small><Person person={form} /></small>
                <span>{form.summary}</span>
                {form.attention && <strong className="handoff-today-warning">{form.attention}</strong>}
              </article>
            ))}
          </section>
        )}

        <section className="doxle-panel">
          <h2>Checklists</h2>
          {!runs.length && <p className="doxle-empty">No checklists yet for this day.</p>}
          {runs.map((run) => (
            <details className="handoff-today-card" key={run.id}>
              <summary>
                <strong><Person person={run} /></strong>
                <span className="handoff-today-progress">
                  {managerStatus[run.status]} · {managerProgress(run.items)}
                  {run.finishedAt && <> · Finished at <time dateTime={run.finishedAt.toISOString()}>{time.format(run.finishedAt)}</time></>}
                </span>
              </summary>
              <ul>
                {run.items.map((item) => (
                  <li className="handoff-today-entry" key={item.id}>
                    <span>{item.title}</span>
                    <small>{itemLabels[item.status]}</small>
                    {item.status === "not_done" && <span className="handoff-today-note">{item.note}</span>}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      </main>
      <AppFooter />
    </>
  );
}
