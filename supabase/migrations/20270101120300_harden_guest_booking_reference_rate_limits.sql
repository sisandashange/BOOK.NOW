BEGIN;

-- Apply a bounded per-booking-reference failure limit to guest lookup,
-- receipt, payment-detail, cancellation, reschedule and review RPCs.
-- Fingerprints are HMACs; raw booking references are never stored here.
CREATE OR REPLACE FUNCTION private.booking_reference_record_failure(p_ref text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_fingerprint bytea;
BEGIN
  IF length(btrim(coalesce(p_ref, ''))) < 4 THEN
    RETURN;
  END IF;

  v_fingerprint := private.booking_reference_fingerprint(p_ref);
  IF v_fingerprint IS NULL THEN
    RAISE EXCEPTION 'Booking security configuration is unavailable';
  END IF;

  -- Serialize maintenance/inserts and cap the table so random references
  -- cannot grow the private rate-limit table without bound.
  PERFORM pg_advisory_xact_lock(8126, 1);
  DELETE FROM private.booking_reference_attempts
  WHERE window_started < now() - interval '1 day';

  INSERT INTO private.booking_reference_attempts
    (ref_fingerprint, window_started, failures)
  SELECT v_fingerprint, now(), 1
  WHERE (SELECT count(*) FROM private.booking_reference_attempts) < 50000
  ON CONFLICT (ref_fingerprint) DO UPDATE
  SET
    window_started = CASE
      WHEN private.booking_reference_attempts.window_started <= now() - interval '15 minutes'
      THEN now()
      ELSE private.booking_reference_attempts.window_started
    END,
    failures = CASE
      WHEN private.booking_reference_attempts.window_started <= now() - interval '15 minutes'
      THEN 1
      ELSE LEAST(1000, private.booking_reference_attempts.failures + 1)
    END;
END;
$function$;

CREATE OR REPLACE FUNCTION private.booking_reference_throttle(p_ref text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_fingerprint bytea;
  v_failures integer := 0;
BEGIN
  IF length(btrim(coalesce(p_ref, ''))) < 4 THEN
    RETURN;
  END IF;

  v_fingerprint := private.booking_reference_fingerprint(p_ref);
  IF v_fingerprint IS NULL THEN
    RAISE EXCEPTION 'Booking security configuration is unavailable';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(encode(v_fingerprint, 'hex'), 8126)
  );

  SELECT a.failures INTO v_failures
  FROM private.booking_reference_attempts AS a
  WHERE a.ref_fingerprint = v_fingerprint
    AND a.window_started > now() - interval '15 minutes';

  IF coalesce(v_failures, 0) >= 8 THEN
    RAISE EXCEPTION 'Too many attempts. Please wait 15 minutes and try again.';
  END IF;

  IF coalesce(v_failures, 0) > 0 THEN
    PERFORM pg_sleep(LEAST(1.8, 0.25 * v_failures));
  END IF;
END;
$function$;

-- The helper functions are callable only by trusted database code.
REVOKE ALL ON FUNCTION private.booking_reference_record_failure(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.booking_reference_throttle(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.booking_reference_fingerprint(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.booking_reference_clear(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.booking_reference_record_failure(text) TO postgres, service_role;
GRANT EXECUTE ON FUNCTION private.booking_reference_throttle(text) TO postgres, service_role;
GRANT EXECUTE ON FUNCTION private.booking_reference_fingerprint(text) TO postgres, service_role;
GRANT EXECUTE ON FUNCTION private.booking_reference_clear(text) TO postgres, service_role;

COMMIT;
