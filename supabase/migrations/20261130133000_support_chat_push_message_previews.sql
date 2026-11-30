-- Include the support message text/type in push payloads so alerts can preview it.
-- Only the two support-message notification kinds consume these fields.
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
        'message_type', new.message_type,
        'message_body', new.body
      );
    elsif new.sender_role = 'founder' then
      v_payload := jsonb_build_object(
        'kind', 'partner_support_message',
        'store_id', v_store_id,
        'conversation_id', new.conversation_id,
        'message_type', new.message_type,
        'message_body', new.body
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
  raise warning 'Founder/partner support push notification enqueue failed: %', sqlerrm;
  return new;
end;
$$;
