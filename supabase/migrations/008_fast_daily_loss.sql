-- Screener Fast: track realised profit/loss per day so the daily loss limit can be enforced.
alter table public.sf_daily_limits add column if not exists realised_usd numeric not null default 0;
notify pgrst, 'reload schema';
