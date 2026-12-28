-- Two dates the shared access check (packages/billing/access-rule.ts) needs. Both are empty for
-- every existing subscription, which means "no change".

alter table public.subscriptions
  -- Access stops at this moment whatever the status says. Null = no end date. Set when a customer
  -- cancels in Stripe, and for free levels that run for a limited time.
  add column access_ends_at timestamp with time zone,
  -- When the current run of failed payments started. Null = payments are fine.
  add column past_due_since timestamp with time zone;

-- Anyone already past due starts their grace period now instead of keeping access with no end.
update public.subscriptions set past_due_since = now() where status = 'past_due';
