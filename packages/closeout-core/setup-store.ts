// Reading and changing a business's Handoff checklist setup (shifts, sections, items).
// Takes a `query` function instead of importing the app's database, so it can be tested on its own.
// Every statement is scoped by customer_id, so one business can never read or change another's setup.
import {
  itemKinds,
  maxShiftsPerBusiness,
  type ChecklistItem,
  type ItemKind,
  type Section,
  type Shift,
  type Weekday
} from "./model.ts";
import { checkShiftSetup, type ShiftSetupProblem } from "./shifts.ts";
import { isLocalTime } from "./time.ts";
import type { ExampleShift } from "./example-checklist.ts";
import { findObjectType } from "./objects/index.ts";

export type Query = (statement: string, values: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }>;

export class SetupError extends Error {}

export type SectionWithItems = Section & { items: ChecklistItem[] };
export type ShiftWithSections = Shift & { sections: SectionWithItems[] };

const hhmm = (value: string | null) => (value === null ? null : String(value).slice(0, 5));

function cleanName(value: string, what: string) {
  const name = value.trim();
  if (!name) throw new SetupError(`Give the ${what} a name.`);
  if (name.length > 200) throw new SetupError(`That ${what} name is too long (200 characters at most).`);
  return name;
}

function cleanTime(value: string, what: string) {
  if (!isLocalTime(value)) throw new SetupError(`Enter the ${what} as a time, like 09:30.`);
  return value;
}

function cleanWeekdays(values: readonly number[] | null): Weekday[] | null {
  if (values === null || values.length === 0) return null;
  const unique = [...new Set(values)].sort((a, b) => a - b);
  if (unique.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) throw new SetupError("Pick days from Sunday to Saturday.");
  return unique.length === 7 ? null : (unique as Weekday[]);
}

function cleanKind(value: string): ItemKind {
  if (!(itemKinds as readonly string[]).includes(value)) throw new SetupError("Pick whether this is a checklist item or a reminder.");
  return value as ItemKind;
}

export function describeShiftProblem(problem: ShiftSetupProblem, names: ReadonlyMap<string, string>): string {
  switch (problem.code) {
    case "too_many_shifts": return `A business can have up to ${problem.max} shifts.`;
    case "overlap": return `"${names.get(problem.shiftIds[0])}" and "${names.get(problem.shiftIds[1])}" overlap. Shifts can't share hours, because the clock-in time picks the checklist.`;
    case "zero_length": return "A shift needs different start and end times.";
    case "bad_time": return "Enter shift times like 09:30.";
    case "missing_name": return "Give the shift a name.";
    case "duplicate_position":
    case "bad_position": return "Something went wrong with the shift order. Nothing was changed.";
  }
}

export async function loadSetup(query: Query, customerId: string): Promise<ShiftWithSections[]> {
  const [shifts, sections, items] = await Promise.all([
    query(
      `select id, position, name, starts_at::text, ends_at::text from public.handoff_shifts
       where customer_id = $1 order by position`,
      [customerId]
    ),
    query(
      `select s.id, s.shift_id, s.position, s.name, s.opens_at::text from public.handoff_sections s
       join public.handoff_shifts sh on sh.id = s.shift_id
       where sh.customer_id = $1 order by s.position, s.created_at`,
      [customerId]
    ),
    query(
      `select i.id, i.section_id, i.position, i.title, i.kind, i.weekdays, i.object_type, i.object_settings
       from public.handoff_items i
       join public.handoff_sections s on s.id = i.section_id
       join public.handoff_shifts sh on sh.id = s.shift_id
       where sh.customer_id = $1 and i.archived_at is null order by i.position, i.created_at`,
      [customerId]
    )
  ]);

  const itemsBySection = new Map<string, ChecklistItem[]>();
  for (const row of items.rows) {
    const list = itemsBySection.get(row.section_id) ?? [];
    list.push({
      id: row.id,
      sectionId: row.section_id,
      position: row.position,
      title: row.title,
      kind: row.kind,
      weekdays: row.weekdays,
      objectType: row.object_type,
      objectSettings: row.object_settings ?? {}
    });
    itemsBySection.set(row.section_id, list);
  }
  const sectionsByShift = new Map<string, SectionWithItems[]>();
  for (const row of sections.rows) {
    const list = sectionsByShift.get(row.shift_id) ?? [];
    list.push({
      id: row.id,
      shiftId: row.shift_id,
      position: row.position,
      name: row.name,
      opensAt: hhmm(row.opens_at),
      items: itemsBySection.get(row.id) ?? []
    });
    sectionsByShift.set(row.shift_id, list);
  }
  return shifts.rows.map((row) => ({
    id: row.id,
    position: row.position,
    name: row.name,
    startsAt: hhmm(row.starts_at)!,
    endsAt: hhmm(row.ends_at)!,
    sections: sectionsByShift.get(row.id) ?? []
  }));
}

