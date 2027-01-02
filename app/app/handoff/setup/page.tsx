import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppFooter } from "@/components/doxle/app-footer";
import { PageHeader } from "@/components/doxle/page-header";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/lib/db";
import { getPublicRouting } from "@/lib/request-routing";
import {
  describeTime,
  describeWeekdays,
  loadSettings,
  loadSetup,
  maxShiftsPerBusiness,
  weekdayLabels,
  type ChecklistItem,
  type SectionWithItems,
  type ShiftWithSections
} from "@/packages/closeout-core";
import { requireCurrentCustomer } from "@/packages/identity/customers";

import { isHandoffPreviewEnabled } from "../preview";
import "./handoff-setup.css";
import { LinkedForm } from "./linked-form";
import { SquarePanel } from "./square-panel";
import { getHandoffSquareStatus, handoffSquareConnectPath } from "@/lib/handoff-square";
import {
  addItemAction,
  addSectionAction,
  addShiftAction,
  deleteSectionAction,
  deleteShiftAction,
  loadExampleAction,
  moveItemAction,
  moveSectionAction,
  removeItemAction,
  updateItemAction,
  updateSectionAction,
  updateShiftAction
} from "./actions";

export const metadata: Metadata = { title: "Handoff setup" };

type SetupPageProps = { searchParams?: Promise<{ error?: string; saved?: string }> };

const savedMessages: Record<string, string> = {
  example: "The coffee-shop example is loaded. Change anything you like.",
  item_added: "Item added.",
  item_removed: "Item removed.",
  item_saved: "Item saved.",
  form_linked: "Form saved on the item.",
  form_unlinked: "Form unlinked.",
  clock_out_saved: "Clock-out choice saved.",
  square_connection: "Square is connected.",
  moved: "Order changed.",
  section_added: "Part of the shift added.",
  section_deleted: "Part of the shift deleted.",
  section_saved: "Part of the shift saved.",
  shift_added: "Shift added.",
  shift_deleted: "Shift deleted.",
  shift_saved: "Shift saved."
};

