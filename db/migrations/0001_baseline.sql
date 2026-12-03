-- migrate:baseline
-- Starting point: the schema the app code created at runtime as of Nov 30, 2026, generated from a
-- read-only structure snapshot of the pre-production database (slpcc63-controlled-preview / neondb).
-- Existing databases that already match are RECORDED with the runner's baseline mode, not run.
-- On an empty database it creates everything. On a non-empty one it fails at the first CREATE
-- TABLE and rolls back, so it can never half-apply. Production is NOT at this baseline yet (see PR).

create extension if not exists pgcrypto;

create table public."account" (
  "id" text not null,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamp with time zone,
  "refreshTokenExpiresAt" timestamp with time zone,
  "scope" text,
  "password" text,
  "createdAt" timestamp with time zone default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamp with time zone not null
);

create table public."app_admins" (
  "user_id" text not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."customer_profiles" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" text not null,
  "email" text not null,
  "company_name" text,
  "contact_name" text,
  "phone" text,
  "status" text default 'active'::text not null,
  "stripe_customer_id" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."plans" (
  "id" uuid default gen_random_uuid() not null,
  "product_id" uuid not null,
  "name" text not null,
  "description" text,
  "price" numeric(10,2) not null,
  "billing_interval" text not null,
  "stripe_price_lookup_key" text,
  "features_included" text[] default '{}'::text[] not null,
  "texting_enabled" boolean default false not null,
  "monthly_text_limit" integer default 0 not null,
  "is_active" boolean default true not null,
  "sort_order" integer default 0 not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."products" (
  "id" uuid default gen_random_uuid() not null,
  "title" text not null,
  "slug" text not null,
  "category" text not null,
  "platform" text,
  "short_description" text,
  "full_description" text,
  "use_cases" text[] default '{}'::text[] not null,
  "feature_list" text[] default '{}'::text[] not null,
  "pricing_model" text not null,
  "base_price" numeric(10,2),
  "cta_type" text,
  "status" text default 'draft'::text not null,
  "hero_media_url" text,
  "demo_available" boolean default false not null,
  "published" boolean default false not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."session" (
  "id" text not null,
  "expiresAt" timestamp with time zone not null,
  "token" text not null,
  "createdAt" timestamp with time zone default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamp with time zone not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null
);

create table public."square_calendar_sink_deliveries" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "feed_id" uuid not null,
  "channel" text not null,
  "recipient" text,
  "status" text not null,
  "provider_message_id" text,
  "error_message" text,
  "created_at" timestamp with time zone default now() not null
);

create table public."square_calendar_sink_feeds" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "team_member_id" text not null,
  "calendar_name" text default 'Work'::text not null,
  "feed_token" text not null,
  "enabled" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."square_calendar_sink_migrations" (
  "migration_key" text not null,
  "completed_at" timestamp with time zone default now() not null
);

create table public."square_calendar_sink_settings" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "team_member_id" text,
  "calendar_name" text default 'Work'::text not null,
  "feed_token" text not null,
  "enabled" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."square_connections" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "merchant_id" text not null,
  "access_token" text not null,
  "refresh_token" text not null,
  "expires_at" timestamp with time zone,
  "square_environment" text not null,
  "authorized_scopes" text[] default '{}'::text[] not null,
  "connected_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "plugin_id" text
);

create table public."square_plugin_installations" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "plugin_id" text not null,
  "config" jsonb default '{}'::jsonb not null,
  "installed_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."square_time_card_manager_alert_log" (
  "customer_id" uuid not null,
  "timecard_id" text not null,
  "first_alerted_at" timestamp with time zone default now() not null,
  "last_alerted_at" timestamp with time zone default now() not null,
  "alert_count" integer default 1 not null
);

