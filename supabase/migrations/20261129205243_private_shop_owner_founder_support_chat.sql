-- Private one-to-one support chat between each shop owner and the BOOK.NOW founder.
create table public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null unique references public.stores(id) on delete cascade,
  last_message_at timestamptz,
  last_message_preview text not null default 'No messages yet',
  owner_unread_count integer not null default 0 check (owner_unread_count >= 0),
  founder_unread_count integer not null default 0 check (founder_unread_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete restrict,
  sender_role text not null check (sender_role in ('owner','founder')),
  message_type text not null default 'text' check (message_type in ('text','photo','document','voice')),
  body text,
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size bigint,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint support_messages_body_length check (body is null or char_length(body) <= 4000),
  constraint support_messages_content_required check (
    (nullif(btrim(coalesce(body,'')), '') is not null) or attachment_path is not null
  ),
  constraint support_messages_attachment_fields check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null and attachment_size > 0)
  ),
  constraint support_messages_type_attachment check (
    (message_type = 'text' and attachment_path is null)
    or (message_type in ('photo','document','voice') and attachment_path is not null)
  )
);

create index support_messages_conversation_created_idx on public.support_messages (conversation_id, created_at desc);
create index support_messages_unread_idx on public.support_messages (conversation_id, sender_role, read_at) where read_at is null;

alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_conversations from anon, authenticated;
revoke all on public.support_messages from anon, authenticated;
grant select, insert on public.support_conversations to authenticated;
grant select, insert on public.support_messages to authenticated;

create policy "Shop owners and MFA founder read support conversations"
on public.support_conversations for select to authenticated
using (
  exists (select 1 from public.stores s where s.id = support_conversations.store_id and s.profile_id = (select auth.uid()))
  or (select public.is_founder_mfa())
);
create policy "Shop owners create their support conversation"
on public.support_conversations for insert to authenticated
with check (exists (select 1 from public.stores s where s.id = support_conversations.store_id and s.profile_id = (select auth.uid())));

create policy "Shop owners and MFA founder read support messages"
on public.support_messages for select to authenticated
using (
  exists (
    select 1 from public.support_conversations c
    join public.stores s on s.id = c.store_id
    where c.id = support_messages.conversation_id
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
);
create policy "Conversation participants send correctly attributed messages"
on public.support_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and (
    (sender_role = 'owner' and exists (
      select 1 from public.support_conversations c
      join public.stores s on s.id = c.store_id
      where c.id = support_messages.conversation_id and s.profile_id = (select auth.uid())
    ))
    or (sender_role = 'founder' and (select public.is_founder_mfa()))
  )
);

create or replace function public.update_support_conversation_after_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update public.support_conversations
  set last_message_at = new.created_at,
      updated_at = now(),
      last_message_preview = case
        when nullif(btrim(coalesce(new.body,'')), '') is not null then left(btrim(new.body), 120)
        when new.message_type = 'photo' then 'Photo attachment'
        when new.message_type = 'document' then 'Document attachment'
        when new.message_type = 'voice' then 'Voice note'
        else 'Attachment'
      end,
      founder_unread_count = founder_unread_count + case when new.sender_role = 'owner' then 1 else 0 end,
      owner_unread_count = owner_unread_count + case when new.sender_role = 'founder' then 1 else 0 end
  where id = new.conversation_id;
  return new;
end;
$$;
create trigger support_messages_after_insert after insert on public.support_messages
for each row execute function public.update_support_conversation_after_message();

create or replace function public.mark_support_messages_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if (select public.is_founder_mfa()) then
    update public.support_conversations set founder_unread_count = 0 where id = p_conversation_id;
  elsif exists (
    select 1 from public.support_conversations c
    join public.stores s on s.id = c.store_id
    where c.id = p_conversation_id and s.profile_id = auth.uid()
  ) then
    update public.support_conversations set owner_unread_count = 0 where id = p_conversation_id;
  else
    raise exception 'Not authorised to access this conversation';
  end if;
  update public.support_messages
  set read_at = now()
  where conversation_id = p_conversation_id and sender_id <> auth.uid() and read_at is null;
end;
$$;
revoke all on function public.mark_support_messages_read(uuid) from public, anon;
grant execute on function public.mark_support_messages_read(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-chat','support-chat',false,10485760,array[
  'image/jpeg','image/png','image/webp','image/gif',
  'application/pdf','application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain','text/csv','audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav','audio/x-wav',
  'audio/aac','audio/3gpp','audio/3gpp2'
])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Support participants read private chat files" on storage.objects;
create policy "Support participants read private chat files" on storage.objects for select to authenticated
using (
  bucket_id='support-chat' and exists (
    select 1 from public.support_conversations c
    join public.stores s on s.id=c.store_id
    where c.id::text=split_part(objects.name,'/',1)
      and (s.profile_id=(select auth.uid()) or (select public.is_founder_mfa()))
  )
);
drop policy if exists "Support participants upload private chat files" on storage.objects;
create policy "Support participants upload private chat files" on storage.objects for insert to authenticated
with check (
  bucket_id='support-chat' and exists (
    select 1 from public.support_conversations c
    join public.stores s on s.id=c.store_id
    where c.id::text=split_part(objects.name,'/',1)
      and (s.profile_id=(select auth.uid()) or (select public.is_founder_mfa()))
  )
);

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='support_conversations') then
      execute 'alter publication supabase_realtime add table public.support_conversations';
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='support_messages') then
      execute 'alter publication supabase_realtime add table public.support_messages';
    end if;
  end if;
end;
$$;
