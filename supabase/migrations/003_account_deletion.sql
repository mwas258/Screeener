-- Arbitrage Finder Pro: account deletion.
-- Run once in the Supabase SQL editor. Safe to re-run.
-- A deleted account with payment history is anonymised (personal data removed, payment records kept for accounting)
-- and marked with deleted_at so it can no longer sign in. An account with no payments is removed completely.
alter table public.app_users add column if not exists deleted_at timestamptz;
