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
  uses. It must NOT be marked with `baseline` until a separate catch-up step (written and reviewed against
  a fresh production snapshot, run with the owner's approval) brings it to the same structure.
