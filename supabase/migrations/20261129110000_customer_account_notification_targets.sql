-- Move customer push delivery to authenticated BOOK.NOW customer identities.
-- Guest bookings are intentionally excluded from notification delivery.
CREATE OR REPLACE FUNCTION public.send_booking_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r record;
  v_secret text;
  v_url text;
  v_request_id bigint;
  n integer := 0;
BEGIN
  SELECT value INTO v_secret FROM public.push_config WHERE key = 'shared_secret';
  SELECT value INTO v_url FROM public.push_config WHERE key = 'function_url';
  IF v_secret IS NULL OR v_url IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.bookings b
  SET reminder_sent_at = now(),
      reminder_request_id = NULL
  FROM net._http_response h
  WHERE b.reminder_request_id = h.id
    AND h.status_code BETWEEN 200 AND 299
    AND private.push_response_was_sent(h.content);

  UPDATE public.bookings b
  SET reminder_request_id = NULL
  FROM net._http_response h
  WHERE b.reminder_request_id = h.id
    AND NOT (
      h.status_code BETWEEN 200 AND 299
      AND private.push_response_was_sent(h.content)
    );

  UPDATE public.bookings b
  SET reminder_request_id = NULL
  WHERE b.reminder_request_id IS NOT NULL
    AND b.reminder_last_attempt_at < now() - interval '10 minutes'
    AND NOT EXISTS (
      SELECT 1 FROM net._http_response h WHERE h.id = b.reminder_request_id
    );

  FOR r IN
    SELECT b.id
    FROM public.bookings b
    CROSS JOIN LATERAL (
      SELECT coalesce(
        b.appointment_at,
        CASE
          WHEN b.booking_date IS NOT NULL AND b.booking_time IS NOT NULL
            THEN public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time)
          ELSE NULL
        END
      ) AS starts_at
    ) appointment
    WHERE b.reminder_sent_at IS NULL
      AND b.reminder_request_id IS NULL
      AND lower(coalesce(b.status, '')) IN ('pending', 'confirmed')
      AND appointment.starts_at > now() + interval '90 minutes'
      AND appointment.starts_at <= now() + interval '2 hours'
      AND b.customer_user_id IS NOT NULL
    ORDER BY appointment.starts_at
    FOR UPDATE OF b SKIP LOCKED
  LOOP
    BEGIN
      v_request_id := net.http_post(
        url := v_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-push-secret', v_secret
        ),
        body := jsonb_build_object(
          'kind', 'customer_reminder',
          'booking_id', r.id
        )
      );

      IF v_request_id IS NULL THEN
        RAISE EXCEPTION 'Push request was not queued';
      END IF;

      UPDATE public.bookings
      SET reminder_request_id = v_request_id,
          reminder_last_attempt_at = now(),
          reminder_attempts = COALESCE(reminder_attempts, 0) + 1
      WHERE id = r.id
        AND reminder_sent_at IS NULL
        AND reminder_request_id IS NULL;

      n := n + 1;
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.bookings
      SET reminder_last_attempt_at = now(),
          reminder_attempts = COALESCE(reminder_attempts, 0) + 1
      WHERE id = r.id
        AND reminder_sent_at IS NULL;
    END;
  END LOOP;

  DELETE FROM public.customer_push_subscriptions c
  USING public.bookings b
  WHERE c.booking_id = b.id
    AND (
      lower(coalesce(b.status, '')) = 'cancelled'
      OR coalesce(b.appointment_at, public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time))
         < now() - interval '1 day'
    );

  DELETE FROM public.customer_onesignal_subscriptions c
  USING public.bookings b
  WHERE c.booking_id = b.id
    AND (
      lower(coalesce(b.status, '')) = 'cancelled'
      OR coalesce(b.appointment_at, public.compute_appointment_at(b.store_id, b.booking_date, b.booking_time::time))
         < now() - interval '1 day'
    );

  RETURN n;
END;
$function$;


COMMENT ON FUNCTION public.send_booking_reminders() IS
  'Queues 2-hour reminders only for bookings linked to authenticated customer accounts; account OneSignal identity handles native devices and booking Web Push remains available to signed-in customers.';

CREATE OR REPLACE FUNCTION public.save_my_booking_push(
  p_ref text, p_phone text, p_endpoint text, p_p256dh text, p_auth text, p_user_agent text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_booking_id uuid;
  v_status text;
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Sign in to your BOOK.NOW account to enable notifications.');
  END IF;

  IF p_endpoint IS NULL
     OR p_endpoint !~* '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)(/|$)'
     OR length(p_endpoint) < 20
     OR length(p_endpoint) > 1000
     OR coalesce(length(p_p256dh), 0) < 20
     OR coalesce(length(p_auth), 0) < 10 THEN
    RETURN jsonb_build_object('success', false, 'message', 'That alert subscription is not valid.');
  END IF;

  PERFORM private.booking_reference_throttle(p_ref);

  SELECT b.id, b.status INTO v_booking_id, v_status
  FROM public.bookings AS b
  WHERE upper(btrim(b.payment_ref)) = upper(btrim(p_ref))
    AND b.customer_user_id = auth.uid()
    AND public.phone_matches(b.customer_phone, p_phone)
    AND length(public.phone_digits(p_phone)) >= 9
  ORDER BY b.created_at DESC
  LIMIT 1;

  IF v_booking_id IS NULL THEN
    PERFORM private.booking_reference_record_failure(p_ref);
    PERFORM pg_sleep(0.4);
    RETURN jsonb_build_object('success', false, 'message', 'We could not find that booking. Check the reference and phone number.');
  END IF;

  PERFORM private.booking_reference_clear(p_ref);

  IF lower(coalesce(v_status, '')) = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'message', 'We could not find that booking. Check the reference and phone number.');
  END IF;

  PERFORM pg_advisory_xact_lock(8125, hashtext(v_booking_id::text));

  SELECT count(*) INTO v_count
  FROM public.customer_push_subscriptions
  WHERE booking_id = v_booking_id AND endpoint <> p_endpoint;

  IF v_count >= 3 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many phones are already set up for this booking.');
  END IF;

  INSERT INTO public.customer_push_subscriptions
    (booking_id, endpoint, p256dh, auth_secret, user_agent)
  VALUES
    (v_booking_id, p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 200))
  ON CONFLICT (booking_id, endpoint) DO UPDATE
    SET p256dh = EXCLUDED.p256dh,
        auth_secret = EXCLUDED.auth_secret,
        user_agent = EXCLUDED.user_agent;

  RETURN jsonb_build_object('success', true, 'message', 'Alerts are on for this booking.');
END;
$function$;

REVOKE ALL ON FUNCTION public.save_my_booking_push(text,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_booking_push(text,text,text,text,text,text) TO authenticated;

-- The old device-per-booking OneSignal registration path is no longer used.
-- Prevent old clients or guests from adding new legacy mappings.
REVOKE ALL ON FUNCTION public.save_my_booking_onesignal(text,text,text,text) FROM PUBLIC, anon, authenticated;

-- Remove stored push endpoints belonging to guest bookings. Booking history is untouched.
DELETE FROM public.customer_push_subscriptions AS c
USING public.bookings AS b
WHERE c.booking_id = b.id
  AND b.customer_user_id IS NULL;

DELETE FROM public.customer_onesignal_subscriptions AS c
USING public.bookings AS b
WHERE c.booking_id = b.id
  AND b.customer_user_id IS NULL;