async function currentShifts(query: Query, customerId: string): Promise<Shift[]> {
  const result = await query(
    `select id, position, name, starts_at::text, ends_at::text from public.handoff_shifts where customer_id = $1`,
    [customerId]
  );
  return result.rows.map((row) => ({ id: row.id, position: row.position, name: row.name, startsAt: hhmm(row.starts_at)!, endsAt: hhmm(row.ends_at)! }));
}

function assertShiftsOk(shifts: Shift[]) {
  const problems = checkShiftSetup(shifts);
  if (problems.length) {
    const names = new Map(shifts.map((shift) => [shift.id, shift.name]));
    throw new SetupError(describeShiftProblem(problems[0], names));
  }
}

export type ShiftInput = { name: string; startsAt: string; endsAt: string };

export async function addShift(query: Query, customerId: string, input: ShiftInput): Promise<string> {
  const name = cleanName(input.name, "shift");
  const startsAt = cleanTime(input.startsAt, "start time");
  const endsAt = cleanTime(input.endsAt, "end time");
  const existing = await currentShifts(query, customerId);
  if (existing.length >= maxShiftsPerBusiness) throw new SetupError(`A business can have up to ${maxShiftsPerBusiness} shifts.`);
  const used = new Set(existing.map((shift) => shift.position));
  const position = [1, 2, 3].find((slot) => !used.has(slot))!;
  assertShiftsOk([...existing, { id: "new", position, name, startsAt, endsAt }]);
  const result = await query(
    `insert into public.handoff_shifts (customer_id, position, name, starts_at, ends_at)
     values ($1, $2, $3, $4, $5) returning id`,
    [customerId, position, name, startsAt, endsAt]
  );
  return result.rows[0].id;
}

export async function updateShift(query: Query, customerId: string, shiftId: string, input: ShiftInput): Promise<void> {
  const name = cleanName(input.name, "shift");
  const startsAt = cleanTime(input.startsAt, "start time");
  const endsAt = cleanTime(input.endsAt, "end time");
  const existing = await currentShifts(query, customerId);
  if (!existing.some((shift) => shift.id === shiftId)) throw new SetupError("That shift no longer exists.");
  assertShiftsOk(existing.map((shift) => (shift.id === shiftId ? { ...shift, name, startsAt, endsAt } : shift)));
  await query(
    `update public.handoff_shifts set name = $3, starts_at = $4, ends_at = $5, updated_at = now()
     where id = $2 and customer_id = $1`,
    [customerId, shiftId, name, startsAt, endsAt]
  );
}

// A shift whose items appear on past checklists can't be deleted (that history would be lost).
export async function deleteShift(query: Query, customerId: string, shiftId: string): Promise<void> {
  const used = await query(
    `select 1 from public.handoff_run_items ri
     join public.handoff_items i on i.id = ri.item_id
     join public.handoff_sections s on s.id = i.section_id
     join public.handoff_shifts sh on sh.id = s.shift_id
     where sh.id = $2 and sh.customer_id = $1 limit 1`,
    [customerId, shiftId]
  );
  if (used.rows.length) throw new SetupError("This shift has been used on past checklists, so it can't be deleted. Rename it or change its items instead.");
  await query(`delete from public.handoff_shifts where id = $2 and customer_id = $1`, [customerId, shiftId]);
}

async function assertShiftOwned(query: Query, customerId: string, shiftId: string) {
  const result = await query(`select 1 from public.handoff_shifts where id = $2 and customer_id = $1`, [customerId, shiftId]);
  if (!result.rows.length) throw new SetupError("That shift no longer exists.");
}

async function assertSectionOwned(query: Query, customerId: string, sectionId: string) {
  const result = await query(
    `select 1 from public.handoff_sections s join public.handoff_shifts sh on sh.id = s.shift_id
     where s.id = $2 and sh.customer_id = $1`,
    [customerId, sectionId]
  );
  if (!result.rows.length) throw new SetupError("That part of the shift no longer exists.");
}

