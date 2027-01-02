// One person's checklist for one shift on one day ("run"): starting it, checking items off, leaving
// "couldn't get to it" notes, and showing the next person the notes left for them.
// Like setup-store.ts it takes a `query` function and scopes every statement by customer_id.
import type { LocalTime, RunItemStatus, RunStatus, Weekday } from "./model.ts";
import { matchShiftForClockIn } from "./shifts.ts";
import { SetupError, loadSetup, type Query } from "./setup-store.ts";
import { isLocalTime, toMinutes } from "./time.ts";
import { findObjectType } from "./objects/index.ts";

export type StartRunInput = {
  // The person, as the scheduling service knows them (vendor-neutral id) and their display name.
  workerRef: string;
  workerName: string;
  // Clock-in time and date in the business's time zone.
  clockIn: LocalTime;
  businessDate: string; // YYYY-MM-DD
  clockedInAt?: string | null; // exact timestamp, when known
  locationRef?: string | null;
};

export type RunItem = {
  itemId: string;
  title: string;
  status: RunItemStatus;
  note: string | null;
  updatedAt: string;
  // Linked object (e.g. the register count form), its manager settings and what was filled in.
  objectType: string | null;
  objectSettings: Record<string, unknown>;
  objectData: unknown;
};

export type RunSection = {
  sectionId: string;
  name: string;
  opensAt: LocalTime | null;
  items: RunItem[];
  // Reminders (no check needed) from the setup, shown alongside the items.
  reminders: string[];
};

export type Run = {
  id: string;
  shiftId: string | null;
  shiftName: string;
  workerRef: string;
  workerName: string | null;
  businessDate: string;
  clockedInAt: string | null;
  status: RunStatus;
  finishedAt: string | null;
  sections: RunSection[];
  // How the shift was picked: inside its hours, or nearest when clocking in between shifts.
  matchedBy: "within" | "nearest" | "chosen";
};

