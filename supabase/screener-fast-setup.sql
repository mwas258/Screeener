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
