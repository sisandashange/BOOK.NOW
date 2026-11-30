\set ON_ERROR_STOP on
begin;

create role anon;
create role authenticated;

create schema if not exists net;
create table public.push_config (key text primary key, value text not null);
create table public.stores (id uuid primary key, store_name text, profile_id uuid);
create table public.bookings (
  id uuid primary key, store_id uuid not null, customer_name text,
  party_size integer, booking_date date, booking_time time, appointment_at timestamptz
);
create table public.support_conversations (id uuid primary key, store_id uuid not null);
create table public.support_messages (
  id uuid primary key, conversation_id uuid not null,
  sender_role text not null, message_type text not null, body text
);
create table public.push_test_requests (
  id bigint generated always as identity primary key,
  url text, headers jsonb, body jsonb, timeout_milliseconds integer
);

create or replace function net.http_post(
  url text,
  headers jsonb,
  body jsonb,
  timeout_milliseconds integer
) returns bigint
language plpgsql
as $$
declare v_id bigint;
begin
  insert into public.push_test_requests(url, headers, body, timeout_milliseconds)
  values (url, headers, body, timeout_milliseconds)
  returning id into v_id;
  return v_id;
end;
$$;

\ir ../migrations/20261130110000_founder_platform_push_notifications.sql
\ir ../migrations/20261130120000_partner_support_message_push.sql

insert into public.push_config(key, value) values
  ('shared_secret', 'test-secret'),
  ('function_url', 'https://example.invalid/functions/v1/send-push');

insert into public.stores(id, store_name)
values ('10000000-0000-0000-0000-000000000001', 'Test Shop');

insert into public.bookings(id, store_id, customer_name, party_size, booking_date, booking_time)
values (
  '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001',
  'Test Customer', 2, date '2026-12-01', time '10:00'
);

insert into public.support_conversations(id, store_id)
values (
  '30000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001'
);

-- Owner message notifies Founder; Founder reply must not create a notification.
insert into public.support_messages(id, conversation_id, sender_role, message_type, body)
values
  ('40000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 'owner', 'text', 'private support content'),
  ('40000000-0000-0000-0000-000000000002',
   '30000000-0000-0000-0000-000000000001', 'founder', 'text', 'founder reply');

do $$
begin
  if (select count(*) from public.push_test_requests) <> 4 then
    raise exception 'Expected 4 notifications (shop, booking, owner support to Founder, Founder reply to shop owner)';
  end if;
  if not exists (select 1 from public.push_test_requests where body->>'kind' = 'founder_shop_registered') then
    raise exception 'Missing Founder shop registration notification';
  end if;
  if not exists (select 1 from public.push_test_requests where body->>'kind' = 'founder_booking_new') then
    raise exception 'Missing Founder new booking notification';
  end if;
  if not exists (
    select 1 from public.push_test_requests
    where body->>'kind' = 'founder_support_message'
      and body ? 'conversation_id'
      and not (body ? 'body')
  ) then
    raise exception 'Missing privacy-safe Founder support message notification';
  end if;
  if not exists (
    select 1 from public.push_test_requests
    where body->>'kind' = 'partner_support_message'
      and body ? 'conversation_id'
      and not (body ? 'body')
  ) then
    raise exception 'Missing privacy-safe partner support reply notification';
  end if;
  if has_function_privilege('anon', 'public.notify_founder_platform_event()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.notify_founder_platform_event()', 'EXECUTE') then
    raise exception 'Trigger function must not be directly executable by client roles';
  end if;
end;
$$;

rollback;
