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
$$;
revoke all on function public.get_bookable_staff(uuid,uuid) from public;
grant execute on function public.get_bookable_staff(uuid,uuid) to anon, authenticated;

-- Staff slot counts must use the same photo-ready roster as the picker and
-- booking assignment, otherwise the UI can offer a slot that cannot be booked.
create or replace function public.get_staff_slot_availability(
  p_store_id uuid,
  p_service_id uuid,
  p_date date,
  p_duration integer,
  p_staff_id uuid default null
)
returns table(slot_time text, available_count integer)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  with shop as (
    select
      extract(hour from coalesce(opening_time::text, '08:00')::time)::integer * 60
        + extract(minute from coalesce(opening_time::text, '08:00')::time)::integer as open_min,
      case
        when coalesce(closing_time::text, '17:00')::time
             <= coalesce(opening_time::text, '08:00')::time
          then extract(hour from coalesce(closing_time::text, '17:00')::time)::integer * 60
            + extract(minute from coalesce(closing_time::text, '17:00')::time)::integer + 1440
        else extract(hour from coalesce(closing_time::text, '17:00')::time)::integer * 60
          + extract(minute from coalesce(closing_time::text, '17:00')::time)::integer
      end as close_min
    from public.stores
    where id = p_store_id
      and lower(coalesce(status, '')) = 'active'
      and coalesce(is_hidden, false) = false
      and subscription_expires_at is not null
      and subscription_expires_at > now()
      and upper(coalesce(manual_status, 'OPEN')) <> 'CLOSED'
      and not (
        (holiday_start_date is not null and holiday_end_date is not null
          and p_date between holiday_start_date and holiday_end_date)
        or (holiday_start_date is not null and holiday_end_date is null
          and p_date >= holiday_start_date)
        or (holiday_start_date is null and holiday_end_date is not null
          and p_date = holiday_end_date)
      )
  ),
  slots as (
    select
      gs.minute_of_day,
      (gs.minute_of_day % 1440) as local_minute,
      to_char(
        make_time(
          ((gs.minute_of_day % 1440) / 60)::integer,
          ((gs.minute_of_day % 1440) % 60)::integer,
          0
        ),
        'HH24:MI'
      ) as slot_label,
      public.compute_appointment_at(
        p_store_id,
        p_date,
        make_time(
          ((gs.minute_of_day % 1440) / 60)::integer,
          ((gs.minute_of_day % 1440) % 60)::integer,
          0
        )
      ) as starts_at
    from shop
    cross join lateral generate_series(
      shop.open_min,
      shop.close_min - greatest(coalesce(p_duration, 30), 30),
      30
    ) as gs(minute_of_day)
    where p_date is not null
      and p_duration between 30 and 480
      and p_date >= (now() at time zone 'Africa/Johannesburg')::date
      and p_date <= (now() at time zone 'Africa/Johannesburg')::date + 60
  )
  select
    slots.slot_label,
    count(sm.id)::integer as available_count
  from slots
  join public.staff_members sm
    on sm.store_id = p_store_id
   and sm.is_active = true
   and nullif(btrim(sm.photo_url), '') is not null
   and (p_staff_id is null or sm.id = p_staff_id)
  join public.staff_services ss
    on ss.staff_id = sm.id
   and ss.service_id = p_service_id
  join public.service_items si
    on si.id = ss.service_id
   and si.store_id = p_store_id
  join public.staff_working_hours wh
    on wh.staff_id = sm.id
   and wh.day_of_week = extract(
     dow from (slots.starts_at at time zone 'Africa/Johannesburg')
   )::smallint
   and wh.is_working = true
   and slots.local_minute >= extract(hour from wh.start_time)::integer * 60
       + extract(minute from wh.start_time)::integer
   and slots.local_minute + greatest(coalesce(p_duration, 30), 30)
       <= extract(hour from wh.end_time)::integer * 60
       + extract(minute from wh.end_time)::integer
  where not exists (
    select 1
    from public.bookings b
    where b.staff_id = sm.id
      and coalesce(b.status, '') <> 'cancelled'
      and coalesce(
        b.appointment_at,
        public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time)
      ) < slots.starts_at + make_interval(mins => greatest(coalesce(p_duration, 30), 30))
      and slots.starts_at < coalesce(
        b.appointment_at,
        public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time)
      ) + make_interval(mins => greatest(coalesce(b.duration_minutes, 30), 30))
  )
  group by slots.minute_of_day, slots.slot_label
  order by slots.minute_of_day;