export type SectionInput = { name: string; opensAt: string | null };

function cleanSection(input: SectionInput) {
  const opensAt = input.opensAt?.trim() ? cleanTime(input.opensAt.trim(), "time this part starts") : null;
  return { name: cleanName(input.name, "part of the shift"), opensAt };
}

export async function addSection(query: Query, customerId: string, shiftId: string, input: SectionInput): Promise<string> {
  const { name, opensAt } = cleanSection(input);
  await assertShiftOwned(query, customerId, shiftId);
  const result = await query(
    `insert into public.handoff_sections (shift_id, position, name, opens_at)
     select $1, coalesce(max(position), 0) + 1, $2, $3 from public.handoff_sections where shift_id = $1
     returning id`,
    [shiftId, name, opensAt]
  );
  return result.rows[0].id;
}

export async function updateSection(query: Query, customerId: string, sectionId: string, input: SectionInput): Promise<void> {
  const { name, opensAt } = cleanSection(input);
  await assertSectionOwned(query, customerId, sectionId);
  await query(`update public.handoff_sections set name = $2, opens_at = $3, updated_at = now() where id = $1`, [sectionId, name, opensAt]);
}

export async function deleteSection(query: Query, customerId: string, sectionId: string): Promise<void> {
  await assertSectionOwned(query, customerId, sectionId);
  const used = await query(
    `select 1 from public.handoff_run_items ri join public.handoff_items i on i.id = ri.item_id where i.section_id = $1 limit 1`,
    [sectionId]
  );
  if (used.rows.length) throw new SetupError("This part of the shift has been used on past checklists, so it can't be deleted. Remove its items one by one instead.");
  await query(`delete from public.handoff_sections where id = $1`, [sectionId]);
}

export type ItemInput = { title: string; kind: string; weekdays: readonly number[] | null };

function cleanItem(input: ItemInput) {
  const title = input.title.trim();
  if (!title) throw new SetupError("Write what needs doing.");
  if (title.length > 500) throw new SetupError("That item is too long (500 characters at most).");
  return { title, kind: cleanKind(input.kind), weekdays: cleanWeekdays(input.weekdays) };
}

export async function addItem(query: Query, customerId: string, sectionId: string, input: ItemInput): Promise<string> {
  const { title, kind, weekdays } = cleanItem(input);
  await assertSectionOwned(query, customerId, sectionId);
  const result = await query(
    `insert into public.handoff_items (section_id, position, title, kind, weekdays)
     select $1, coalesce(max(position), 0) + 1, $2, $3, $4::smallint[] from public.handoff_items where section_id = $1
     returning id`,
    [sectionId, title, kind, weekdays]
  );
  return result.rows[0].id;
}

async function assertItemOwned(query: Query, customerId: string, itemId: string) {
  const result = await query(
    `select i.object_type from public.handoff_items i
     join public.handoff_sections s on s.id = i.section_id
     join public.handoff_shifts sh on sh.id = s.shift_id
     where i.id = $2 and sh.customer_id = $1 and i.archived_at is null`,
    [customerId, itemId]
  );
  if (!result.rows.length) throw new SetupError("That item no longer exists.");
  return result.rows[0] as { object_type: string | null };
}

export async function updateItem(query: Query, customerId: string, itemId: string, input: ItemInput): Promise<void> {
  const { title, kind, weekdays } = cleanItem(input);
  const current = await assertItemOwned(query, customerId, itemId);
  if (kind === "guidance" && current.object_type) throw new SetupError("An item with a linked form can't be a reminder.");
  await query(
    `update public.handoff_items set title = $2, kind = $3, weekdays = $4::smallint[], updated_at = now() where id = $1`,
    [itemId, title, kind, weekdays]
  );
}

// Items used on past checklists are hidden (archived) instead of deleted, so history stays intact.
export async function removeItem(query: Query, customerId: string, itemId: string): Promise<"deleted" | "archived"> {
  await assertItemOwned(query, customerId, itemId);
  const used = await query(`select 1 from public.handoff_run_items where item_id = $1 limit 1`, [itemId]);
  if (used.rows.length) {
    await query(`update public.handoff_items set archived_at = now(), updated_at = now() where id = $1`, [itemId]);
    return "archived";
  }
  await query(`delete from public.handoff_items where id = $1`, [itemId]);
  return "deleted";
}

