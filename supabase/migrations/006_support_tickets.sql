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
