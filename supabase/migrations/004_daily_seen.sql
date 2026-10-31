-- Free-trial daily allowance: which opportunities a free user has already been shown today.
create table if not exists public.daily_seen (
  user_id text not null references public.app_users (id) on delete cascade,
  day     text not null,
  ids     jsonb not null default '[]'::jsonb,
  primary key (user_id)
);
alter table public.daily_seen enable row level security;
revoke all on public.daily_seen from anon, authenticated;