function Hidden({ values }: { values: Record<string, string> }) {
  return (
    <>
      {Object.entries(values).map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
    </>
  );
}

function DayPicker({ id, selected }: { id: string; selected: readonly number[] | null }) {
  return (
    <fieldset className="doxle-fieldset">
      <legend>Days</legend>
      <div className="handoff-days">
        {weekdayLabels.map((label, day) => (
          <label key={label}>
            <input defaultChecked={selected?.includes(day) ?? false} id={`${id}-day-${day}`} name="weekdays" type="checkbox" value={day} />
            {label}
          </label>
        ))}
      </div>
      <p className="doxle-field-help">Leave every day unticked for an item that applies every day.</p>
    </fieldset>
  );
}

function KindPicker({ id, kind }: { id: string; kind: ChecklistItem["kind"] }) {
  return (
    <div className="doxle-field">
      <label htmlFor={`${id}-kind`}>Type</label>
      <select defaultValue={kind} id={`${id}-kind`} name="kind">
        <option value="task">Checklist item (gets a check)</option>
        <option value="guidance">Reminder (no check needed)</option>
      </select>
    </div>
  );
}

function MoveButtons({ action, idName, id, base, first, last }: {
  action: (formData: FormData) => Promise<void>; idName: string; id: string; base: Record<string, string>; first: boolean; last: boolean;
}) {
  return (
    <span className="handoff-move">
      <form action={action}>
        <Hidden values={{ ...base, [idName]: id, direction: "up" }} />
        <button aria-label="Move up" className="pill pill-button" disabled={first} type="submit">↑</button>
      </form>
      <form action={action}>
        <Hidden values={{ ...base, [idName]: id, direction: "down" }} />
        <button aria-label="Move down" className="pill pill-button" disabled={last} type="submit">↓</button>
      </form>
    </span>
  );
}

function ItemRow({ item, base, first, last }: { item: ChecklistItem; base: Record<string, string>; first: boolean; last: boolean }) {
  return (
    <details className="doxle-row-card">
      <summary>
        <span className="doxle-row-name">{item.title}</span>
        <span className="doxle-row-detail">{describeWeekdays(item.weekdays)}</span>
        <span className={`doxle-chip ${item.kind === "task" ? "good" : "neutral"}`}>{item.kind === "task" ? "Checklist item" : "Reminder"}</span>
        {item.objectType ? <span className="doxle-chip good">Has a form</span> : null}
        <span className="pill doxle-row-action">Edit</span>
      </summary>
      <div className="doxle-row-body">
        <form action={updateItemAction} className="doxle-form">
          <Hidden values={{ ...base, itemId: item.id }} />
          <div className="doxle-field">
            <label htmlFor={`item-${item.id}-title`}>What needs doing</label>
            <textarea defaultValue={item.title} id={`item-${item.id}-title`} name="title" required rows={2} />
          </div>
          <KindPicker id={`item-${item.id}`} kind={item.kind} />
          <DayPicker id={`item-${item.id}`} selected={item.weekdays} />
          <div className="doxle-form-actions">
            <button className="pill primary pill-button" type="submit">Save item</button>
          </div>
        </form>
        <LinkedForm base={base} item={item} />
        <div className="handoff-row-tools">
          <MoveButtons action={moveItemAction} base={base} first={first} id={item.id} idName="itemId" last={last} />
          <details className="handoff-danger">
            <summary>Remove item…</summary>
            <form action={removeItemAction}>
              <Hidden values={{ ...base, itemId: item.id }} />
              <button className="pill pill-button" type="submit">Yes, remove “{item.title.slice(0, 40)}{item.title.length > 40 ? "…" : ""}”</button>
            </form>
          </details>
        </div>
      </div>
    </details>
  );
}

function SectionBlock({ section, redirectTo, first, last }: { section: SectionWithItems; redirectTo: string; first: boolean; last: boolean }) {
  const anchor = `section-${section.id}`;
  const base = { redirectTo, anchor };
  return (
    <section aria-labelledby={`${anchor}-title`} className="handoff-section" id={anchor}>
      <div className="handoff-section-head">
        <div>
          <h3 id={`${anchor}-title`}>{section.name}</h3>
          <p className="doxle-field-help">{section.opensAt ? `Opens at ${describeTime(section.opensAt)}` : "Any time during the shift"} · {section.items.length} {section.items.length === 1 ? "item" : "items"}</p>
        </div>
        <MoveButtons action={moveSectionAction} base={base} first={first} id={section.id} idName="sectionId" last={last} />
      </div>

      {section.items.length ? (
        <div className="doxle-rows">
          {section.items.map((item, index) => (
            <ItemRow base={base} first={index === 0} item={item} key={item.id} last={index === section.items.length - 1} />
          ))}
        </div>
      ) : (
        <p className="doxle-empty">No items yet.</p>
      )}

      <details className="doxle-fold handoff-add">
        <summary><span className="pill pill-button">+ Add an item</span></summary>
        <form action={addItemAction} className="doxle-form">
          <Hidden values={{ ...base, sectionId: section.id }} />
          <div className="doxle-field">
            <label htmlFor={`${anchor}-new-title`}>What needs doing</label>
            <textarea id={`${anchor}-new-title`} name="title" required rows={2} />
          </div>
          <KindPicker id={`${anchor}-new`} kind="task" />
          <DayPicker id={`${anchor}-new`} selected={null} />
          <div className="doxle-form-actions">
            <button className="pill primary pill-button" type="submit">Add item</button>
          </div>
        </form>
      </details>

      <details className="doxle-fold handoff-add">
        <summary><span className="doxle-text-link">Rename or change this part of the shift</span></summary>
        <form action={updateSectionAction} className="doxle-form">
          <Hidden values={{ ...base, sectionId: section.id }} />
          <SectionFields id={anchor} name={section.name} opensAt={section.opensAt} />
          <div className="doxle-form-actions">
            <button className="pill primary pill-button" type="submit">Save</button>
          </div>
        </form>
        <details className="handoff-danger">
          <summary>Delete this part of the shift…</summary>
          <form action={deleteSectionAction}>
            <Hidden values={{ redirectTo, sectionId: section.id }} />
            <button className="pill pill-button" type="submit">Yes, delete “{section.name}” and its {section.items.length} items</button>
          </form>
        </details>
      </details>
    </section>
  );
}

function SectionFields({ id, name, opensAt }: { id: string; name: string; opensAt: string | null }) {
  return (
    <div className="doxle-field-row">
      <div className="doxle-field">
        <label htmlFor={`${id}-name`}>Name</label>
        <input defaultValue={name} id={`${id}-name`} name="name" placeholder="For example: 3 PM pre-close" required />
      </div>
      <div className="doxle-field">
        <label htmlFor={`${id}-opens`}>Starts at (optional)</label>
        <input defaultValue={opensAt ?? ""} id={`${id}-opens`} name="opensAt" type="time" />
      </div>
    </div>
  );
}

function ShiftFields({ id, shift }: { id: string; shift?: ShiftWithSections }) {
  return (
    <div className="doxle-field-row">
      <div className="doxle-field">
        <label htmlFor={`${id}-name`}>Shift name</label>
        <input defaultValue={shift?.name ?? ""} id={`${id}-name`} name="name" placeholder="For example: Opening" required />
      </div>
      <div className="doxle-field">
        <label htmlFor={`${id}-start`}>Starts</label>
        <input defaultValue={shift?.startsAt ?? ""} id={`${id}-start`} name="startsAt" required type="time" />
      </div>
      <div className="doxle-field">
        <label htmlFor={`${id}-end`}>Ends</label>
        <input defaultValue={shift?.endsAt ?? ""} id={`${id}-end`} name="endsAt" required type="time" />
      </div>
    </div>
  );
}

function ShiftPanel({ shift, redirectTo }: { shift: ShiftWithSections; redirectTo: string }) {
  const anchor = `shift-${shift.id}`;
  const itemCount = shift.sections.reduce((total, section) => total + section.items.length, 0);
  return (
    <section aria-labelledby={`${anchor}-title`} className="doxle-panel" id={anchor}>
      <div className="doxle-panel-head">
        <div>
          <h2 id={`${anchor}-title`}>{shift.name}</h2>
          <p className="doxle-panel-help">{describeTime(shift.startsAt)} to {describeTime(shift.endsAt)} · {itemCount} {itemCount === 1 ? "item" : "items"}</p>
        </div>
      </div>

      <details className="doxle-fold handoff-add">
        <summary><span className="doxle-text-link">Edit shift name or hours</span></summary>
        <form action={updateShiftAction} className="doxle-form doxle-form-wide">
          <Hidden values={{ redirectTo, anchor, shiftId: shift.id }} />
          <ShiftFields id={anchor} shift={shift} />
          <div className="doxle-form-actions">
            <button className="pill primary pill-button" type="submit">Save shift</button>
          </div>
        </form>
        <details className="handoff-danger">
          <summary>Delete this shift…</summary>
          <form action={deleteShiftAction}>
            <Hidden values={{ redirectTo, shiftId: shift.id }} />
            <button className="pill pill-button" type="submit">Yes, delete “{shift.name}” and everything in it</button>
          </form>
        </details>
      </details>

      {shift.sections.map((section, index) => (
        <SectionBlock first={index === 0} key={section.id} last={index === shift.sections.length - 1} redirectTo={redirectTo} section={section} />
      ))}

      <details className="doxle-fold handoff-add" open={shift.sections.length === 0}>
        <summary><span className="pill pill-button">+ Add a part of the shift</span></summary>
        <p className="doxle-field-help">Split the shift into timed parts, like “12 PM early shift” or “5 PM final close”, so people check items off as they go.</p>
        <form action={addSectionAction} className="doxle-form doxle-form-wide">
          <Hidden values={{ redirectTo, anchor, shiftId: shift.id }} />
          <SectionFields id={`${anchor}-new`} name="" opensAt={null} />
          <div className="doxle-form-actions">
            <button className="pill primary pill-button" type="submit">Add</button>
          </div>
        </form>
      </details>
    </section>
  );
}

export default async function HandoffSetupPage({ searchParams }: SetupPageProps) {
  if (!isHandoffPreviewEnabled()) notFound();
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/handoff/setup" : "/app/handoff/setup";
  const { customer } = await requireCurrentCustomer(redirectTo);
  const query = (statement: string, values: unknown[]) => db.query(statement, values);
  const [shifts, params, settings, square] = await Promise.all([
    loadSetup(query, customer.id),
    searchParams,
    loadSettings(query, customer.id),
    getHandoffSquareStatus(customer.id)
  ]);
  const savedMessage = params?.saved ? savedMessages[params.saved] : null;
  const errorMessage = params?.error
    ? params.error === "unexpected"
      ? "Something went wrong. Nothing was changed."
      : params.error.startsWith("square_")
        ? "Square didn't finish connecting. Nothing was changed. Try Connect Square again."
        : params.error
    : null;

  return (
    <>
      <SiteHeader appMode />
      <main className="shell doxle-page">
        <PageHeader
          actions={shifts.length ? (
            <>
              <a className="pill" href={redirectTo.replace(/setup$/, "team")}>Team</a>
              <a className="pill" href={redirectTo.replace(/setup$/, "preview")}>Preview as a staff member</a>
            </>
          ) : undefined}
          description="Set up to three shifts. Split each shift into timed parts, and give each part its checklist. When someone clocks in, Handoff shows the checklist for the shift that matches their clock-in time."
          status={{ label: "Preview: customers can't see this yet", tone: "attention" }}
          title="Handoff setup"
        />
        <div aria-live="polite" className="doxle-messages">
          {savedMessage ? <p className="form-success">{savedMessage}</p> : null}
          {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
        </div>

        {shifts.length === 0 ? (
          <section className="doxle-panel">
            <h2>Start quickly</h2>
            <p className="doxle-panel-help">Load a coffee shop&apos;s day shift (86 items in timed parts) and change it to fit, or add your own shifts below.</p>
            <form action={loadExampleAction}>
              <Hidden values={{ redirectTo }} />
              <button className="pill primary pill-button" type="submit">Start from the coffee shop example</button>
            </form>
          </section>
        ) : null}

        {shifts.map((shift) => <ShiftPanel key={shift.id} redirectTo={redirectTo} shift={shift} />)}

        {shifts.length < maxShiftsPerBusiness ? (
          <section className="doxle-panel">
            <h2>Add a shift</h2>
            <p className="doxle-panel-help">
              You can have up to {maxShiftsPerBusiness} shifts ({maxShiftsPerBusiness - shifts.length} left). Shifts can&apos;t overlap, because the clock-in time decides which checklist someone sees.
            </p>
            <form action={addShiftAction} className="doxle-form doxle-form-wide">
              <Hidden values={{ redirectTo }} />
              <ShiftFields id="new-shift" />
              <div className="doxle-form-actions">
                <button className="pill primary pill-button" type="submit">Add shift</button>
              </div>
            </form>
          </section>
        ) : null}

        <SquarePanel connectHref={handoffSquareConnectPath} level={settings.clockOutLevel} redirectTo={redirectTo} status={square} />
      </main>
      <AppFooter />
    </>
  );
}