export type NoteForNextPerson = {
  title: string;
  note: string;
  workerName: string | null;
  shiftName: string;
  at: string;
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function weekdayOf(businessDate: string): Weekday {
  if (!datePattern.test(businessDate)) throw new SetupError("That date doesn't look right.");
  const [year, month, day] = businessDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() as Weekday;
}

// The part of the shift that is "now": the last part (in shift order) whose start time has passed.
// Parts with no start time are "any time" and never become current on their own.
export function currentSectionId(sections: readonly Pick<RunSection, "sectionId" | "opensAt">[], now: LocalTime, shiftStartsAt?: LocalTime): string | null {
  if (!isLocalTime(now)) return null;
  const startOffset = shiftStartsAt && isLocalTime(shiftStartsAt) ? toMinutes(shiftStartsAt) : 0;
  // Measure from the shift start so a shift that runs past midnight still orders correctly.
  const sinceStart = (time: string) => (toMinutes(time) - startOffset + 1440) % 1440;
  const nowOffset = sinceStart(now);
  let current: string | null = null;
  let best = -1;
  for (const section of sections) {
    if (!section.opensAt) continue;
    const offset = sinceStart(section.opensAt);
    if (offset <= nowOffset && offset > best) {
      best = offset;
      current = section.sectionId;
    }
  }
  return current;
}

// Starts (or reopens) a person's checklist. The clock-in time picks the shift (Dec 17 decision);
// `shiftId` lets the person switch to another shift. One checklist per person, shift and day.
export async function startRun(query: Query, customerId: string, input: StartRunInput, shiftId?: string): Promise<{ runId: string; matchedBy: Run["matchedBy"] }> {
  if (!input.workerRef.trim()) throw new SetupError("Missing the person's id.");
  if (!isLocalTime(input.clockIn)) throw new SetupError("Enter the clock-in time like 09:30.");
  const weekday = weekdayOf(input.businessDate);
  const setup = await loadSetup(query, customerId);
  if (!setup.length) throw new SetupError("No shifts are set up yet. Set them up first.");

  let matchedBy: Run["matchedBy"];
  let shift = setup.find((candidate) => candidate.id === shiftId);
  if (shiftId && !shift) throw new SetupError("That shift no longer exists.");
  if (shift) {
    matchedBy = "chosen";
  } else {
    const match = matchShiftForClockIn(setup, input.clockIn)!;
    shift = setup.find((candidate) => candidate.id === match.shift.id)!;
    matchedBy = match.reason;
  }

  const existing = await query(
    `select id from public.handoff_runs
     where customer_id = $1 and worker_ref = $2 and business_date = $3 and shift_id = $4
     order by created_at desc limit 1`,
    [customerId, input.workerRef, input.businessDate, shift.id]
  );
  if (existing.rows.length) return { runId: existing.rows[0].id, matchedBy };

  // Run and its items in one statement (all or nothing). Only checklist items for this weekday;
  // reminders aren't copied because they never need a check.
  const created = await query(
    `with run as (
       insert into public.handoff_runs
         (customer_id, shift_id, shift_name, location_ref, worker_ref, worker_name, business_date, clocked_in_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       returning id
     ), items as (
       insert into public.handoff_run_items (run_id, item_id, title)
       select run.id, i.id, i.title
       from run, public.handoff_items i
       join public.handoff_sections s on s.id = i.section_id
       where s.shift_id = $2 and i.archived_at is null and i.kind = 'task'
         and (i.weekdays is null or $9::smallint = any(i.weekdays))
       returning 1
     )
     select run.id, (select count(*) from items) as item_count from run`,
    [customerId, shift.id, shift.name, input.locationRef ?? null, input.workerRef, input.workerName.trim() || null,
      input.businessDate, input.clockedInAt ?? null, weekday]
  );
  const runId = created.rows[0].id as string;
  await refreshRunStatus(query, runId);
  return { runId, matchedBy };
}

async function refreshRunStatus(query: Query, runId: string) {
  // Finished = nothing left open (a "not done" row always has a note; the table enforces it).
  await query(
    `update public.handoff_runs r
     set status = case when exists (select 1 from public.handoff_run_items where run_id = r.id and status = 'open') then 'open' else 'complete' end,
         finished_at = case when exists (select 1 from public.handoff_run_items where run_id = r.id and status = 'open') then null else coalesce(r.finished_at, now()) end,
         updated_at = now()
     where r.id = $1 and r.status <> 'clocked_out'`,
    [runId]
  );
}

export async function loadRun(query: Query, customerId: string, runId: string): Promise<Run | null> {
  const runResult = await query(
    `select id, shift_id, shift_name, worker_ref, worker_name, business_date::text, clocked_in_at, status, finished_at
     from public.handoff_runs where id = $2 and customer_id = $1`,
    [customerId, runId]
  );
  const row = runResult.rows[0];
  if (!row) return null;

  const [items, sections] = await Promise.all([
    query(
      `select ri.item_id, ri.title, ri.status, ri.note, ri.updated_at, ri.object_data, i.section_id, i.position,
              i.object_type, i.object_settings
       from public.handoff_run_items ri join public.handoff_items i on i.id = ri.item_id
       where ri.run_id = $1 order by i.position, i.created_at`,
      [runId]
    ),
    query(
      `select s.id, s.name, s.opens_at::text, s.position,
              coalesce(array_agg(i.title order by i.position) filter (
                where i.kind = 'guidance' and i.archived_at is null
                  and (i.weekdays is null or $2::smallint = any(i.weekdays))
              ), '{}') as reminders
       from public.handoff_sections s left join public.handoff_items i on i.section_id = s.id
       where s.shift_id = $1
       group by s.id order by s.position, s.created_at`,
      [row.shift_id, weekdayOf(row.business_date)]
    )
  ]);

  const bySection = new Map<string, RunItem[]>();
  for (const item of items.rows) {
    const list = bySection.get(item.section_id) ?? [];
    list.push({
      itemId: item.item_id,
      title: item.title,
      status: item.status,
      note: item.note,
      updatedAt: new Date(item.updated_at).toISOString(),
      objectType: item.object_type,
      objectSettings: item.object_settings ?? {},
      objectData: item.object_data ?? null
    });
    bySection.set(item.section_id, list);
  }
  const runSections: RunSection[] = sections.rows
    .map((section) => ({
      sectionId: section.id,
      name: section.name,
      opensAt: section.opens_at ? String(section.opens_at).slice(0, 5) : null,
      items: bySection.get(section.id) ?? [],
      reminders: section.reminders as string[]
    }))
    .filter((section) => section.items.length || section.reminders.length);

  return {
    id: row.id,
    shiftId: row.shift_id,
    shiftName: row.shift_name,
    workerRef: row.worker_ref,
    workerName: row.worker_name,
    businessDate: row.business_date,
    clockedInAt: row.clocked_in_at ? new Date(row.clocked_in_at).toISOString() : null,
    status: row.status,
    finishedAt: row.finished_at ? new Date(row.finished_at).toISOString() : null,
    sections: runSections,
    matchedBy: "within"
  };
}

// Marks one item done, back to open, or "couldn't get to it" with a note for the next person.
export async function setItemStatus(
  query: Query,
  customerId: string,
  runId: string,
  itemId: string,
  status: RunItemStatus,
  note?: string | null
): Promise<void> {
  const owned = await query(`select status from public.handoff_runs where id = $2 and customer_id = $1`, [customerId, runId]);
  if (!owned.rows.length) throw new SetupError("That checklist no longer exists.");
  if (owned.rows[0].status === "clocked_out") throw new SetupError("This checklist is closed because you've clocked out.");
  const cleanNote = note?.trim() ?? "";
  if (status === "done") {
    const linked = await query(`select object_type from public.handoff_items where id = $1`, [itemId]);
    if (findObjectType(linked.rows[0]?.object_type)) throw new SetupError("This item checks itself once its form is filled in.");
  }
  if (status === "not_done" && !cleanNote) throw new SetupError("Leave a short note so the next person knows what's left.");
  if (cleanNote.length > 500) throw new SetupError("Keep the note under 500 characters.");
  const updated = await query(
    `update public.handoff_run_items set status = $3, note = $4, updated_at = now()
     where run_id = $1 and item_id = $2 returning 1`,
    [runId, itemId, status, status === "not_done" ? cleanNote : null]
  );
  if (!updated.rows.length) throw new SetupError("That item isn't on this checklist.");
  await refreshRunStatus(query, runId);
}

// Notes left for the next person: "couldn't get to it" items from other people's checklists at this
// business over the last 24 hours, newest first (Dec 17 decision: the next person sees only these).
export async function notesForNextPerson(query: Query, customerId: string, exceptRunId: string | null, now: Date = new Date()): Promise<NoteForNextPerson[]> {
  const result = await query(
    `select ri.title, ri.note, r.worker_name, r.shift_name, ri.updated_at
     from public.handoff_run_items ri join public.handoff_runs r on r.id = ri.run_id
     where r.customer_id = $1 and ri.status = 'not_done' and ri.note is not null
       and ($2::uuid is null or r.id <> $2::uuid)
       and ri.updated_at > $3::timestamptz - interval '24 hours' and ri.updated_at <= $3::timestamptz
     order by ri.updated_at desc limit 20`,
    [customerId, exceptRunId, now.toISOString()]
  );
  return result.rows.map((row) => ({
    title: row.title,
    note: row.note,
    workerName: row.worker_name,
    shiftName: row.shift_name,
    at: new Date(row.updated_at).toISOString()
  }));
}

export function runProgress(run: Pick<Run, "sections">) {
  const items = run.sections.flatMap((section) => section.items);
  const finished = items.filter((item) => item.status !== "open").length;
  return { finished, total: items.length, allFinished: finished === items.length };
}

export type ObjectSubmission = {
  complete: boolean;
  problems: string[];
  summary: string;
  attention: string | null;
  // True when this save newly raised the manager heads-up (so an alert goes out once, not on every re-save).
  newlyFlagged: boolean;
};

// Saves what the person filled in for an item's linked object. When the object's minimum is met the
// item is checked automatically; otherwise it is kept as a draft and the item stays open.
export async function submitObject(
  query: Query,
  customerId: string,
  runId: string,
  itemId: string,
  raw: Readonly<Record<string, string>>
): Promise<ObjectSubmission> {
  const owned = await query(`select status from public.handoff_runs where id = $2 and customer_id = $1`, [customerId, runId]);
  if (!owned.rows.length) throw new SetupError("That checklist no longer exists.");
  if (owned.rows[0].status === "clocked_out") throw new SetupError("This checklist is closed because you've clocked out.");
  const found = await query(
    `select i.object_type, i.object_settings, ri.status, ri.object_data from public.handoff_run_items ri join public.handoff_items i on i.id = ri.item_id
     where ri.run_id = $1 and ri.item_id = $2`,
    [runId, itemId]
  );
  if (!found.rows.length) throw new SetupError("That item isn't on this checklist.");
  const definition = findObjectType(found.rows[0].object_type);
  if (!definition) throw new SetupError("This item has no form.");
  const settings = definition.parseSettings(found.rows[0].object_settings ?? {});
  const effective = settings.ok ? settings.value : definition.defaultSettings;
  const data = definition.parseInput(raw, effective, {});
  const problems = definition.missingForCompletion(data, effective);
  const complete = problems.length === 0;
  await query(
    `update public.handoff_run_items
     set object_data = $3::jsonb, status = case when $4 then 'done' else (case when status = 'done' then 'open' else status end) end,
         note = case when $4 then null else note end, updated_at = now()
     where run_id = $1 and item_id = $2`,
    [runId, itemId, JSON.stringify(data), complete]
  );
  await refreshRunStatus(query, runId);
  const attention = complete ? definition.attention(data, effective) : null;
  const before = found.rows[0];
  const previousAttention = before.status === "done" && before.object_data ? definition.attention(before.object_data, effective) : null;
  return { complete, problems, summary: definition.summarize(data, effective), attention, newlyFlagged: Boolean(attention) && attention !== previousAttention };
}

// The last finished register count's "next day's starting bank", to fill in today's starting bank.
export async function lastStartingBankCents(query: Query, customerId: string, exceptRunId: string | null): Promise<number | null> {
  const result = await query(
    `select ri.object_data from public.handoff_run_items ri
     join public.handoff_runs r on r.id = ri.run_id
     join public.handoff_items i on i.id = ri.item_id
     where r.customer_id = $1 and i.object_type = 'register_count' and ri.status = 'done'
       and ($2::uuid is null or r.id <> $2::uuid)
     order by ri.updated_at desc limit 1`,
    [customerId, exceptRunId]
  );
  const cents = result.rows[0]?.object_data?.totals?.nextStartingBankCents;
  return typeof cents === "number" ? cents : null;
}

// Records that the person clocked out (step 6). Only a finished checklist can be closed this way, and a
// closed one can't be changed afterwards.
export async function markClockedOut(query: Query, customerId: string, runId: string, clockedOutAt: string): Promise<void> {
  const result = await query(
    `update public.handoff_runs set status = 'clocked_out', clocked_out_at = $3::timestamptz, updated_at = now()
     where id = $2 and customer_id = $1 and status in ('complete', 'clocked_out')
     returning id`,
    [customerId, runId, clockedOutAt]
  );
  if (!result.rows.length) throw new SetupError("Finish the checklist first, then clock out.");
}
