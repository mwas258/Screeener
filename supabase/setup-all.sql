-- Arbitrage Finder: ALL database setup in one file (migrations 001 to 009, in order).
-- Supabase Dashboard > SQL Editor > New query > paste this whole file > Run. Safe to run again.
-- Tested on PostgreSQL 16: runs cleanly twice in a row.

-- Arbitrage Finder Pro: accounts and payments (Supabase Postgres)
-- Run once in: Supabase Dashboard > SQL Editor > New query > paste > Run.
-- Safe to re-run (idempotent).

create table if not exists public.app_users (
  id                  text primary key,
  email               text not null,
  password_hash       text not null default '',
  password_salt       text not null default '',
  display_name        text not null,
  role                text not null default 'customer' check (role in ('customer', 'admin')),
  email_verified      boolean not null default false,
  auth_providers      jsonb not null default '[]'::jsonb,
  avatar_url          text,
  subscription        jsonb not null,
  preferences         jsonb not null,
  saved_opportunities jsonb not null default '[]'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- One account per email, case-insensitively (the app also stores emails lowercased).
create unique index if not exists app_users_email_unique on public.app_users (lower(email));

create table if not exists public.payment_attempts (
  id                       text primary key,
  user_id                  text not null references public.app_users (id) on delete cascade,
  merchant_transaction_id  text not null unique,
  provider_reference       text,
  provider_receipt_number  text,
  status                   text not null,
  payload                  jsonb not null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

create index if not exists payment_attempts_user_idx on public.payment_attempts (user_id, status);
create index if not exists payment_attempts_provider_ref_idx on public.payment_attempts (provider_reference);
-- A receipt can only ever activate one payment, even across several server instances.
create unique index if not exists payment_attempts_receipt_unique
  on public.payment_attempts (provider_receipt_number) where provider_receipt_number is not null;

-- Lock the tables down. The server uses the service_role key (bypasses RLS); with RLS enabled and
-- no policies, the public anon key and signed-in Supabase users can read or write nothing here.
alter table public.app_users enable row level security;
alter table public.payment_attempts enable row level security;
revoke all on public.app_users from anon, authenticated;
revoke all on public.payment_attempts from anon, authenticated;
-- Arbitrage Finder Pro: per-user app state (daily rewards, airdrop tracking, alert rules, notifications).
-- Run once in: Supabase Dashboard > SQL Editor > New query > paste > Run. Safe to re-run.
-- Requires 001_users_and_payments.sql to have been run first.

create table if not exists public.user_state (
  user_id    text not null references public.app_users (id) on delete cascade,
  kind       text not null check (kind in ('rewards', 'airdrops', 'alerts', 'notifications')),
  data       jsonb not null,
  version    integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

-- Same lock-down as the other tables: only the server (service_role key) can read or write.
alter table public.user_state enable row level security;
revoke all on public.user_state from anon, authenticated;
-- Arbitrage Finder Pro: account deletion.
-- Run once in the Supabase SQL editor. Safe to re-run.
-- A deleted account with payment history is anonymised (personal data removed, payment records kept for accounting)
-- and marked with deleted_at so it can no longer sign in. An account with no payments is removed completely.
alter table public.app_users add column if not exists deleted_at timestamptz;
-- Free-trial daily allowance: which opportunities a free user has already been shown today.
create table if not exists public.daily_seen (
  user_id text not null references public.app_users (id) on delete cascade,
  day     text not null,
  ids     jsonb not null default '[]'::jsonb,
  primary key (user_id)
);
alter table public.daily_seen enable row level security;
revoke all on public.daily_seen from anon, authenticated;
-- Chat room messages. Deleting an account deletes that person's messages.
create table if not exists public.chat_messages (
  id         text primary key,
  user_id    text not null references public.app_users (id) on delete cascade,
  sender     text not null,
  badge      text not null default 'MEMBER',
  category   text not null check (category in ('spreads', 'alpha')),
  text       text not null check (char_length(text) between 1 and 400),
  liked_by   jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_created_idx on public.chat_messages (created_at desc);
alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from anon, authenticated;
-- Customer support requests sent from the in-app / website contact form.
create table if not exists public.support_tickets (
  id          text primary key,
  user_id     text,                       -- set when the sender was signed in (kept even if the account is deleted)
  name        text not null,
  email       text not null,
  category    text not null,
  message     text not null check (char_length(message) between 10 and 4000),
  platform    text,
  app_info    text,
  status      text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  email_sent  boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists support_tickets_created_idx on public.support_tickets (created_at desc);
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from anon, authenticated;
notify pgrst, 'reload schema';
-- Screener Fast: owner-controlled execution console. All tables are server-only (RLS on, no anon/authenticated access).
create table if not exists public.sf_settings (
  user_id text primary key, payload jsonb not null, updated_at timestamptz not null default now()
);
create table if not exists public.sf_connections (
  id text primary key, user_id text not null, exchange text not null,
  payload jsonb not null,                   -- API key/secret are stored AES-256-GCM encrypted inside the payload
  created_at timestamptz not null default now(),
  unique (user_id, exchange)
);
create table if not exists public.sf_executions (
  id text primary key, user_id text not null,
  idempotency_key text not null,
  state text not null check (state in ('DRAFT','VALIDATING','REJECTED','READY','CONFIRMED','EXECUTING','PARTIALLY_FILLED','HEDGED','RECONCILING','COMPLETED','FAILED','CANCELLED','UNHEDGED','RECOVERY')),
  mode text not null check (mode in ('paper','live')),
  pair text not null, buy_exchange text not null, sell_exchange text not null,
  investment_quote numeric not null check (investment_quote > 0),
  payload jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)         -- the same request can never create two executions
);
create index if not exists sf_executions_user_idx on public.sf_executions (user_id, created_at desc);
create table if not exists public.sf_orders (
  id text primary key, execution_id text not null references public.sf_executions(id) on delete cascade, user_id text not null,
  exchange text not null, side text not null check (side in ('buy','sell')), status text not null,
  requested_qty numeric, filled_qty numeric, avg_price numeric, payload jsonb not null, updated_at timestamptz not null default now()
);
create table if not exists public.sf_fills (
  id text primary key, order_id text not null references public.sf_orders(id) on delete cascade,
  execution_id text not null, user_id text not null, qty numeric, price numeric, fee_quote numeric, fee_known boolean,
  created_at timestamptz not null default now()
);
create table if not exists public.sf_events (
  id text primary key, execution_id text not null references public.sf_executions(id) on delete cascade, user_id text not null,
  type text not null, message text not null, payload jsonb, created_at timestamptz not null default now()
);
create table if not exists public.sf_qualification_checks (
  id text primary key, execution_id text not null references public.sf_executions(id) on delete cascade, user_id text not null,
  check_id text not null, ok boolean not null, detail text, evaluated_at timestamptz
);
create table if not exists public.sf_daily_limits (
  id text primary key, user_id text not null, day text not null, capital_usd numeric not null default 0, executions integer not null default 0,
  unique (user_id, day)
);
create table if not exists public.sf_engine (
  user_id text primary key, stopped boolean not null default false, updated_at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['sf_settings','sf_connections','sf_executions','sf_orders','sf_fills','sf_events','sf_qualification_checks','sf_daily_limits','sf_engine'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
notify pgrst, 'reload schema';
-- Screener Fast: track realised profit/loss per day so the daily loss limit can be enforced.
alter table public.sf_daily_limits add column if not exists realised_usd numeric not null default 0;
notify pgrst, 'reload schema';
-- Arbitrage Finder: database functions (Postgres). Safe to re-run.
-- Run in: Supabase Dashboard > SQL Editor > paste > Run. Needs migrations 001-008 first.
-- Every function is locked to the server's service_role key: the public anon key and signed-in
-- Supabase users cannot call them. Nothing here changes existing data when it is created.

-- 1. Keep updated_at correct automatically -------------------------------------------------------
create or replace function public.af_touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['app_users', 'payment_attempts', 'sf_executions'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists af_touch_%1$s on public.%1$I', t);
      execute format('create trigger af_touch_%1$s before update on public.%1$I for each row execute function public.af_touch_updated_at()', t);
    end if;
  end loop;
end $$;

-- 2. Chat: toggle a like atomically (no lost likes when two people tap at once) ------------------
create or replace function public.af_toggle_chat_like(p_message_id text, p_user_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare liked jsonb; now_liked boolean;
begin
  select liked_by into liked from chat_messages where id = p_message_id for update;
  if not found then return jsonb_build_object('found', false); end if;
  now_liked := not (liked ? p_user_id);
  if now_liked then liked := liked || to_jsonb(p_user_id);
  else liked := coalesce((select jsonb_agg(v) from jsonb_array_elements_text(liked) v where v <> p_user_id), '[]'::jsonb);
  end if;
  update chat_messages set liked_by = liked where id = p_message_id;
  return jsonb_build_object('found', true, 'liked', now_liked, 'count', jsonb_array_length(liked));
end $$;

-- 3. Screener Fast: add to today's usage atomically ----------------------------------------------
create or replace function public.sf_add_daily_usage(p_user_id text, p_day text, p_capital_usd numeric, p_realised_usd numeric default 0, p_executions integer default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r sf_daily_limits;
begin
  insert into sf_daily_limits (id, user_id, day, capital_usd, executions, realised_usd)
  values (p_user_id || ':' || p_day, p_user_id, p_day, p_capital_usd, p_executions, p_realised_usd)
  on conflict (id) do update set capital_usd = sf_daily_limits.capital_usd + excluded.capital_usd,
    executions = sf_daily_limits.executions + excluded.executions,
    realised_usd = coalesce(sf_daily_limits.realised_usd, 0) + excluded.realised_usd
  returning * into r;
  return jsonb_build_object('capitalUsd', r.capital_usd, 'executions', r.executions, 'realisedUsd', r.realised_usd);
end $$;

-- 4. Admin overview in one call -------------------------------------------------------------------
create or replace function public.af_admin_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'users', (select count(*) from app_users),
    'admins', (select count(*) from app_users where role = 'admin'),
    'signupsLast7Days', (select count(*) from app_users where created_at > now() - interval '7 days'),
    'byPlan', coalesce((select jsonb_object_agg(plan, n) from (select coalesce(subscription ->> 'plan', 'unknown') plan, count(*) n from app_users group by 1) x), '{}'::jsonb),
    'payments', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from payment_attempts group by 1) x), '{}'::jsonb),
    'chatMessagesLast24h', (select count(*) from chat_messages where created_at > now() - interval '24 hours'),
    'openSupportTickets', (select count(*) from support_tickets where status = 'open'),
    'fastExecutionsByState', coalesce((select jsonb_object_agg(state, n) from (select state, count(*) n from sf_executions group by 1) x), '{}'::jsonb),
    'generatedAt', now()
  )
$$;

-- 5. Housekeeping: delete old, low-value rows (you choose when to run it) ------------------------
create or replace function public.af_purge_old_data(p_chat_days integer default 30, p_resolved_ticket_days integer default 180) returns jsonb
language plpgsql security definer set search_path = public as $$
declare chat_n integer; tickets_n integer;
begin
  delete from chat_messages where created_at < now() - make_interval(days => greatest(p_chat_days, 1));
  get diagnostics chat_n = row_count;
  delete from support_tickets where status = 'resolved' and created_at < now() - make_interval(days => greatest(p_resolved_ticket_days, 1));
  get diagnostics tickets_n = row_count;
  return jsonb_build_object('chatMessagesDeleted', chat_n, 'resolvedTicketsDeleted', tickets_n);
end $$;

-- 6. Lock everything to the server -----------------------------------------------------------------
do $$ declare f text; begin
  foreach f in array array[
    'af_touch_updated_at()', 'af_toggle_chat_like(text,text)', 'sf_add_daily_usage(text,text,numeric,numeric,integer)',
    'af_admin_stats()', 'af_purge_old_data(integer,integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
