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
