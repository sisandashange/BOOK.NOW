-- Keep the conversation counter trigger internal and allow secure Storage upserts.
revoke all on function public.update_support_conversation_after_message() from public, anon, authenticated;

drop policy if exists "Support participants update private chat files" on storage.objects;
create policy "Support participants update private chat files"
on storage.objects for update to authenticated
using (
  bucket_id = 'support-chat' and exists (
    select 1
    from public.support_conversations c
    join public.stores s on s.id = c.store_id
    where c.id::text = split_part(objects.name, '/', 1)
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
)
with check (
  bucket_id = 'support-chat' and exists (
    select 1
    from public.support_conversations c
    join public.stores s on s.id = c.store_id
    where c.id::text = split_part(objects.name, '/', 1)
      and (s.profile_id = (select auth.uid()) or (select public.is_founder_mfa()))
  )
);