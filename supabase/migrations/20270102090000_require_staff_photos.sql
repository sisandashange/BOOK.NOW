alter table public.staff_members add column if not exists photo_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-photos','staff-photos',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true, file_size_limit=5242880, allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Staff photos are publicly readable" on storage.objects;
create policy "Staff photos are publicly readable" on storage.objects for select using (bucket_id='staff-photos');

drop policy if exists "Store owners upload staff photos" on storage.objects;
create policy "Store owners upload staff photos" on storage.objects for insert to authenticated
with check (bucket_id='staff-photos' and exists (
  select 1 from public.stores s
  where s.id::text = (storage.foldername(name))[1] and s.profile_id = auth.uid()
));

drop policy if exists "Store owners update staff photos" on storage.objects;
create policy "Store owners update staff photos" on storage.objects for update to authenticated
using (bucket_id='staff-photos' and exists (
  select 1 from public.stores s
  where s.id::text = (storage.foldername(name))[1] and s.profile_id = auth.uid()
))
with check (bucket_id='staff-photos' and exists (
  select 1 from public.stores s
  where s.id::text = (storage.foldername(name))[1] and s.profile_id = auth.uid()
));

drop policy if exists "Store owners delete staff photos" on storage.objects;
create policy "Store owners delete staff photos" on storage.objects for delete to authenticated
using (bucket_id='staff-photos' and exists (
  select 1 from public.stores s
  where s.id::text = (storage.foldername(name))[1] and s.profile_id = auth.uid()
));

drop function if exists public.get_bookable_staff(uuid,uuid);
create function public.get_bookable_staff(p_store_id uuid, p_service_id uuid)
returns table(staff_id uuid, staff_name text, job_title text, photo_url text)
language sql stable security definer
set search_path to 'public','pg_temp'
as $$
  select sm.id, sm.full_name, sm.job_title, sm.photo_url
  from public.staff_members sm
  join public.staff_services ss on ss.staff_id=sm.id
  join public.service_items si on si.id=ss.service_id
  join public.stores s on s.id=sm.store_id
  where sm.store_id=p_store_id
    and ss.service_id=p_service_id
    and si.store_id=p_store_id
    and sm.is_active=true
    and nullif(btrim(sm.photo_url),'') is not null
    and lower(coalesce(s.status,''))='active'
    and coalesce(s.is_hidden,false)=false
    and s.subscription_expires_at is not null
    and s.subscription_expires_at>now()
    and upper(coalesce(s.manual_status,'OPEN')) <> 'CLOSED'
  order by sm.full_name;
$;
revoke all on function public.get_bookable_staff(uuid,uuid) from public;
grant execute on function public.get_bookable_staff(uuid,uuid) to anon, authenticated;

create or replace function public.enforce_staff_photo_for_booking()
returns trigger language plpgsql security definer
set search_path to 'public','pg_temp'
as $$
begin
  if new.staff_id is not null and not exists (
    select 1 from public.staff_members sm
    where sm.id=new.staff_id and sm.store_id=new.store_id
      and sm.is_active=true and nullif(btrim(sm.photo_url),'') is not null
  ) then
    raise exception 'Selected staff member must be active and have a photo before a booking can be assigned.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_staff_photo_for_booking() from public, anon, authenticated;

drop trigger if exists bookings_require_staff_photo on public.bookings;
create trigger bookings_require_staff_photo before insert or update of staff_id,store_id on public.bookings
for each row execute function public.enforce_staff_photo_for_booking();
