// Test access: an admin can switch a product on for an account without payment,
// so the owner can test paid features. QA and local development only; it refuses
// to run in production (owner decision 2026-12-09).
//
// A grant is an ordinary subscriptions row, so every existing access check
// (getActiveSubscriptionForProduct) sees it with no other change. It is marked
// billing_status = 'complimentary' and custom_settings.testAccess = true, has no
// Stripe id, and can be removed only through revokeTestAccess.

type QueryResult = { rows: Array<Record<string, unknown>> };
type Query = (statement: string, values: unknown[]) => Promise<QueryResult>;
type Environment = Readonly<Record<string, string | undefined>>;

export const testAccessBillingStatus = "complimentary";

export function isTestAccessAllowed(environment: Environment = process.env) {
  if (environment.VERCEL_ENV === "production") {
    return false;
  }

  if (environment.VERCEL_ENV === "preview") {
    return true;
  }

  return !environment.VERCEL_ENV && environment.NODE_ENV === "development";
}

export class TestAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TestAccessError";
  }
}

function assertAllowed(environment: Environment) {
  if (!isTestAccessAllowed(environment)) {
    throw new TestAccessError("Test access can only be granted in QA or local development.");
  }
}

export async function grantTestAccess(
  query: Query,
  input: { customerEmail: string; grantedByUserId: string; planId: string },
  environment: Environment = process.env
) {
  assertAllowed(environment);

  const email = input.customerEmail.trim().toLowerCase();
  const customer = (await query(
    `select id from public.customer_profiles where lower(email) = $1 order by created_at limit 2`,
    [email]
  )).rows;

  if (customer.length === 0) {
    throw new TestAccessError("No account uses that email. The person must sign in once first.");
  }

  if (customer.length > 1) {
    throw new TestAccessError("More than one account uses that email.");
  }

  const customerId = String(customer[0]!.id);
  const plan = (await query(
    `select id, product_id from public.plans where id = $1 and is_active = true limit 1`,
    [input.planId]
  )).rows[0];

  if (!plan) {
    throw new TestAccessError("That plan was not found.");
  }

  const existing = (await query(
    `select id from public.subscriptions
     where customer_id = $1 and product_id = $2
       and status in ('active', 'trialing', 'past_due')
     limit 1`,
    [customerId, plan.product_id]
  )).rows[0];

  if (existing) {
    return { created: false, customerId, subscriptionId: String(existing.id) };
  }

  const inserted = await query(
    `insert into public.subscriptions (
       customer_id, product_id, plan_id, status, billing_status,
       renewal_date, auto_renew, custom_settings, updated_at
     ) values ($1, $2, $3, 'active', $4, null, false, $5::jsonb, now())
     returning id`,
    [
      customerId,
      plan.product_id,
      plan.id,
      testAccessBillingStatus,
      JSON.stringify({
        grantedAt: new Date().toISOString(),
        grantedByUserId: input.grantedByUserId,
        testAccess: true
      })
    ]
  );

  return { created: true, customerId, subscriptionId: String(inserted.rows[0]!.id) };
}

export async function revokeTestAccess(
  query: Query,
  input: { subscriptionId: string },
  environment: Environment = process.env
) {
  assertAllowed(environment);

  const result = await query(
    `update public.subscriptions
     set status = 'canceled', canceled_at = now(), updated_at = now()
     where id = $1
       and billing_status = $2
       and stripe_subscription_id is null
       and custom_settings ->> 'testAccess' = 'true'
       and status <> 'canceled'
     returning id`,
    [input.subscriptionId, testAccessBillingStatus]
  );

  return { revoked: result.rows.length === 1 };
}

export async function listTestAccessGrants(query: Query) {
  const result = await query(
    `select subscriptions.id, subscriptions.status, subscriptions.renewal_date,
            subscriptions.custom_settings, customers.email, customers.company_name,
            products.title as product_title, plans.name as plan_name
     from public.subscriptions
     inner join public.customer_profiles customers on customers.id = subscriptions.customer_id
     inner join public.products on products.id = subscriptions.product_id
     left join public.plans on plans.id = subscriptions.plan_id
     where subscriptions.billing_status = $1
       and subscriptions.custom_settings ->> 'testAccess' = 'true'
       and subscriptions.status <> 'canceled'
     order by subscriptions.created_at desc`,
    [testAccessBillingStatus]
  );

  return result.rows.map((row) => ({
    companyName: typeof row.company_name === "string" ? row.company_name : null,
    email: String(row.email),
    id: String(row.id),
    planName: typeof row.plan_name === "string" ? row.plan_name : null,
    productTitle: String(row.product_title),
    status: String(row.status)
  }));
}
