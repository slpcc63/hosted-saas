// Free subscription levels an admin can put an account on, in any environment
// (owner request, Dec 28, 2026):
//   dry_run  the product runs on real data but sends nothing. No end date.
//   preview  free and live. Ends after one month unless the admin picks "no end date".
//
// A level is an ordinary subscriptions row on one of two price-0 plans, so the existing access
// check sees it, and starting a paid plan (which changes plan_id) ends it. The end date is
// subscriptions.access_ends_at, which the access check honours.

type QueryResult = { rows: Array<Record<string, unknown>> };
type Query = (statement: string, values: unknown[]) => Promise<QueryResult>;

export type FreeLevel = "dry_run" | "preview";

export const freeLevelPlanNames: Record<FreeLevel, string> = {
  dry_run: "Dry Run",
  preview: "Preview"
};

export const previewLength = "1 month";

export class FreeLevelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FreeLevelError";
  }
}

export function isFreeLevel(value: unknown): value is FreeLevel {
  return value === "dry_run" || value === "preview";
}

export function freeLevelFromPlan(planName: string | null | undefined): FreeLevel | null {
  if (planName === freeLevelPlanNames.dry_run) return "dry_run";
  if (planName === freeLevelPlanNames.preview) return "preview";
  return null;
}

const freePlanNames = Object.values(freeLevelPlanNames);

export async function startFreeLevel(
  query: Query,
  input: {
    customerEmail: string;
    grantedByUserId: string;
    level: FreeLevel;
    noEndDate?: boolean;
    productSlug: string;
  }
) {
  const customers = (await query(
    `select id from public.customer_profiles where lower(email) = $1 order by created_at limit 2`,
    [input.customerEmail.trim().toLowerCase()]
  )).rows;
  if (customers.length === 0) {
    throw new FreeLevelError("No account uses that email. The person must sign in once first.");
  }
  if (customers.length > 1) {
    throw new FreeLevelError("More than one account uses that email.");
  }
  const customerId = String(customers[0]!.id);

  const plan = (await query(
    `select plans.id, plans.product_id
     from public.plans
     inner join public.products on products.id = plans.product_id
     where products.slug = $1 and plans.name = $2 and plans.price = 0
     limit 1`,
    [input.productSlug, freeLevelPlanNames[input.level]]
  )).rows[0];
  if (!plan) {
    throw new FreeLevelError("That level isn't set up for this product.");
  }

  const current = (await query(
    `select id, stripe_subscription_id
     from public.subscriptions
     where customer_id = $1 and product_id = $2 and status in ('active', 'trialing', 'past_due')
     order by created_at desc
     for update`,
    [customerId, plan.product_id]
  )).rows;
  if (current.some((row) => row.stripe_subscription_id)) {
    throw new FreeLevelError("That account has a paid plan. Cancel it in Stripe before starting a free level.");
  }

  const now = new Date().toISOString();
  const settings = JSON.stringify({ grantedAt: now, grantedByUserId: input.grantedByUserId });
  // Survives leaving Dry Run, so the product can clear what the dry run made up. Restarting
  // Dry Run on an account already on it keeps the original start.
  const dryRunStart = JSON.stringify(input.level === "dry_run" ? { dryRunStartedAt: now } : {});
  let subscriptionId: string;

  if (current[0]) {
    subscriptionId = String(current[0].id);
    await query(
      `update public.subscriptions
       set plan_id = $2, status = 'active', billing_status = 'complimentary', auto_renew = false,
           renewal_date = null,
           custom_settings = $4::jsonb || (custom_settings - 'testAccess') || $3::jsonb,
           updated_at = now()
       where id = $1`,
      [subscriptionId, plan.id, settings, dryRunStart]
    );
  } else {
    const inserted = await query(
      `insert into public.subscriptions (
         customer_id, product_id, plan_id, status, billing_status, auto_renew, custom_settings, updated_at
       ) values ($1, $2, $3, 'active', 'complimentary', false, $4::jsonb || $5::jsonb, now())
       returning id`,
      [customerId, plan.product_id, plan.id, dryRunStart, settings]
    );
    subscriptionId = String(inserted.rows[0]!.id);
  }

  await setFreeLevelEnd(query, {
    noEndDate: input.level === "dry_run" || Boolean(input.noEndDate),
    subscriptionId
  });
  return { customerId, subscriptionId };
}

// Preview: one month from now, or no end date. Also brings back a preview that has ended.
// Dry Run never has an end date.
export async function setFreeLevelEnd(query: Query, input: { noEndDate: boolean; subscriptionId: string }) {
  const result = await query(
    `update public.subscriptions
     set access_ends_at = case when $2::boolean then null else now() + $3::interval end,
         updated_at = now()
     from public.plans
     where subscriptions.id = $1
       and plans.id = subscriptions.plan_id
       and plans.price = 0
       and (plans.name = $4 or ($2::boolean and plans.name = $5))
       and subscriptions.status = 'active'
       and subscriptions.stripe_subscription_id is null
     returning subscriptions.id`,
    [input.subscriptionId, input.noEndDate, previewLength, freeLevelPlanNames.preview, freeLevelPlanNames.dry_run]
  );
  if (!result.rows[0]) {
    throw new FreeLevelError("That free level was already ended or changed.");
  }
}

// customerId is passed when the customer stops it themselves, so they can only end their own.
export async function endFreeLevel(query: Query, input: { customerId?: string; subscriptionId: string }) {
  const result = await query(
    `update public.subscriptions
     set status = 'canceled', canceled_at = now(), updated_at = now()
     from public.plans
     where subscriptions.id = $1
       and ($2::uuid is null or subscriptions.customer_id = $2::uuid)
       and plans.id = subscriptions.plan_id
       and plans.price = 0
       and plans.name = any($3::text[])
       and subscriptions.stripe_subscription_id is null
       and subscriptions.status <> 'canceled'
     returning subscriptions.customer_id`,
    [input.subscriptionId, input.customerId ?? null, freePlanNames]
  );
  return result.rows[0] ? { customerId: String(result.rows[0].customer_id) } : null;
}

export async function listFreeLevels(query: Query, productSlug: string) {
  const result = await query(
    `select subscriptions.id, subscriptions.custom_settings, subscriptions.access_ends_at,
            customers.email, customers.company_name, plans.name as plan_name
     from public.subscriptions
     inner join public.customer_profiles customers on customers.id = subscriptions.customer_id
     inner join public.products on products.id = subscriptions.product_id
     inner join public.plans on plans.id = subscriptions.plan_id
     where products.slug = $1
       and plans.price = 0
       and plans.name = any($2::text[])
       and subscriptions.status = 'active'
     order by subscriptions.created_at desc`,
    [productSlug, freePlanNames]
  );
  return result.rows.flatMap((row) => {
    const level = freeLevelFromPlan(String(row.plan_name));
    const settings = (row.custom_settings ?? {}) as Record<string, unknown>;
    const endsAt = row.access_ends_at ? new Date(String(row.access_ends_at)) : null;
    return level
      ? [{
          companyName: typeof row.company_name === "string" && row.company_name ? row.company_name : null,
          email: String(row.email),
          ended: Boolean(endsAt && endsAt.getTime() <= Date.now()),
          endsAt,
          grantedAt: typeof settings.grantedAt === "string" ? new Date(settings.grantedAt) : null,
          id: String(row.id),
          level
        }]
      : [];
  });
}
