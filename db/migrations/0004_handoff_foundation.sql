-- Handoff (internal id: closeout), build step 1: tables only.
-- Plan approved by the owner on Dec 17, 2026. Nothing reads or writes these tables yet.
-- Every table is new and starts empty, so this changes nothing that exists today.
-- Business = customer_profiles.id (customer_id), the same convention as the other extensions' tables.

-- One row per business: the clock-out level the owner picks (Dec 9 decision) and the time zone used to
-- read clock-in times.
create table public.handoff_settings (
  customer_id uuid primary key,
  clock_out_level text not null default 'off'
    check (clock_out_level in ('auto', 'unlock', 'nudge', 'off')),
  time_zone text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

-- Up to three shifts per business, shared by all its locations (Dec 17 decisions).
-- position 1..3 plus the unique rule is what caps it at three.
create table public.handoff_shifts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  position smallint not null check (position between 1 and 3),
  name text not null check (length(btrim(name)) > 0),
  starts_at time without time zone not null,
  ends_at time without time zone not null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint handoff_shifts_customer_id_position_key unique (customer_id, position),
  constraint handoff_shifts_not_zero_length check (starts_at <> ends_at)
);

-- Timed parts of a shift, e.g. "3:00 PM Pre-close".
create table public.handoff_sections (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.handoff_shifts(id) on delete cascade,
  position integer not null,
  name text not null check (length(btrim(name)) > 0),
  opens_at time without time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);
create index handoff_sections_shift_id_idx on public.handoff_sections (shift_id, position);

-- Checklist items. weekdays null = every day; otherwise 0 (Sunday) .. 6 (Saturday).
-- object_type/object_settings hold an optional linked object (e.g. the register count form).
-- archived_at hides an item from new checklists while past checklists keep pointing at it.
create table public.handoff_items (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.handoff_sections(id) on delete cascade,
  position integer not null,
  title text not null check (length(btrim(title)) > 0),
  kind text not null default 'task' check (kind in ('task', 'guidance')),
  weekdays smallint[] check (
    weekdays is null
    or (cardinality(weekdays) > 0 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])
  ),
  object_type text,
  object_settings jsonb not null default '{}'::jsonb,
  archived_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint handoff_items_guidance_has_no_object check (kind = 'task' or object_type is null)
);
create index handoff_items_section_id_idx on public.handoff_items (section_id, position);

-- One person's checklist for one shift on one business day.
-- worker_ref / location_ref are the ids from the connected scheduling service, kept vendor-neutral.
create table public.handoff_runs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  shift_id uuid references public.handoff_shifts(id) on delete set null,
  shift_name text not null,
  location_ref text,
  worker_ref text not null,
  worker_name text,
  business_date date not null,
  clocked_in_at timestamp with time zone,
  finished_at timestamp with time zone,
  clocked_out_at timestamp with time zone,
  status text not null default 'open' check (status in ('open', 'complete', 'clocked_out')),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);
create index handoff_runs_customer_date_idx on public.handoff_runs (customer_id, business_date);
create index handoff_runs_worker_idx on public.handoff_runs (customer_id, worker_ref, business_date);

-- Each item on a run. The title is copied so later edits to the checklist don't rewrite history.
-- "not_done" needs a note for the next person (Dec 17 decision).
create table public.handoff_run_items (
  run_id uuid not null references public.handoff_runs(id) on delete cascade,
  item_id uuid not null references public.handoff_items(id) on delete restrict,
  title text not null,
  status text not null default 'open' check (status in ('open', 'done', 'not_done')),
  note text,
  object_data jsonb,
  updated_at timestamp with time zone not null default now(),
  primary key (run_id, item_id),
  constraint handoff_run_items_not_done_needs_note check (
    status <> 'not_done' or length(btrim(coalesce(note, ''))) > 0
  )
);
