alter table public.support_messages
  add column if not exists deleted_for_everyone_at timestamptz,
  add column if not exists deleted_for_everyone_by uuid references auth.users(id) on delete set null;

create index if not exists support_messages_deleted_idx
  on public.support_messages (conversation_id, deleted_for_everyone_at)
  where deleted_for_everyone_at is not null;

create table if not exists public.support_message_user_deletions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  message_id uuid not null references public.support_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint support_message_user_deletions_unique unique (message_id, user_id)
);

create index if not exists support_message_user_deletions_user_conversation_idx
  on public.support_message_user_deletions (user_id, conversation_id);

alter table public.support_message_user_deletions enable row level security;
revoke all on public.support_message_user_deletions from anon, authenticated;
grant select, insert on public.support_message_user_deletions to authenticated;

create policy "Users read their own hidden support messages"
on public.support_message_user_deletions for select to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.support_conversations c
    join public.stores s on s.id = c.store_id
    where c.id = support_message_user_deletions.conversation_id
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
);

create policy "Participants hide support messages for themselves"
on public.support_message_user_deletions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.support_messages m
    join public.support_conversations c on c.id = m.conversation_id
    join public.stores s on s.id = c.store_id
    where m.id = support_message_user_deletions.message_id
      and m.conversation_id = support_message_user_deletions.conversation_id
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
);

revoke update on public.support_messages from authenticated;
grant update (deleted_for_everyone_at, deleted_for_everyone_by) on public.support_messages to authenticated;

create policy "Message authors may delete their own messages for everyone"
on public.support_messages for update to authenticated
using (
  sender_id = (select auth.uid())
  and deleted_for_everyone_at is null
  and deleted_for_everyone_by is null
)
with check (
  sender_id = (select auth.uid())
  and deleted_for_everyone_at is not null
  and deleted_for_everyone_by = (select auth.uid())
);

create or replace function public.guard_support_message_global_delete()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.deleted_for_everyone_at is not null
     or old.deleted_for_everyone_by is not null
     or new.deleted_for_everyone_at is null
     or new.deleted_for_everyone_by is distinct from auth.uid()
     or old.sender_id is distinct from auth.uid() then
    raise exception 'Only the message sender can delete this message for everyone, and only once';
  end if;
  return new;
end;
$$;

drop trigger if exists support_messages_guard_global_delete on public.support_messages;
create trigger support_messages_guard_global_delete
before update of deleted_for_everyone_at, deleted_for_everyone_by
on public.support_messages
for each row execute function public.guard_support_message_global_delete();

create or replace function public.update_support_preview_after_global_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.support_conversations
  set last_message_preview = 'Message deleted',
      updated_at = now()
  where id = new.conversation_id
    and last_message_at = new.created_at;
  return new;
end;
$$;

drop trigger if exists support_messages_after_global_delete on public.support_messages;
create trigger support_messages_after_global_delete
after update of deleted_for_everyone_at
on public.support_messages
for each row
when (old.deleted_for_everyone_at is null and new.deleted_for_everyone_at is not null)
execute function public.update_support_preview_after_global_delete();

drop policy if exists "Message authors remove deleted private chat attachments" on storage.objects;
create policy "Message authors remove deleted private chat attachments"
on storage.objects for delete to authenticated
using (
  bucket_id = 'support-chat'
  and exists (
    select 1 from public.support_messages m
    where m.attachment_path = objects.name
      and m.deleted_for_everyone_by = (select auth.uid())
      and m.deleted_for_everyone_at is not null
  )
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'support_message_user_deletions'
    ) then
      alter publication supabase_realtime add table public.support_message_user_deletions;
    end if;
  end if;
end;
$$;
