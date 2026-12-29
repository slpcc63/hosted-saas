# closeout-core (customer-facing name: Handoff)

Data model and business rules for Handoff: the checklist staff finish before they clock out.
The folder keeps the internal id `closeout` that `extensions.json` and `guardrails.config.json`
already reserve; customers only ever see "Handoff".

Approved plan: `claude/handoff/handoff-plan-v1.md` in the project files (Shannon, 2026-12-17).

Rules this package follows (docs/ARCHITECTURE.md):
- No vendor names. People and clock-ins come in through generic ids (`workerRef`), never a
  specific point-of-sale's types.
- No imports from other extensions or the hub.
- Tables live in `db/migrations` (`handoff_*`), never created at runtime.

- Step 1: the model, shift setup checks, picking a shift from a clock-in time, which items
  apply on a given day.
- Step 2: `setup-store.ts` (reading and changing a business's shifts, parts and items; every
  statement scoped by customer_id) and `example-checklist.ts` (coffee-shop starting example).
  Screens: `app/app/handoff/setup`, shown only outside production (`app/app/handoff/preview.ts`).
  Database test: `HANDOFF_TEST_DATABASE_URL=… npm run test:handoff-setup-db` (local throwaway database only).

- Step 3a: `run-store.ts` (one person's checklist for a shift: start it from the clock-in time,
  check items, "couldn't get to it" notes, notes for the next person). Screens:
  `app/app/handoff/checklist/[runId]` and the owner's `app/app/handoff/preview`.

- Step 3b: `staff-store.ts` (the manager's team list, 6-digit codes, signed-in phones) and
  `staff-messages.ts` (what staff receive), imported from `closeout-core/staff`, never from
  `index.ts`, because they can't run in the browser. Screens: `app/app/handoff/team` (manager) and
  `app/app/handoff/staff` (staff). Staff sign-in is separate from business accounts and only opens
  the person's own checklists (`app/app/handoff/checklist/access.ts`). Codes go by email. Texting
  is off until `SMS_CAMPAIGN=doxle` and `HANDOFF_STAFF_TEXTS_LIVE=true` are set and Twilio is configured.

Later steps: clock-ins from Square (3c), the object system and register count form, manager view, clock-out levels.
