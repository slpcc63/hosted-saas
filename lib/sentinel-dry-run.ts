import "server-only";

import { db } from "@/lib/db";
import { getSentinelLevel, sentinelProductSlug } from "@/lib/sentinel-delivery";
import {
  alertMissedClockOuts,
  getTimeCardManagerAutomationThresholdHours,
  getTimeCardManagerOverview,
  isTimeCardManagerAutomationLive
} from "@/lib/square-time-card-manager";
import { syncTimeCardEmployeesFromSquare } from "@/lib/time-card-email-workflow";
import { runDryRunMissingPunches } from "@/lib/time-card-missing-punch-workflow";
import { freeLevelPlanNames } from "@/packages/billing/free-levels";

type Query = (statement: string, values: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;

// What a new Dry Run or Preview account starts with. The customer can change any of it.
export const starterConfiguration = {
  checkTimeLocal: "09:00",
  graceMinutes: 30,
  managerSummaryTimeLocal: "15:00",
  periodDays: 7,
  timezone: "America/Los_Angeles",
  weeklyCatchUpDay: 1,
  weeklyCatchUpTimeLocal: "09:00",
  workedResponseHandling: "require_approval"
} as const;

// Dry Run always starts from the starter configuration. Preview keeps what is already set up and
// only uses it for an account that has no check times yet.
export async function applyStarterConfiguration(query: Query, customerId: string, options: { keepExisting: boolean }) {
  if (options.keepExisting) {
    const existing = await query(
      `select 1 from public.square_time_card_manager_schedule_entries where customer_id = $1 limit 1`,
      [customerId]
    );
    if (existing.rows[0]) return false;
  }
  const config = starterConfiguration;
  await query(
    `insert into public.square_time_card_manager_settings (customer_id, notification_mode, automation_enabled)
     values ($1, 'email_and_text', true)
     on conflict (customer_id) do update
       set notification_mode = 'email_and_text', automation_enabled = true, updated_at = now()`,
    [customerId]
  );
  await query(`delete from public.square_time_card_manager_schedule_entries where customer_id = $1`, [customerId]);
  await query(
    `insert into public.square_time_card_manager_schedule_entries (customer_id, day_of_week, run_time_local, timezone, enabled)
     select $1, day, $2, $3, true from generate_series(0, 6) as day`,
    [customerId, config.checkTimeLocal, config.timezone]
  );
  await query(
    `insert into public.time_card_confirmation_settings (
       customer_id, automation_enabled, send_day_of_week, send_time_local, manager_reminder_enabled,
       manager_reminder_time_local, timezone, period_days, same_day_enabled, grace_minutes, worked_response_handling
     ) values ($1, true, $2, $3, true, $4, $5, $6, true, $7, $8)
     on conflict (customer_id) do update set
       automation_enabled = true, send_day_of_week = excluded.send_day_of_week,
       send_time_local = excluded.send_time_local, manager_reminder_enabled = true,
       manager_reminder_time_local = excluded.manager_reminder_time_local, timezone = excluded.timezone,
       period_days = excluded.period_days, same_day_enabled = true, grace_minutes = excluded.grace_minutes,
       worked_response_handling = excluded.worked_response_handling, updated_at = now()`,
    [
      customerId, config.weeklyCatchUpDay, config.weeklyCatchUpTimeLocal, config.managerSummaryTimeLocal,
      config.timezone, config.periodDays, config.graceMinutes, config.workedResponseHandling
    ]
  );
  return true;
}

async function syncTeamIfStale(customerId: string, always: boolean) {
  const row = (await db.query(
    `select max(last_synced_at) > now() - interval '1 day' as fresh
     from public.time_card_employee_contacts where customer_id = $1`,
    [customerId]
  )).rows[0];
  if (always || !row?.fresh) await syncTimeCardEmployeesFromSquare(customerId);
}

// One look at Square for one Dry Run account, for missed clock-ins, clock-outs and time cards left open. Open
// time cards are looked for every time, not only at the account's check times as when live, so the Outbox
// keeps up with Square. `byHand` = the person pressed the button: also refreshes the team and writes the
// weekly reports without waiting for their day.
export async function runDryRunCheck(customerId: string, options: { byHand: boolean; now?: Date }) {
  const now = options.now ?? new Date();
  const level = await getSentinelLevel(customerId);
  if (level.mode !== "dry_run") throw new Error("This account is not on Dry Run");
  let problem: string | null = null;

  try {
    await syncTeamIfStale(customerId, options.byHand);
    const overview = await getTimeCardManagerOverview(customerId);
    if (overview.delivery.canSendEmail && (options.byHand || overview.settings.automationEnabled)) {
      const customer = (await db.query(
        `select id, email, company_name as "companyName", contact_name as "contactName"
         from public.customer_profiles where id = $1`,
        [customerId]
      )).rows[0];
      await alertMissedClockOuts({ customer, thresholdHours: getTimeCardManagerAutomationThresholdHours() });
    }
    const result = await runDryRunMissingPunches(customerId, now, options.byHand);
    if (result?.detection.status === "square_read_unavailable") problem = "Square is not connected for this customer";
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }

  await db.query(
    `update public.subscriptions
     set custom_settings = (custom_settings - 'dryRunLastCheckProblem') || $2::jsonb, updated_at = now()
     where id = $1`,
    [level.subscriptionId, JSON.stringify({
      dryRunLastCheckAt: now.toISOString(),
      ...(problem ? { dryRunLastCheckProblem: problem.slice(0, 300) } : {})
    })]
  );
  return { problem };
}

// Every 15 minutes, with the rest of Sentinel's automation.
export async function runDryRunAutomationBatch(input?: { now?: Date }) {
  if (!isTimeCardManagerAutomationLive()) return { customers: [], status: "automation_disabled" };
  const accounts = (await db.query(
    `select distinct subscriptions.customer_id
     from public.subscriptions
     inner join public.products on products.id = subscriptions.product_id
     inner join public.plans on plans.id = subscriptions.plan_id
     where products.slug = $1 and plans.name = $2 and plans.price = 0 and subscriptions.status = 'active'`,
    [sentinelProductSlug, freeLevelPlanNames.dry_run]
  )).rows;
  const customers = [];
  for (const account of accounts) {
    const customerId = String(account.customer_id);
    try {
      customers.push({ customerId, ...(await runDryRunCheck(customerId, { byHand: false, now: input?.now })) });
    } catch (error) {
      customers.push({ customerId, problem: error instanceof Error ? error.message : String(error) });
    }
  }
  return { customers, status: "completed" };
}
