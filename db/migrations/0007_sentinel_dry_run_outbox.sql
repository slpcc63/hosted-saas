-- Sentinel's Dry Run outbox (owner request, Dec 28, 2026).
-- One new, empty table. It holds what Sentinel would have sent for accounts on the Dry Run level.
-- No existing table is touched. Accounts that are not on Dry Run never read or write it.
create table public.sentinel_outbox_messages (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customer_profiles(id) on delete cascade,
  -- 'square' is a time card change Sentinel would have made in Square.
  channel text not null check (channel in ('email', 'text', 'square')),
  kind text not null,
  recipient text not null,
  sender text,
  subject text,
  body_html text,
  body_text text not null,
  dedupe_key text,
  created_at timestamp with time zone not null default now(),
  constraint sentinel_outbox_messages_dedupe_key unique (customer_id, dedupe_key)
);
create index sentinel_outbox_messages_customer_idx
  on public.sentinel_outbox_messages (customer_id, created_at desc);
