-- Add private support-chat replies and emoji reactions without changing message delivery.
alter table public.support_messages
  add column reply_to_message_id uuid references public.support_messages(id) on delete set null;

create index support_messages_reply_to_idx
  on public.support_messages (reply_to_message_id)
  where reply_to_message_id is not null;

create or replace function public.validate_support_message_reply()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.reply_to_message_id is not null and not exists (
    select 1
    from public.support_messages parent
    where parent.id = new.reply_to_message_id
      and parent.conversation_id = new.conversation_id
  ) then
    raise exception 'Reply target must belong to the same support conversation';
  end if;
  return new;
end;
$$;

create trigger support_messages_validate_reply
before insert or update of reply_to_message_id, conversation_id
on public.support_messages
for each row execute function public.validate_support_message_reply();

create table public.support_message_reactions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  message_id uuid not null references public.support_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','😂','😮','😢','🙏')),
  created_at timestamptz not null default now(),
  constraint support_message_reactions_unique unique (message_id, user_id, emoji)
);

create index support_message_reactions_conversation_idx
  on public.support_message_reactions (conversation_id, message_id);

alter table public.support_message_reactions enable row level security;
revoke all on public.support_message_reactions from anon, authenticated;
grant select, insert, delete on public.support_message_reactions to authenticated;

create policy "Support participants read message reactions"
on public.support_message_reactions for select to authenticated
using (
  exists (
    select 1
    from public.support_messages m
    join public.support_conversations c on c.id = m.conversation_id
    join public.stores s on s.id = c.store_id
    where m.id = support_message_reactions.message_id
      and m.conversation_id = support_message_reactions.conversation_id
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
);

create policy "Support participants add their own message reactions"
on public.support_message_reactions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.support_messages m
    join public.support_conversations c on c.id = m.conversation_id
    join public.stores s on s.id = c.store_id
    where m.id = support_message_reactions.message_id
      and m.conversation_id = support_message_reactions.conversation_id
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
);

create policy "Users remove only their own support message reactions"
on public.support_message_reactions for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.support_messages m
    join public.support_conversations c on c.id = m.conversation_id
    join public.stores s on s.id = c.store_id
    where m.id = support_message_reactions.message_id
      and m.conversation_id = support_message_reactions.conversation_id
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
);

alter table public.support_message_reactions replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'support_message_reactions'
     ) then
    execute 'alter publication supabase_realtime add table public.support_message_reactions';
  end if;
end;
$$;
