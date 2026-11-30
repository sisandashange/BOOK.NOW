-- Send separate Founder-only native/Web Push alerts for platform activity.
-- Existing shop-owner and customer notification events remain unchanged.

create or replace function public.notify_founder_platform_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_secret text;
  v_url text;
  v_store_id uuid;
  v_payload jsonb;
begin
  -- Only shop-owner messages should notify Founder; Founder replies must not loop.
  if tg_table_name = 'support_messages' then
    select c.store_id into v_store_id
    from public.support_conversations c
    where c.id = new.conversation_id;
    if v_store_id is null then return new; end if;

    if new.sender_role = 'owner' then
      v_payload := jsonb_build_object(
        'kind', 'founder_support_message',
        'store_id', v_store_id,
        'conversation_id', new.conversation_id,
        'message_type', new.message_type
      );
    elsif new.sender_role = 'founder' then
      v_payload := jsonb_build_object(
        'kind', 'partner_support_message',
        'store_id', v_store_id,
        'conversation_id', new.conversation_id,
        'message_type', new.message_type
      );
    else
      return new;
    end if;
  elsif tg_table_name = 'stores' then
    v_payload := jsonb_build_object(
      'kind', 'founder_shop_registered',
      'store_id', new.id
    );
  elsif tg_table_name = 'bookings' then
    v_payload := jsonb_build_object(
      'kind', 'founder_booking_new',
      'booking_id', new.id,
      'store_id', new.store_id,
      'customer_name', new.customer_name,
      'party_size', new.party_size,
      'booking_date', new.booking_date,
      'booking_time', new.booking_time,
      'appointment_at', new.appointment_at
    );
  else
    return new;
  end if;

  select value into v_secret from public.push_config where key = 'shared_secret';
  select value into v_url from public.push_config where key = 'function_url';
  if v_secret is null or v_url is null then return new; end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', v_secret
    ),
    body := v_payload,
    timeout_milliseconds := 2000
  );

  return new;
exception when others then
  -- Notifications must never block a booking, shop registration or support message.
  raise warning 'Founder push notification enqueue failed: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.notify_founder_platform_event() from public, anon, authenticated;

drop trigger if exists push_notify_founder_booking_insert on public.bookings;
create trigger push_notify_founder_booking_insert
after insert on public.bookings
for each row execute function public.notify_founder_platform_event();

drop trigger if exists push_notify_founder_store_insert on public.stores;
create trigger push_notify_founder_store_insert
after insert on public.stores
for each row execute function public.notify_founder_platform_event();

drop trigger if exists push_notify_founder_support_insert on public.support_messages;
create trigger push_notify_founder_support_insert
after insert on public.support_messages
for each row execute function public.notify_founder_platform_event();
