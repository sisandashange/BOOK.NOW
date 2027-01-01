-- Scope failed attempts to both the booking reference and the normalized
-- phone identity. A stranger who knows a reference cannot lock out its owner.
CREATE OR REPLACE FUNCTION private.booking_reference_throttle(p_ref text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v_fingerprint bytea; v_failures integer := 0;
BEGIN
  IF length(btrim(coalesce(p_ref, ''))) < 4 THEN RETURN; END IF;
  v_fingerprint := private.booking_reference_fingerprint(p_ref);
  IF v_fingerprint IS NULL THEN RAISE EXCEPTION 'Booking security configuration is unavailable'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(encode(v_fingerprint, 'hex'), 8126));
  SELECT a.failures INTO v_failures
  FROM private.booking_reference_attempts a
  WHERE a.ref_fingerprint = v_fingerprint
    AND a.window_started > now() - interval '15 minutes';
  -- Deliberately use a bounded delay, not a hard lockout: a third party must
  -- not be able to deny a genuine customer access to their own booking.
  IF coalesce(v_failures, 0) > 0 THEN
    PERFORM pg_sleep(LEAST(1.8, 0.25 * v_failures));
  END IF;
END;
$function$;

DO $migration$
DECLARE r record; v_definition text;
BEGIN
  FOR r IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.proname IN (
        'claim_customer_booking',
        'cancel_my_booking',
        'find_my_booking',
        'cancel_my_booking_with_resolution',
        'get_booking_receipt_v2',
        'get_my_booking_staff',
        'get_my_cancellation_request',
        'get_my_payment_details',
        'get_payment_details',
        'get_shisanyama_booking_items',
        'reschedule_my_booking',
        'save_my_booking_onesignal',
        'save_my_booking_push',
        'submit_review'
      )
      AND pg_get_functiondef(p.oid) LIKE '%private.booking_reference_%'
  LOOP
    v_definition := pg_get_functiondef(r.oid);
    v_definition := replace(
      v_definition,
      $old$private.booking_reference_throttle(p_ref)$old$,
      $new$private.booking_reference_throttle(p_ref || ':' || right(public.phone_digits(p_phone), 9))$new$
    );
    v_definition := replace(
      v_definition,
      $old$private.booking_reference_record_failure(p_ref)$old$,
      $new$private.booking_reference_record_failure(p_ref || ':' || right(public.phone_digits(p_phone), 9))$new$
    );
    v_definition := replace(
      v_definition,
      $old$private.booking_reference_clear(p_ref)$old$,
      $new$private.booking_reference_clear(p_ref || ':' || right(public.phone_digits(p_phone), 9))$new$
    );
    EXECUTE v_definition;
  END LOOP;
END;
$migration$;
