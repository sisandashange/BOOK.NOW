-- Isolated CI test for account-based customer reminders.
-- Never run this fixture against production.
CREATE SCHEMA net;
CREATE SCHEMA extensions;
CREATE SCHEMA private;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE TABLE net._http_response (
  id bigint PRIMARY KEY,
  status_code integer NOT NULL,
  content text NOT NULL
);
CREATE TABLE net.mock_calls (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_body jsonb NOT NULL
);
CREATE FUNCTION net.http_post(url text, headers jsonb, body jsonb)
RETURNS bigint
LANGUAGE plpgsql
AS $$
DECLARE v_id bigint;
BEGIN
  INSERT INTO net.mock_calls(request_body) VALUES (body) RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

CREATE TABLE public.push_config(key text PRIMARY KEY, value text NOT NULL);
CREATE TABLE public.bookings (
  id uuid PRIMARY KEY,
  customer_user_id uuid,
  store_id uuid,
  status text,
  booking_date date,
  booking_time text,
  appointment_at timestamptz,
  reminder_sent_at timestamptz,
  reminder_request_id bigint,
  reminder_last_attempt_at timestamptz,
  reminder_attempts integer DEFAULT 0
);
CREATE TABLE public.customer_push_subscriptions(booking_id uuid NOT NULL);

CREATE OR REPLACE FUNCTION public.compute_appointment_at(p_store_id uuid, p_business_date date, p_time time)
RETURNS timestamptz
LANGUAGE sql
STABLE
AS $$
  SELECT (p_business_date + p_time) AT TIME ZONE 'Africa/Johannesburg'
$$;

\ir ../migrations/20261119192301_customer_onesignal_notifications_reconcile.sql
\ir ../migrations/20261122212947_make_booking_reminder_response_parsing_safe.sql
\ir ../migrations/20261129110000_customer_account_notification_targets.sql

DO $$
DECLARE
  v_local_future timestamp;
  v_booking_date date;
  v_booking_time text;
  v_native_id uuid := '10000000-0000-0000-0000-000000000001';
  v_web_id uuid := '10000000-0000-0000-0000-000000000002';
  v_guest_id uuid := '10000000-0000-0000-0000-000000000003';
  v_user_one uuid := '20000000-0000-0000-0000-000000000001';
  v_user_two uuid := '20000000-0000-0000-0000-000000000002';
  v_queued integer;
  v_native_request bigint;
  v_web_request bigint;
  v_calls integer;
BEGIN
  INSERT INTO public.push_config(key,value)
  VALUES ('shared_secret','ci-secret'),('function_url','https://example.invalid/send-push');

  v_local_future := (now() AT TIME ZONE 'Africa/Johannesburg') + interval '100 minutes';
  v_booking_date := v_local_future::date;
  v_booking_time := to_char(v_local_future,'HH24:MI');

  INSERT INTO public.bookings(id,customer_user_id,store_id,status,booking_date,booking_time)
  VALUES
    (v_native_id,v_user_one,'30000000-0000-0000-0000-000000000001','confirmed',v_booking_date,v_booking_time),
    (v_web_id,v_user_two,'30000000-0000-0000-0000-000000000001','confirmed',v_booking_date,v_booking_time),
    (v_guest_id,NULL,'30000000-0000-0000-0000-000000000001','confirmed',v_booking_date,v_booking_time);

  -- Old guest subscriptions must not make a guest eligible for notifications.
  INSERT INTO public.customer_onesignal_subscriptions(booking_id,subscription_id) VALUES (v_guest_id,'10000000-0000-4000-8000-000000000009');
  INSERT INTO public.customer_push_subscriptions(booking_id) VALUES (v_guest_id);

  v_queued := public.send_booking_reminders();
  IF v_queued <> 2 THEN
    RAISE EXCEPTION 'Expected reminders only for 2 account-owned bookings, got %',v_queued;
  END IF;

  SELECT reminder_request_id INTO v_native_request FROM public.bookings WHERE id=v_native_id;
  SELECT reminder_request_id INTO v_web_request FROM public.bookings WHERE id=v_web_id;
  IF v_native_request IS NULL OR v_web_request IS NULL THEN
    RAISE EXCEPTION 'Account-owned reminder request IDs were not stored';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE id=v_guest_id AND reminder_request_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Guest booking was queued for a reminder';
  END IF;

  INSERT INTO net._http_response(id,status_code,content) VALUES
    (v_native_request,200,'{"sent":0,"customer_onesignal_sent":1}'),
    (v_web_request,200,'{"sent":1,"customer_onesignal_sent":0}');

  v_queued := public.send_booking_reminders();
  IF v_queued <> 0 THEN
    RAISE EXCEPTION 'Successful account reminders were re-queued; duplicate risk: %',v_queued;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE id IN (v_native_id,v_web_id) AND reminder_sent_at IS NULL
  ) THEN
    RAISE EXCEPTION 'A successful account reminder was not marked sent';
  END IF;

  SELECT count(*) INTO v_calls FROM net.mock_calls;
  IF v_calls <> 2 THEN
    RAISE EXCEPTION 'Expected exactly 2 account-owned outbound requests, got %',v_calls;
  END IF;

  IF EXISTS (
    SELECT 1 FROM net.mock_calls
    WHERE request_body ->> 'booking_id' = v_guest_id::text
  ) THEN
    RAISE EXCEPTION 'Guest booking generated a notification request';
  END IF;
END
$$;
