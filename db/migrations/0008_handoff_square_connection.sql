-- Handoff build step 3c: Handoff gets its own Square connection (owner decision, Dec 28, 2026).
-- Only widens two existing check rules so 'square-handoff' may be stored as a product id. No rows are
-- changed, nothing is dropped, and Cadence's and Sentinel's connections are untouched.

alter table public.square_connections drop constraint if exists square_connections_plugin_id_check;
alter table public.square_connections
  add constraint square_connections_plugin_id_check
  check (((plugin_id IS NULL) OR (plugin_id = ANY (ARRAY['square-calendar-sink'::text, 'square-time-card-manager'::text, 'square-handoff'::text]))));

alter table public.square_plugin_installations drop constraint if exists square_plugin_installations_plugin_id_check;
alter table public.square_plugin_installations
  add constraint square_plugin_installations_plugin_id_check
  check ((plugin_id = ANY (ARRAY['square-calendar-sink'::text, 'square-time-card-manager'::text, 'square-handoff'::text])));
