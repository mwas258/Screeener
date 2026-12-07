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
