-- Handoff (internal id: closeout), build step 3b: staff enrollment and sign-in with a 6-digit code.
-- Plan approved by the owner on Dec 17, 2026. Every table is new and starts empty; nothing existing changes.
-- Staff are separate from business accounts (the "user"/"session" sign-in tables): a staff member can only
-- ever open their own Handoff checklists.

-- One row per person a business enrolls. worker_ref is their id in the connected scheduling service, filled
-- in once that connection exists (step 3c). removed_at keeps past checklists while ending access.
create table public.handoff_staff (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null,
  worker_ref text,
  name text not null check (length(btrim(name)) between 1 and 80),
  email text check (email = lower(btrim(email)) and length(email) between 3 and 254),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  invited_at timestamp with time zone,
  first_signed_in_at timestamp with time zone,
  removed_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint handoff_staff_needs_contact check (email is not null or phone is not null)
);
create unique index handoff_staff_customer_email_key on public.handoff_staff (customer_id, email) where removed_at is null;
create unique index handoff_staff_customer_phone_key on public.handoff_staff (customer_id, phone) where removed_at is null;
create unique index handoff_staff_customer_worker_key on public.handoff_staff (customer_id, worker_ref) where removed_at is null;
create index handoff_staff_email_idx on public.handoff_staff (email) where removed_at is null;
create index handoff_staff_phone_idx on public.handoff_staff (phone) where removed_at is null;

-- Sign-in codes. Only a keyed hash is stored, never the code. challenge_id ties a code to the browser that
-- asked for it. destination is the email address or phone number the code went to.
create table public.handoff_staff_codes (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null,
  destination text not null,
  code_hash text not null,
  attempts smallint not null default 0,
  expires_at timestamp with time zone not null,
  used_at timestamp with time zone,
  created_at timestamp with time zone not null default now()
);
create index handoff_staff_codes_challenge_idx on public.handoff_staff_codes (challenge_id, created_at desc);
create index handoff_staff_codes_destination_idx on public.handoff_staff_codes (destination, created_at);

-- How many codes went to one address lately, so nobody can flood an inbox or keep guessing.
create table public.handoff_staff_code_limits (
  destination text primary key,
  window_started_at timestamp with time zone not null default now(),
  sent_count integer not null default 1,
  last_sent_at timestamp with time zone not null default now()
);

-- Signed-in phones. Only a hash of the cookie is stored. verified_destination is the address the person
-- proved they own: if the manager changes or removes that address, the phone is signed out.
create table public.handoff_staff_sessions (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.handoff_staff(id) on delete cascade,
  token_hash text not null unique,
  verified_destination text not null,
  last_seen_at timestamp with time zone not null default now(),
  revoked_at timestamp with time zone,
  created_at timestamp with time zone not null default now()
);
create index handoff_staff_sessions_staff_id_idx on public.handoff_staff_sessions (staff_id);
