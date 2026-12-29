import type { RunItemStatus, RunStatus } from "./model.ts";
import { findObjectType } from "./objects/index.ts";
import type { Query } from "./setup-store.ts";

export function managerDate(input: string | string[] | undefined, today: string) {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input) || input.startsWith("0000")) return today;
  const date = new Date(input + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(input) ? input : today;
}

export function adjacentDay(day: string, offset: -1 | 1) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().split("T")[0];
}

export const managerStatus: Record<RunStatus, string> = {
  open: "In progress",
  complete: "Finished",
  clocked_out: "Clocked out"
};

export function managerProgress(items: readonly { status: RunItemStatus }[]) {
  return `${items.filter((item) => item.status !== "open").length} of ${items.length} done`;
}

type Person = { workerName: string; shiftName: string; preview: boolean };
type Entry = Person & { id: string; title: string };
type Checklist = Person & {
  id: string;
  status: RunStatus;
  finishedAt: Date | null;
  items: { id: string; title: string; status: RunItemStatus; note: string | null }[];
};

export async function loadManagerDay(query: Query, customerId: string, day: string) {
  // Keep the names and titles saved on the run, including items archived since that day.
  const { rows } = await query(
    `select r.id, r.worker_name, r.worker_ref, r.shift_name, r.status, r.finished_at,
            ri.item_id, ri.title, ri.status as item_status, ri.note, ri.updated_at,
            ri.object_data, i.object_type, i.object_settings
     from public.handoff_runs r
     left join public.handoff_shifts sh on sh.id = r.shift_id and sh.customer_id = r.customer_id
     left join public.handoff_run_items ri on ri.run_id = r.id
     left join public.handoff_items i on i.id = ri.item_id
     left join public.handoff_sections s on s.id = i.section_id
     where r.customer_id = $1 and r.business_date = $2
     order by sh.position nulls last, coalesce(nullif(trim(r.worker_name), ''), 'Someone'), r.id,
              s.position, i.position, ri.item_id`,
    [customerId, day]
  );

  const runs = new Map<string, Checklist>();
  const notes: (Entry & { note: string; at: Date })[] = [];
  const forms: (Entry & { summary: string; attention: string | null })[] = [];
  for (const row of rows) {
    const person = {
      workerName: row.worker_name?.trim() || "Someone",
      shiftName: row.shift_name,
      preview: row.worker_ref.startsWith("preview-")
    };
    let run = runs.get(row.id);
    if (!run) {
      run = { ...person, id: row.id, status: row.status, finishedAt: row.finished_at, items: [] };
      runs.set(row.id, run);
    }
    if (!row.item_id) continue;
    run.items.push({ id: row.item_id, title: row.title, status: row.item_status, note: row.note });
    const entry = { ...person, id: `${row.id}:${row.item_id}`, title: row.title };
    if (row.item_status === "not_done") {
      notes.push({ ...entry, note: row.note, at: row.updated_at });
    }

    const form = findObjectType(row.object_type);
    if (!form) continue;
    const parsed = form.parseSettings(row.object_settings ?? {});
    const settings = parsed.ok ? parsed.value : form.defaultSettings;
    const data = row.object_data;
    forms.push({
      ...entry,
      summary: data == null ? "Not counted yet" : form.summarize(data, settings),
      attention: data == null ? null : form.attention(data, settings)
    });
  }
  notes.sort((a, b) => b.at.getTime() - a.at.getTime());
  return { runs: [...runs.values()], notes, forms };
}
