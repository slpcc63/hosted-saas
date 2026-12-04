-- Cadence: one-time copy of legacy per-customer calendar settings into per-employee feeds.
-- Until PLAN 2.5 part 2d this ran inside the app (ensureSquareCalendarSinkSettingsTable) every time
-- the app started. It is moved here unchanged so it keeps running exactly once per database.
-- Guarded by the marker row 'legacy_settings_to_employee_feeds_v1' in square_calendar_sink_migrations:
-- on any database where the app already did the copy (QA, and production if the September code ran it),
-- this file changes nothing.
do $$
begin
  if not exists (
    select 1
    from public.square_calendar_sink_migrations
    where migration_key = 'legacy_settings_to_employee_feeds_v1'
  ) then
    insert into public.square_calendar_sink_feeds
      (customer_id, team_member_id, calendar_name, feed_token, enabled, created_at, updated_at)
    select customer_id, team_member_id, calendar_name, feed_token, enabled, created_at, updated_at
    from public.square_calendar_sink_settings
    where team_member_id is not null
    on conflict (customer_id, team_member_id) do nothing;

    insert into public.square_calendar_sink_migrations (migration_key)
    values ('legacy_settings_to_employee_feeds_v1')
    on conflict (migration_key) do nothing;
  end if;
end
$$;
