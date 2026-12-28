// Copies one Stripe subscription into public.subscriptions. Stripe is the source of truth: the
// subscription is always read fresh from Stripe while the customer's row is locked, so repeated,
// late or out-of-order Stripe messages all end in the same, current state.

type Row = Record<string, unknown>;
type Client = {
  query(statement: string, values?: unknown[]): Promise<{ rows: Row[] }>;
  release(): void;
};
type Database = { connect(): Promise<Client> };

export type StripeSubscription = {
  cancel_at?: number | null;
  cancel_at_period_end?: boolean;
  canceled_at?: number | null;
  // Older Stripe API versions keep the period here, newer ones on the item.
  current_period_end?: number | null;
  customer: string | { id: string };
  id: string;
  items: {
    data: Array<{ current_period_end?: number | null; price?: { lookup_key?: string | null } | null }>;
  };
  metadata?: Record<string, string> | null;
  status: string;
};

export type StripeSyncResult =
  | { outcome: "saved"; status: string; subscriptionId: string }
  // Not one of our customers, or a checkout that was never paid: nothing to record.
  | { outcome: "ignored"; reason: "unknown_customer" | "never_started" }
  // A paying customer we can't match to a plan. Must be looked at.
  | { outcome: "plan_missing" };

const toDate = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000) : null);

export function readStripeSubscription(subscription: StripeSubscription) {
  const item = subscription.items.data[0];
  const periodEnd = toDate(item?.current_period_end ?? subscription.current_period_end);
  // Stripe's billing page sets cancel_at on new-style subscriptions and cancel_at_period_end on
  // older ones.
  const accessEndsAt =
    toDate(subscription.cancel_at) ?? (subscription.cancel_at_period_end ? periodEnd : null);

  return {
    accessEndsAt,
    autoRenew: !accessEndsAt && ["active", "trialing", "past_due"].includes(subscription.status),
    billingStatus: subscription.status === "active" ? "current" : subscription.status,
    canceledAt:
      subscription.status === "canceled" ? toDate(subscription.canceled_at) ?? new Date() : null,
    planId: subscription.metadata?.planId ?? null,
    priceLookupKey: item?.price?.lookup_key ?? null,
    renewalDate: periodEnd,
    status: subscription.status
  };
}

async function findPlan(client: Client, lookupKey: string | null, planId: string | null) {
  // The price being paid decides the plan; the plan chosen at checkout is the fallback.
  const result = await client.query(
    `select id, product_id from public.plans
     where stripe_price_lookup_key = $1 or id::text = $2
     order by (stripe_price_lookup_key is not distinct from $1) desc
     limit 1`,
    [lookupKey, planId]
  );

  return result.rows[0] ?? null;
}

async function save(client: Client, stripeCustomerId: string, subscription: StripeSubscription): Promise<StripeSyncResult> {
  const facts = readStripeSubscription(subscription);
  const customerId = (await client.query(
    `select id from public.customer_profiles where stripe_customer_id = $1`,
    [stripeCustomerId]
  )).rows[0]!.id;
  const known = (await client.query(
    `select id, plan_id, product_id from public.subscriptions where stripe_subscription_id = $1`,
    [subscription.id]
  )).rows[0];

  if (!known && !["active", "trialing", "past_due"].includes(facts.status)) {
    return { outcome: "ignored", reason: "never_started" };
  }

  const plan =
    (await findPlan(client, facts.priceLookupKey, known ? null : facts.planId)) ??
    (known ? { id: known.plan_id, product_id: known.product_id } : null);

  if (!plan) {
    return { outcome: "plan_missing" };
  }

  // Someone on a free level who starts paying keeps the same row, and with it their settings.
  const target =
    known ??
    (await client.query(
      `select id from public.subscriptions
       where customer_id = $1 and product_id = $2 and stripe_subscription_id is null
         and status in ('active', 'trialing', 'past_due')
       order by created_at desc limit 1`,
      [customerId, plan.product_id]
    )).rows[0];

  const values = [
    plan.product_id,
    plan.id,
    subscription.id,
    facts.status,
    facts.billingStatus,
    facts.renewalDate,
    facts.canceledAt,
    facts.autoRenew,
    facts.accessEndsAt
  ];

  const saved = target
    ? await client.query(
        `update public.subscriptions
         set product_id = $2, plan_id = $3, stripe_subscription_id = $4, status = $5,
             billing_status = $6, renewal_date = $7, canceled_at = $8, auto_renew = $9,
             access_ends_at = $10,
             past_due_since = case when $5 = 'past_due' then coalesce(past_due_since, now()) end,
             custom_settings = custom_settings - 'testAccess',
             updated_at = now()
         where id = $1
         returning id`,
        [target.id, ...values]
      )
    : await client.query(
        // A returning customer gets a new row that starts with their previous settings.
        `insert into public.subscriptions (
           customer_id, product_id, plan_id, stripe_subscription_id, status, billing_status,
           renewal_date, canceled_at, auto_renew, access_ends_at, past_due_since, custom_settings
         ) values (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
           case when $5 = 'past_due' then now() end,
           coalesce((
             select custom_settings - 'testAccess' from public.subscriptions
             where customer_id = $1 and product_id = $2
             order by created_at desc limit 1
           ), '{}'::jsonb)
         ) returning id`,
        [customerId, ...values]
      );

  return { outcome: "saved", status: facts.status, subscriptionId: String(saved.rows[0]!.id) };
}

export async function syncStripeSubscription(
  database: Database,
  fetchSubscription: (id: string) => Promise<StripeSubscription>,
  stripeSubscriptionId: string
): Promise<StripeSyncResult> {
  const customerOf = ({ customer }: StripeSubscription) =>
    typeof customer === "string" ? customer : customer.id;
  const stripeCustomerId = customerOf(await fetchSubscription(stripeSubscriptionId));
  const client = await database.connect();

  try {
    await client.query("begin");
    const locked = await client.query(
      `select id from public.customer_profiles where stripe_customer_id = $1 for no key update`,
      [stripeCustomerId]
    );
    const result: StripeSyncResult = locked.rows[0]
      ? await save(client, stripeCustomerId, await fetchSubscription(stripeSubscriptionId))
      : { outcome: "ignored", reason: "unknown_customer" };
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
