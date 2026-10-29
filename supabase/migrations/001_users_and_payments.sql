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