$function$;

-- Apply the same photo requirement inside the server-side assignment routine.
-- This protects both SPECIFIC and ANY assignment and allows NONE only when
-- there are no active, photo-ready workers for the requested service.
create or replace function public.assign_and_validate_booking_staff()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  candidate record;
  chosen_id uuid := null;
  local_start timestamp;
  local_end timestamp;
  weekday smallint;
  work record;
begin
  if tg_op = 'UPDATE'
     and old.staff_id is not null
     and new.staff_id is null
     and not exists (select 1 from public.staff_members sm where sm.id = old.staff_id) then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.service_id is not null
     and new.service_id is null
     and not exists (select 1 from public.service_items si where si.id = old.service_id) then
    return new;
  end if;

  if lower(coalesce(new.status, '')) = 'cancelled' then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and lower(coalesce(old.status, '')) <> 'cancelled'
     and lower(coalesce(new.status, '')) <> 'cancelled'
     and new.store_id is not distinct from old.store_id
     and new.service_id is not distinct from old.service_id
     and new.booking_date is not distinct from old.booking_date
     and new.booking_time is not distinct from old.booking_time
     and new.appointment_at is not distinct from old.appointment_at
     and new.duration_minutes is not distinct from old.duration_minutes
     and new.staff_id is not distinct from old.staff_id
     and new.staff_assignment_mode is not distinct from old.staff_assignment_mode
     and new.is_takeaway is not distinct from old.is_takeaway then
    return new;
  end if;

  if coalesce(new.staff_assignment_mode, 'NONE') = 'NONE' then
    if tg_op = 'UPDATE'
       and coalesce(old.staff_assignment_mode, 'NONE') = 'NONE'
       and old.staff_id is null
       and new.store_id is not distinct from old.store_id
       and new.service_id is not distinct from old.service_id
       and new.is_takeaway is not distinct from old.is_takeaway then
      new.staff_id := null;
      return new;
    end if;

    if new.is_takeaway is not true
       and exists (
         select 1
         from public.staff_members sm
         join public.staff_services ss on ss.staff_id = sm.id
         join public.service_items si on si.id = ss.service_id
         where sm.store_id = new.store_id
           and ss.service_id = new.service_id
           and si.store_id = new.store_id
           and sm.is_active = true
           and nullif(btrim(sm.photo_url), '') is not null
       ) then
      raise exception 'Choose a staff member for this service.';
    end if;

    new.staff_id := null;
    return new;
  end if;

  if new.is_takeaway is true then
    raise exception 'Staff selection is not available for takeaway orders.';
  end if;

  new.appointment_at := coalesce(
    new.appointment_at,
    public.compute_appointment_at(new.store_id, new.booking_date, new.booking_time::time)
  );
  local_start := new.appointment_at at time zone 'Africa/Johannesburg';
  local_end := local_start + make_interval(mins => greatest(coalesce(new.duration_minutes, 30), 1));
  weekday := extract(dow from local_start)::smallint;

  if local_end::date <> local_start::date then
    raise exception 'Staff appointments cannot cross midnight.';
  end if;

  perform pg_advisory_xact_lock(hashtext(new.store_id::text || new.booking_date::text));

  if new.staff_assignment_mode = 'SPECIFIC' then
    if new.staff_id is null then
      raise exception 'Choose a staff member.';
    end if;

    select sm.id, sm.store_id, sm.is_active
      into candidate
    from public.staff_members sm
    join public.staff_services ss on ss.staff_id = sm.id
    where sm.id = new.staff_id
      and ss.service_id = new.service_id
      and sm.store_id = new.store_id
      and sm.is_active = true
      and nullif(btrim(sm.photo_url), '') is not null;

    if not found or candidate.is_active is not true then
      raise exception 'That staff member cannot provide this service or has no photo.';
    end if;

    chosen_id := candidate.id;
    perform pg_advisory_xact_lock(hashtext(chosen_id::text || local_start::date::text));

    select wh.* into work
    from public.staff_working_hours wh
    where wh.staff_id = chosen_id
      and wh.day_of_week = weekday
      and wh.is_working = true;

    if not found
       or local_start::time < work.start_time
       or local_end::time > work.end_time then
      raise exception 'That appointment is outside the selected staff member''s working hours.';
    end if;

    if exists (
      select 1
      from public.bookings b
      where b.staff_id = chosen_id
        and coalesce(b.status, '') <> 'cancelled'
        and b.id <> new.id
        and coalesce(
          b.appointment_at,
          public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time)
        ) < new.appointment_at + make_interval(mins => greatest(coalesce(new.duration_minutes, 30), 1))
        and new.appointment_at < coalesce(
          b.appointment_at,
          public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time)
        ) + make_interval(mins => greatest(coalesce(b.duration_minutes, 30), 1))
    ) then
      raise exception 'That staff member is already booked at this time. Choose another time or staff member.';
    end if;

  elsif new.staff_assignment_mode = 'ANY' then
    chosen_id := null;

    for candidate in
      select sm.id
      from public.staff_members sm
      join public.staff_services ss on ss.staff_id = sm.id
      where sm.store_id = new.store_id
        and ss.service_id = new.service_id
        and sm.is_active = true
        and nullif(btrim(sm.photo_url), '') is not null
      order by sm.full_name
    loop
      perform pg_advisory_xact_lock(hashtext(candidate.id::text || local_start::date::text));

      select wh.* into work
      from public.staff_working_hours wh
      where wh.staff_id = candidate.id
        and wh.day_of_week = weekday
        and wh.is_working = true;

      if not found
         or local_start::time < work.start_time
         or local_end::time > work.end_time then
        continue;
      end if;

      if not exists (
        select 1
        from public.bookings b
        where b.staff_id = candidate.id
          and coalesce(b.status, '') <> 'cancelled'
          and b.id <> new.id
          and coalesce(
            b.appointment_at,
            public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time)
          ) < new.appointment_at + make_interval(mins => greatest(coalesce(new.duration_minutes, 30), 1))
          and new.appointment_at < coalesce(
            b.appointment_at,
            public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time)
          ) + make_interval(mins => greatest(coalesce(b.duration_minutes, 30), 1))
      ) then
        chosen_id := candidate.id;
        exit;
      end if;
    end loop;

    if chosen_id is null then
      raise exception 'No staff member with a photo is available at that time. Choose another time.';
    end if;
  else
    raise exception 'Invalid staff selection.';
  end if;

  new.staff_id := chosen_id;
  return new;
end;
$function$;

create or replace function public.enforce_staff_photo_for_booking()
returns trigger
as $function$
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
$function$
language plpgsql
security definer
set search_path to 'public', 'pg_temp';

revoke all on function public.enforce_staff_photo_for_booking() from public, anon, authenticated;

drop trigger if exists bookings_require_staff_photo on public.bookings;
drop trigger if exists zzzz_enforce_staff_photo_for_booking on public.bookings;
create trigger zzzz_enforce_staff_photo_for_booking before insert or update of staff_id,store_id on public.bookings
for each row execute function public.enforce_staff_photo_for_booking();