create table public."square_time_card_manager_automation_runs" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "schedule_entry_id" uuid not null,
  "window_started_at" timestamp with time zone not null,
  "status" text default 'started'::text not null,
  "candidate_count" integer default 0 not null,
  "alerts_sent_count" integer default 0 not null,
  "error_message" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."square_time_card_manager_schedule_entries" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "day_of_week" integer not null,
  "run_time_local" text not null,
  "timezone" text default 'America/Los_Angeles'::text not null,
  "enabled" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."square_time_card_manager_settings" (
  "customer_id" uuid not null,
  "notification_mode" text default 'email_only'::text not null,
  "automation_enabled" boolean default false not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."square_time_card_manager_text_usage" (
  "customer_id" uuid not null,
  "billing_period_start" timestamp with time zone not null,
  "billing_period_end" timestamp with time zone not null,
  "texts_sent_count" integer default 0 not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."subscriptions" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "product_id" uuid not null,
  "plan_id" uuid,
  "stripe_subscription_id" text,
  "status" text default 'active'::text not null,
  "billing_status" text default 'current'::text not null,
  "start_date" timestamp with time zone default now() not null,
  "renewal_date" timestamp with time zone,
  "canceled_at" timestamp with time zone,
  "auto_renew" boolean default true not null,
  "custom_settings" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."time_card_confirmation_audit_events" (
  "id" uuid default gen_random_uuid() not null,
  "request_id" uuid not null,
  "customer_id" uuid not null,
  "event_type" text not null,
  "actor_type" text not null,
  "actor_identifier" text,
  "details" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."time_card_confirmation_requests" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "employee_id" uuid not null,
  "square_team_member_id" text not null,
  "employee_name" text not null,
  "employee_email" text not null,
  "period_start" date not null,
  "period_end" date not null,
  "timezone" text not null,
  "status" text default 'pending'::text not null,
  "response_token_hash" text not null,
  "token_expires_at" timestamp with time zone not null,
  "response_code" text,
  "reported_shift_date" date,
  "reported_time_in" text,
  "reported_time_out" text,
  "response_note" text,
  "manager_note" text,
  "reminder_count" integer default 0 not null,
  "last_reminder_at" timestamp with time zone,
  "sent_at" timestamp with time zone,
  "responded_at" timestamp with time zone,
  "reviewed_at" timestamp with time zone,
  "approved_at" timestamp with time zone,
  "reviewed_by_user_id" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "request_kind" text default 'legacy_period'::text not null,
  "missing_punch_id" uuid,
  "missing_punch_kind" text,
  "scheduled_shift_id" text,
  "scheduled_start_at" timestamp with time zone,
  "scheduled_end_at" timestamp with time zone
);

create table public."time_card_confirmation_runs" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "period_start" date not null,
  "period_end" date not null,
  "status" text default 'running'::text not null,
  "sent_count" integer default 0 not null,
  "skipped_count" integer default 0 not null,
  "failed_count" integer default 0 not null,
  "manager_reminder_sent_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null
);

create table public."time_card_confirmation_settings" (
  "customer_id" uuid not null,
  "automation_enabled" boolean default false not null,
  "send_day_of_week" integer default 1 not null,
  "send_time_local" text default '09:00'::text not null,
  "manager_reminder_enabled" boolean default true not null,
  "manager_reminder_time_local" text default '15:00'::text not null,
  "timezone" text default 'America/Los_Angeles'::text not null,
  "period_days" integer default 7 not null,
  "same_day_enabled" boolean default true not null,
  "grace_minutes" integer default 30 not null,
  "worked_response_handling" text default 'require_approval'::text not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."time_card_employee_contacts" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "square_team_member_id" text not null,
  "display_name" text not null,
  "email" text,
  "phone" text,
  "sms_consent_status" text default 'not_opted_in'::text not null,
  "sms_consent_at" timestamp with time zone,
  "sms_opted_out_at" timestamp with time zone,
  "sms_consent_source" text,
  "timezone" text default 'America/Los_Angeles'::text not null,
  "active" boolean default true not null,
  "last_synced_at" timestamp with time zone default now() not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."time_card_missing_punch_digest_items" (
  "digest_id" uuid not null,
  "missing_punch_id" uuid not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."time_card_missing_punch_digests" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "employee_id" uuid not null,
  "period_start" date not null,
  "period_end" date not null,
  "response_token_hash" text not null,
  "token_expires_at" timestamp with time zone not null,
  "sent_at" timestamp with time zone,
  "submitted_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."time_card_missing_punches" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid not null,
  "employee_id" uuid not null,
  "square_team_member_id" text not null,
  "scheduled_shift_id" text not null,
  "timecard_id" text,
  "kind" text not null,
  "location_id" text not null,
  "scheduled_start_at" timestamp with time zone not null,
  "scheduled_end_at" timestamp with time zone not null,
  "timezone" text not null,
  "status" text default 'open'::text not null,
  "notified_at" timestamp with time zone,
  "resolved_at" timestamp with time zone,
  "square_result_timecard_id" text,
  "square_error" text,
  "first_detected_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."time_card_sms_messages" (
  "id" uuid default gen_random_uuid() not null,
  "customer_id" uuid,
  "employee_id" uuid,
  "request_id" uuid,
  "twilio_message_sid" text not null,
  "direction" text not null,
  "from_phone" text,
  "to_phone" text,
  "body" text default ''::text not null,
  "status" text not null,
  "processing_result" text,
  "error_code" text,
  "error_message" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."user" (
  "id" text not null,
  "name" text not null,
  "email" text not null,
  "emailVerified" boolean not null,
  "image" text,
  "createdAt" timestamp with time zone default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamp with time zone default CURRENT_TIMESTAMP not null
);

create table public."verification" (
  "id" text not null,
  "identifier" text not null,
  "value" text not null,
  "expiresAt" timestamp with time zone not null,
  "createdAt" timestamp with time zone default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamp with time zone default CURRENT_TIMESTAMP not null
);

-- primary key constraints
alter table public."account" add constraint "account_pkey" PRIMARY KEY (id);
alter table public."app_admins" add constraint "app_admins_pkey" PRIMARY KEY (user_id);
alter table public."customer_profiles" add constraint "customer_profiles_pkey" PRIMARY KEY (id);
alter table public."plans" add constraint "plans_pkey" PRIMARY KEY (id);
alter table public."products" add constraint "products_pkey" PRIMARY KEY (id);
alter table public."session" add constraint "session_pkey" PRIMARY KEY (id);
alter table public."square_calendar_sink_deliveries" add constraint "square_calendar_sink_deliveries_pkey" PRIMARY KEY (id);
alter table public."square_calendar_sink_feeds" add constraint "square_calendar_sink_feeds_pkey" PRIMARY KEY (id);
alter table public."square_calendar_sink_migrations" add constraint "square_calendar_sink_migrations_pkey" PRIMARY KEY (migration_key);
alter table public."square_calendar_sink_settings" add constraint "square_calendar_sink_settings_pkey" PRIMARY KEY (id);
alter table public."square_connections" add constraint "square_connections_pkey" PRIMARY KEY (id);
alter table public."square_plugin_installations" add constraint "square_plugin_installations_pkey" PRIMARY KEY (id);
alter table public."square_time_card_manager_alert_log" add constraint "square_time_card_manager_alert_log_pkey" PRIMARY KEY (customer_id, timecard_id);
alter table public."square_time_card_manager_automation_runs" add constraint "square_time_card_manager_automation_runs_pkey" PRIMARY KEY (id);
alter table public."square_time_card_manager_schedule_entries" add constraint "square_time_card_manager_schedule_entries_pkey" PRIMARY KEY (id);
alter table public."square_time_card_manager_settings" add constraint "square_time_card_manager_settings_pkey" PRIMARY KEY (customer_id);
alter table public."square_time_card_manager_text_usage" add constraint "square_time_card_manager_text_usage_pkey" PRIMARY KEY (customer_id, billing_period_start);
alter table public."subscriptions" add constraint "subscriptions_pkey" PRIMARY KEY (id);
alter table public."time_card_confirmation_audit_events" add constraint "time_card_confirmation_audit_events_pkey" PRIMARY KEY (id);
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_pkey" PRIMARY KEY (id);
alter table public."time_card_confirmation_runs" add constraint "time_card_confirmation_runs_pkey" PRIMARY KEY (id);
alter table public."time_card_confirmation_settings" add constraint "time_card_confirmation_settings_pkey" PRIMARY KEY (customer_id);
alter table public."time_card_employee_contacts" add constraint "time_card_employee_contacts_pkey" PRIMARY KEY (id);
alter table public."time_card_missing_punch_digest_items" add constraint "time_card_missing_punch_digest_items_pkey" PRIMARY KEY (digest_id, missing_punch_id);
alter table public."time_card_missing_punch_digests" add constraint "time_card_missing_punch_digests_pkey" PRIMARY KEY (id);
alter table public."time_card_missing_punches" add constraint "time_card_missing_punches_pkey" PRIMARY KEY (id);
alter table public."time_card_sms_messages" add constraint "time_card_sms_messages_pkey" PRIMARY KEY (id);
alter table public."user" add constraint "user_pkey" PRIMARY KEY (id);
alter table public."verification" add constraint "verification_pkey" PRIMARY KEY (id);

-- unique constraints
alter table public."customer_profiles" add constraint "customer_profiles_email_key" UNIQUE (email);
alter table public."customer_profiles" add constraint "customer_profiles_stripe_customer_id_key" UNIQUE (stripe_customer_id);
alter table public."customer_profiles" add constraint "customer_profiles_user_id_key" UNIQUE (user_id);
alter table public."plans" add constraint "plans_stripe_price_lookup_key_key" UNIQUE (stripe_price_lookup_key);
alter table public."products" add constraint "products_slug_key" UNIQUE (slug);
alter table public."session" add constraint "session_token_key" UNIQUE (token);
alter table public."square_calendar_sink_feeds" add constraint "square_calendar_sink_feeds_customer_id_team_member_id_key" UNIQUE (customer_id, team_member_id);
alter table public."square_calendar_sink_feeds" add constraint "square_calendar_sink_feeds_feed_token_key" UNIQUE (feed_token);
alter table public."square_calendar_sink_settings" add constraint "square_calendar_sink_settings_customer_id_key" UNIQUE (customer_id);
alter table public."square_calendar_sink_settings" add constraint "square_calendar_sink_settings_feed_token_key" UNIQUE (feed_token);
alter table public."square_plugin_installations" add constraint "square_plugin_installations_customer_id_plugin_id_key" UNIQUE (customer_id, plugin_id);
alter table public."square_time_card_manager_automation_runs" add constraint "square_time_card_manager_auto_schedule_entry_id_window_star_key" UNIQUE (schedule_entry_id, window_started_at);
alter table public."square_time_card_manager_schedule_entries" add constraint "square_time_card_manager_sche_customer_id_day_of_week_run_t_key" UNIQUE (customer_id, day_of_week, run_time_local, timezone);
alter table public."subscriptions" add constraint "subscriptions_stripe_subscription_id_key" UNIQUE (stripe_subscription_id);
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_reques_employee_id_period_start_peri_key" UNIQUE (employee_id, period_start, period_end);
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_response_token_hash_key" UNIQUE (response_token_hash);
alter table public."time_card_confirmation_runs" add constraint "time_card_confirmation_runs_customer_id_period_start_period_key" UNIQUE (customer_id, period_start, period_end);
alter table public."time_card_employee_contacts" add constraint "time_card_employee_contacts_customer_id_square_team_member__key" UNIQUE (customer_id, square_team_member_id);
alter table public."time_card_missing_punch_digests" add constraint "time_card_missing_punch_diges_employee_id_period_start_peri_key" UNIQUE (employee_id, period_start, period_end);
alter table public."time_card_missing_punch_digests" add constraint "time_card_missing_punch_digests_response_token_hash_key" UNIQUE (response_token_hash);
alter table public."time_card_missing_punches" add constraint "time_card_missing_punches_customer_id_scheduled_shift_id_key" UNIQUE (customer_id, scheduled_shift_id);
alter table public."time_card_sms_messages" add constraint "time_card_sms_messages_twilio_message_sid_key" UNIQUE (twilio_message_sid);
alter table public."user" add constraint "user_email_key" UNIQUE (email);

-- check constraints
alter table public."square_calendar_sink_deliveries" add constraint "square_calendar_sink_deliveries_channel_check" CHECK ((channel = ANY (ARRAY['email'::text, 'manual'::text, 'text'::text])));
alter table public."square_calendar_sink_deliveries" add constraint "square_calendar_sink_deliveries_status_check" CHECK ((status = ANY (ARRAY['failed'::text, 'manual'::text, 'needs_contact'::text, 'sent'::text])));
alter table public."square_connections" add constraint "square_connections_plugin_id_check" CHECK (((plugin_id IS NULL) OR (plugin_id = ANY (ARRAY['square-calendar-sink'::text, 'square-time-card-manager'::text]))));
alter table public."square_plugin_installations" add constraint "square_plugin_installations_plugin_id_check" CHECK ((plugin_id = ANY (ARRAY['square-calendar-sink'::text, 'square-time-card-manager'::text])));
alter table public."square_time_card_manager_schedule_entries" add constraint "square_time_card_manager_schedule_entries_day_of_week_check" CHECK (((day_of_week >= 0) AND (day_of_week <= 6)));
alter table public."square_time_card_manager_settings" add constraint "square_time_card_manager_settings_notification_mode_check" CHECK ((notification_mode = ANY (ARRAY['email_only'::text, 'text_only'::text, 'email_and_text'::text])));
alter table public."time_card_confirmation_audit_events" add constraint "time_card_confirmation_audit_events_actor_type_check" CHECK ((actor_type = ANY (ARRAY['system'::text, 'employee'::text, 'manager'::text])));
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_check" CHECK ((period_end >= period_start));
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_response_code_check" CHECK ((response_code = ANY (ARRAY['a'::text, 'b'::text])));
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_status_check" CHECK ((status = ANY (ARRAY['delivery_failed'::text, 'pending'::text, 'responded'::text, 'approved'::text, 'rejected'::text])));
alter table public."time_card_confirmation_settings" add constraint "time_card_confirmation_settings_grace_minutes_check" CHECK (((grace_minutes >= 0) AND (grace_minutes <= 240)));
alter table public."time_card_confirmation_settings" add constraint "time_card_confirmation_settings_period_days_check" CHECK (((period_days >= 1) AND (period_days <= 31)));
alter table public."time_card_confirmation_settings" add constraint "time_card_confirmation_settings_send_day_of_week_check" CHECK (((send_day_of_week >= 0) AND (send_day_of_week <= 6)));
alter table public."time_card_confirmation_settings" add constraint "time_card_confirmation_settings_worked_response_handling_check" CHECK ((worked_response_handling = ANY (ARRAY['require_approval'::text, 'automatic'::text])));
alter table public."time_card_employee_contacts" add constraint "time_card_employee_contacts_sms_consent_status_check" CHECK ((sms_consent_status = ANY (ARRAY['not_opted_in'::text, 'opted_in'::text, 'opted_out'::text])));
alter table public."time_card_missing_punches" add constraint "time_card_missing_punches_kind_check" CHECK ((kind = ANY (ARRAY['missing_clock_in'::text, 'missing_clock_out'::text])));
alter table public."time_card_missing_punches" add constraint "time_card_missing_punches_status_check" CHECK ((status = ANY (ARRAY['open'::text, 'responded'::text, 'approved'::text, 'rejected'::text, 'applied'::text, 'apply_failed'::text, 'resolved_square'::text])));
alter table public."time_card_sms_messages" add constraint "time_card_sms_messages_direction_check" CHECK ((direction = ANY (ARRAY['inbound'::text, 'outbound'::text])));

-- foreign key constraints
alter table public."account" add constraint "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"(id) ON DELETE CASCADE;
alter table public."plans" add constraint "plans_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public."session" add constraint "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"(id) ON DELETE CASCADE;
alter table public."square_calendar_sink_deliveries" add constraint "square_calendar_sink_deliveries_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_calendar_sink_deliveries" add constraint "square_calendar_sink_deliveries_feed_id_fkey" FOREIGN KEY (feed_id) REFERENCES square_calendar_sink_feeds(id) ON DELETE CASCADE;
alter table public."square_calendar_sink_feeds" add constraint "square_calendar_sink_feeds_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_calendar_sink_settings" add constraint "square_calendar_sink_settings_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_connections" add constraint "square_connections_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_plugin_installations" add constraint "square_plugin_installations_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_time_card_manager_alert_log" add constraint "square_time_card_manager_alert_log_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_time_card_manager_automation_runs" add constraint "square_time_card_manager_automation_runs_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_time_card_manager_automation_runs" add constraint "square_time_card_manager_automation_runs_schedule_entry_id_fkey" FOREIGN KEY (schedule_entry_id) REFERENCES square_time_card_manager_schedule_entries(id) ON DELETE CASCADE;
alter table public."square_time_card_manager_schedule_entries" add constraint "square_time_card_manager_schedule_entries_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_time_card_manager_settings" add constraint "square_time_card_manager_settings_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."square_time_card_manager_text_usage" add constraint "square_time_card_manager_text_usage_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."subscriptions" add constraint "subscriptions_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."subscriptions" add constraint "subscriptions_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE SET NULL;
alter table public."subscriptions" add constraint "subscriptions_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
alter table public."time_card_confirmation_audit_events" add constraint "time_card_confirmation_audit_events_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_confirmation_audit_events" add constraint "time_card_confirmation_audit_events_request_id_fkey" FOREIGN KEY (request_id) REFERENCES time_card_confirmation_requests(id) ON DELETE CASCADE;
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES time_card_employee_contacts(id) ON DELETE RESTRICT;
alter table public."time_card_confirmation_requests" add constraint "time_card_confirmation_requests_missing_punch_id_fkey" FOREIGN KEY (missing_punch_id) REFERENCES time_card_missing_punches(id) ON DELETE SET NULL;
alter table public."time_card_confirmation_runs" add constraint "time_card_confirmation_runs_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_confirmation_settings" add constraint "time_card_confirmation_settings_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_employee_contacts" add constraint "time_card_employee_contacts_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_missing_punch_digest_items" add constraint "time_card_missing_punch_digest_items_digest_id_fkey" FOREIGN KEY (digest_id) REFERENCES time_card_missing_punch_digests(id) ON DELETE CASCADE;
alter table public."time_card_missing_punch_digest_items" add constraint "time_card_missing_punch_digest_items_missing_punch_id_fkey" FOREIGN KEY (missing_punch_id) REFERENCES time_card_missing_punches(id) ON DELETE CASCADE;
alter table public."time_card_missing_punch_digests" add constraint "time_card_missing_punch_digests_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_missing_punch_digests" add constraint "time_card_missing_punch_digests_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES time_card_employee_contacts(id) ON DELETE RESTRICT;
alter table public."time_card_missing_punches" add constraint "time_card_missing_punches_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_missing_punches" add constraint "time_card_missing_punches_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES time_card_employee_contacts(id) ON DELETE RESTRICT;
alter table public."time_card_sms_messages" add constraint "time_card_sms_messages_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customer_profiles(id) ON DELETE CASCADE;
alter table public."time_card_sms_messages" add constraint "time_card_sms_messages_employee_id_fkey" FOREIGN KEY (employee_id) REFERENCES time_card_employee_contacts(id) ON DELETE SET NULL;
alter table public."time_card_sms_messages" add constraint "time_card_sms_messages_request_id_fkey" FOREIGN KEY (request_id) REFERENCES time_card_confirmation_requests(id) ON DELETE SET NULL;

-- indexes (other than those created by primary key / unique constraints)
CREATE INDEX "account_userId_idx" ON public.account USING btree ("userId");
CREATE INDEX "session_userId_idx" ON public.session USING btree ("userId");
CREATE INDEX square_calendar_sink_deliveries_feed_idx ON public.square_calendar_sink_deliveries USING btree (feed_id, created_at DESC);
CREATE INDEX square_calendar_sink_feeds_customer_idx ON public.square_calendar_sink_feeds USING btree (customer_id);
CREATE UNIQUE INDEX square_connections_customer_plugin_idx ON public.square_connections USING btree (customer_id, plugin_id) WHERE ((customer_id IS NOT NULL) AND (plugin_id IS NOT NULL));
CREATE UNIQUE INDEX square_connections_legacy_customer_idx ON public.square_connections USING btree (customer_id) WHERE ((customer_id IS NOT NULL) AND (plugin_id IS NULL));
CREATE UNIQUE INDEX square_plugin_installations_customer_id_idx ON public.square_plugin_installations USING btree (customer_id, plugin_id) WHERE (customer_id IS NOT NULL);
CREATE INDEX time_card_audit_request_idx ON public.time_card_confirmation_audit_events USING btree (request_id, created_at);
CREATE INDEX time_card_requests_customer_status_idx ON public.time_card_confirmation_requests USING btree (customer_id, status, created_at DESC);
CREATE INDEX time_card_requests_employee_idx ON public.time_card_confirmation_requests USING btree (employee_id, created_at DESC);
CREATE UNIQUE INDEX time_card_requests_legacy_employee_period_idx ON public.time_card_confirmation_requests USING btree (employee_id, period_start, period_end) WHERE (request_kind = 'legacy_period'::text);
CREATE UNIQUE INDEX time_card_requests_missing_punch_idx ON public.time_card_confirmation_requests USING btree (missing_punch_id) WHERE (missing_punch_id IS NOT NULL);
CREATE INDEX time_card_confirmation_runs_customer_idx ON public.time_card_confirmation_runs USING btree (customer_id, created_at DESC);
CREATE INDEX time_card_contacts_customer_idx ON public.time_card_employee_contacts USING btree (customer_id, active, display_name);
CREATE INDEX time_card_missing_punch_digest_employee_idx ON public.time_card_missing_punch_digests USING btree (employee_id, created_at DESC);
CREATE INDEX time_card_missing_punch_customer_status_idx ON public.time_card_missing_punches USING btree (customer_id, status, scheduled_start_at DESC);
CREATE INDEX time_card_sms_employee_idx ON public.time_card_sms_messages USING btree (employee_id, created_at DESC);
CREATE INDEX time_card_sms_request_idx ON public.time_card_sms_messages USING btree (request_id, created_at DESC);
CREATE INDEX verification_identifier_idx ON public.verification USING btree (identifier);