export type Direction = "up" | "down";

// Swaps a row with its neighbour and renumbers the group 1..n in one statement.
async function reorder(query: Query, table: "handoff_items" | "handoff_sections", ids: string[], id: string, direction: Direction) {
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return;
  [ids[index], ids[target]] = [ids[target], ids[index]];
  await query(
    `update public.${table} t set position = o.position, updated_at = now()
     from unnest($1::uuid[]) with ordinality as o(id, position) where t.id = o.id`,
    [ids]
  );
}

// Moves an item up or down within its part of the shift.
export async function moveItem(query: Query, customerId: string, itemId: string, direction: Direction): Promise<void> {
  await assertItemOwned(query, customerId, itemId);
  const siblings = await query(
    `select id from public.handoff_items
     where section_id = (select section_id from public.handoff_items where id = $1) and archived_at is null
     order by position, created_at`,
    [itemId]
  );
  await reorder(query, "handoff_items", siblings.rows.map((row) => row.id), itemId, direction);
}

// Moves a part of the shift up or down within its shift.
export async function moveSection(query: Query, customerId: string, sectionId: string, direction: Direction): Promise<void> {
  await assertSectionOwned(query, customerId, sectionId);
  const siblings = await query(
    `select id from public.handoff_sections
     where shift_id = (select shift_id from public.handoff_sections where id = $1)
     order by position, created_at`,
    [sectionId]
  );
  await reorder(query, "handoff_sections", siblings.rows.map((row) => row.id), sectionId, direction);
}

// Loads the coffee-shop example as the business's first shift, in one statement (all or nothing).
// Refused once the business has any shift, so it never mixes into a real setup.
export async function loadExample(query: Query, customerId: string, example: ExampleShift): Promise<void> {
  const existing = await currentShifts(query, customerId);
  if (existing.length) throw new SetupError("The example can only be loaded before any shifts are set up.");
  await query(
    `with shift as (
       insert into public.handoff_shifts (customer_id, position, name, starts_at, ends_at)
       select $1, 1, $2, $3, $4
       where not exists (select 1 from public.handoff_shifts where customer_id = $1)
       returning id
     ),
     section_input as (
       select ordinality::int as position, value as section
       from jsonb_array_elements($5::jsonb) with ordinality
     ),
     sections as (
       insert into public.handoff_sections (shift_id, position, name, opens_at)
       select shift.id, si.position, si.section->>'name', (si.section->>'opensAt')::time
       from shift cross join section_input si
       returning id, position
     )
     insert into public.handoff_items (section_id, position, title, kind, weekdays)
     select sections.id, item.ordinality::int, item.value->>'title', item.value->>'kind',
            case when jsonb_typeof(item.value->'weekdays') = 'array'
                 then array(select jsonb_array_elements_text(item.value->'weekdays')::smallint)
            end
     from sections
     join section_input si on si.position = sections.position
     cross join lateral jsonb_array_elements(si.section->'items') with ordinality as item(value, ordinality)`,
    [customerId, example.name, example.startsAt, example.endsAt, JSON.stringify(example.sections)]
  );
}

// Links an object (e.g. the register count form) to a checklist item, or unlinks it (type null).
// The object type checks the manager's settings before they are saved.
export async function setItemObject(
  query: Query,
  customerId: string,
  itemId: string,
  objectType: string | null,
  rawSettings: Readonly<Record<string, unknown>>
): Promise<void> {
  await assertItemOwned(query, customerId, itemId);
  if (!objectType) {
    await query(`update public.handoff_items set object_type = null, object_settings = '{}'::jsonb, updated_at = now() where id = $1`, [itemId]);
    return;
  }
  const definition = findObjectType(objectType);
  if (!definition) throw new SetupError("That kind of form isn't available.");
  const kind = await query(`select kind from public.handoff_items where id = $1`, [itemId]);
  if (kind.rows[0]?.kind !== "task") throw new SetupError("Only checklist items can have a form. Reminders can't.");
  const parsed = definition.parseSettings(rawSettings);
  if (!parsed.ok) throw new SetupError(parsed.problems.join(" "));
  await query(
    `update public.handoff_items set object_type = $2, object_settings = $3::jsonb, updated_at = now() where id = $1`,
    [itemId, definition.type, JSON.stringify(parsed.value)]
  );
}
