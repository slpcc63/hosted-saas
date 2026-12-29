# Database migrations

Plain SQL files, applied in order by `scripts/migrate.mjs` and recorded in `public.schema_migrations`.

- Name: `NNNN_short_description.sql` (next free number). Never edit a file after it has run anywhere:
  write a new one.
- Don't write `BEGIN`/`COMMIT`: each file already runs in a transaction. For `CREATE INDEX CONCURRENTLY`
  put `-- migrate:no-transaction` in the first lines and keep the file to that one statement.
- `-- migrate:baseline` marks a file that describes tables older databases already have; on those
  databases it is recorded without running (`baseline` mode).
- Run them with the **Run database migrations** workflow in GitHub Actions (QA first; production needs
  the owner's approval), or locally: `MIGRATION_DATABASE_URL=… node scripts/migrate.mjs plan`.

`supabase/migrations/` is historical: nothing ever applied it automatically, and parts of it (RLS with
`auth.uid()`) assume Supabase Auth, which this app does not use. Keep it for reference only.

## 0001_baseline.sql (starting point)

Generated on Dec 3, 2026 from a read-only structure snapshot of the pre-production database
(`slpcc63-controlled-preview` / `neondb`, taken Nov 30 with the workflow's snapshot mode): 29 tables,
including the Better Auth tables, every primary key, unique, check and foreign key rule, and every index.

Proof: applied with the runner to an empty PostgreSQL 16 database, then snapshotted with the same query.
Columns, rules and indexes matched pre-production exactly (`schema_migrations` aside).

What each database needs:
- **New/empty databases** (local, future test copies): `apply` runs it.
- **Pre-production**: already matches, so `baseline` records it without running. Take a fresh snapshot
  first and compare, in case code ran in between.
- **Production: not at this baseline yet.** It runs older code (Sept release), and its snapshot differs:
  two Sentinel tables are missing, `square_connections` has no `plugin_id`, connections and installations are
  keyed by the old `workspace_id`, and three check rules are missing. It also has three old tables no code
  uses. `0002_production_catchup.sql` brings it to the same structure (see below).

## 0002_production_catchup.sql

Upgrades production's older structure to match 0001. Every statement is guarded, so on QA and new databases it
changes nothing. It stops, changing nothing, if a Square row is linked only to the old workspace and not to a
customer, or if existing data breaks one of the new check rules. The three old tables are left alone
(owner decision, Dec 3, 2026).

Tested locally (Dec 3) on a copy of production's structure with sample rows:
- After `baseline` (0001) and `apply` (0002), the structure matched 0001 exactly, apart from column order and the
  three old tables. All rows were kept, and the existing Square connection stays as the legacy (Calendar)
  connection, as the code expects.
- On a database already at 0001, it changed nothing.
- With a Square row that had no customer, it stopped, rolled back, and changed nothing.

Production procedure (each run approved by the owner), at the moment the new code goes live:
fresh `snapshot` and compare → `baseline` (records 0001 only) → `apply` (runs 0002).

## 0004_handoff_foundation.sql

Handoff (internal id `closeout`), build step 1: six new, empty `handoff_*` tables (settings, up to three
shifts per business, sections, items, runs, run items). Nothing in the app reads or writes them yet, and no
existing table is touched. Tested locally (Dec 17) on an empty PostgreSQL 16 database: 0001–0004 applied
in order, and the table rules refused a fourth shift, a repeated shift slot, a weekday outside 0–6, an
object on a guidance item, "couldn't get to it" without a note, an unknown clock-out level, and deleting
a checklist item that a past run still uses.

## 0005_subscription_access_dates.sql

Adds two empty dates to `subscriptions`: `access_ends_at` (cancelled plans and time-limited free levels) and
`past_due_since` (start of the payment grace period). Anyone already past due starts their grace period when
it runs. The access check still works before it has run, but Stripe updates can't be saved until it has.

## 0006_handoff_staff_sign_in.sql

Handoff build step 3b: four new, empty tables (`handoff_staff`, `handoff_staff_codes`,
`handoff_staff_code_limits`, `handoff_staff_sessions`). No existing table is touched. Codes and sign-in
cookies are stored only as hashes. Until it is applied, the Handoff team and staff pages show an error;
nothing else depends on it. Tested locally (Dec 28) on an empty PostgreSQL 16 database: 0001–0006
applied in order.
## 0008_handoff_square_connection.sql

Handoff build step 3c: lets `square_connections` and `square_plugin_installations` store the product id
`square-handoff`, so Handoff has its own Square connection like Cadence and Sentinel. It only replaces the two
`plugin_id` check rules with the same rules plus one value; no rows change. (0005 is Stripe, 0006 is Handoff
staff sign-in, 0007 is Sentinel free levels.)
