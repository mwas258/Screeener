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
