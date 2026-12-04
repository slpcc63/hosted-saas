-- Brings an older database (production, still on the September 2026 code) up to the
-- 0001_baseline structure. Every statement is guarded, so on a database that already matches
-- the baseline (QA, new databases) this file changes nothing.
--
-- Production procedure (owner approval at each run), at the moment the new code goes live:
--   1. snapshot  -> compare with the snapshot this file was tested against
--   2. baseline  -> records 0001 without running it
--   3. apply     -> runs this file
-- The whole file is one transaction: if any check below fails, nothing is changed.
--
-- Not touched on purpose (owner decision, Dec 3, 2026): the old tables workspace_profiles,
-- work_items and square_time_card_manager_delivery_log stay as they are.

-- Stop with a clear message rather than guess, if any Square row is linked only to the old
-- workspace and not to a customer. (The September code already writes customer_id.)
do $$
begin
  if exists (select 1 from public.square_connections where customer_id is null) then
    raise exception 'square_connections has rows without customer_id; they need a decision before this migration can run. Nothing was changed.';
  end if;
  if exists (select 1 from public.square_plugin_installations where customer_id is null) then
    raise exception 'square_plugin_installations has rows without customer_id; they need a decision before this migration can run. Nothing was changed.';
  end if;
end
$$;

-- 1. square_connections: per-product connections instead of the old workspace link.
alter table public.square_connections add column if not exists plugin_id text;
alter table public.square_connections drop constraint if exists square_connections_workspace_id_fkey;
alter table public.square_connections drop constraint if exists square_connections_workspace_id_key;
alter table public.square_connections drop column if exists workspace_id;
alter table public.square_connections alter column customer_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'square_connections_plugin_id_check'
      and conrelid = 'public.square_connections'::regclass
  ) then
    alter table public.square_connections
      add constraint square_connections_plugin_id_check
      check (((plugin_id IS NULL) OR (plugin_id = ANY (ARRAY['square-calendar-sink'::text, 'square-time-card-manager'::text]))));
  end if;
end
$$;

drop index if exists public.square_connections_customer_id_idx;
create unique index if not exists square_connections_customer_plugin_idx
  on public.square_connections using btree (customer_id, plugin_id)
  where ((customer_id IS NOT NULL) AND (plugin_id IS NOT NULL));
create unique index if not exists square_connections_legacy_customer_idx
  on public.square_connections using btree (customer_id)
  where ((customer_id IS NOT NULL) AND (plugin_id IS NULL));

-- 2. square_plugin_installations: keyed by customer instead of the old workspace.
alter table public.square_plugin_installations drop constraint if exists square_plugin_installations_workspace_id_fkey;
alter table public.square_plugin_installations drop constraint if exists square_plugin_installations_workspace_id_plugin_id_key;
drop index if exists public.square_plugin_installations_workspace_id_idx;
alter table public.square_plugin_installations drop column if exists workspace_id;
alter table public.square_plugin_installations alter column customer_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'square_plugin_installations_customer_id_plugin_id_key'
      and conrelid = 'public.square_plugin_installations'::regclass
  ) then
    alter table public.square_plugin_installations
      add constraint square_plugin_installations_customer_id_plugin_id_key unique (customer_id, plugin_id);
  end if;
end
$$;

-- 3. square_calendar_sink_settings: drop a duplicate index (the unique rule on customer_id stays).
drop index if exists public.square_calendar_sink_settings_customer_id_idx;

-- 4. Missing check rules. If existing rows break a rule, the migration stops and changes nothing.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'time_card_confirmation_settings_grace_minutes_check'
      and conrelid = 'public.time_card_confirmation_settings'::regclass
  ) then
    alter table public.time_card_confirmation_settings
      add constraint time_card_confirmation_settings_grace_minutes_check
      check (((grace_minutes >= 0) AND (grace_minutes <= 240)));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'time_card_confirmation_settings_worked_response_handling_check'
      and conrelid = 'public.time_card_confirmation_settings'::regclass
  ) then
    alter table public.time_card_confirmation_settings
      add constraint time_card_confirmation_settings_worked_response_handling_check
      check ((worked_response_handling = ANY (ARRAY['require_approval'::text, 'automatic'::text])));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'time_card_employee_contacts_sms_consent_status_check'
      and conrelid = 'public.time_card_employee_contacts'::regclass
  ) then
    alter table public.time_card_employee_contacts
      add constraint time_card_employee_contacts_sms_consent_status_check
      check ((sms_consent_status = ANY (ARRAY['not_opted_in'::text, 'opted_in'::text, 'opted_out'::text])));
  end if;
end
$$;

-- 5. Two Sentinel tables the September code never created.
create table if not exists public."square_time_card_manager_alert_log" (
  "customer_id" uuid not null,
  "timecard_id" text not null,
  "first_alerted_at" timestamp with time zone default now() not null,
  "last_alerted_at" timestamp with time zone default now() not null,
  "alert_count" integer default 1 not null,
  constraint "square_time_card_manager_alert_log_pkey" PRIMARY KEY (customer_id, timecard_id),
  constraint "square_time_card_manager_alert_log_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE
);

create table if not exists public."square_time_card_manager_automation_runs" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "schedule_entry_id" uuid not null,
  "window_started_at" timestamp with time zone not null,
  "status" text default 'started'::text not null,
  "candidate_count" integer default 0 not null,
  "alerts_sent_count" integer default 0 not null,
  "error_message" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  constraint "square_time_card_manager_automation_runs_pkey" PRIMARY KEY (id),
  constraint "square_time_card_manager_auto_schedule_entry_id_window_star_key" UNIQUE (schedule_entry_id, window_started_at),
  constraint "square_time_card_manager_automation_runs_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE,
  constraint "square_time_card_manager_automation_runs_schedule_entry_id_fkey" FOREIGN KEY (schedule_entry_id) REFERENCES square_time_card_manager_schedule_entries(id) ON DELETE CASCADE
);
