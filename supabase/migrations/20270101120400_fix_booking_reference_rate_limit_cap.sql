CREATE OR REPLACE FUNCTION private.booking_reference_record_failure(p_ref text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v_fingerprint bytea;
BEGIN
  IF length(btrim(coalesce(p_ref, ''))) < 4 THEN RETURN; END IF;
  v_fingerprint := private.booking_reference_fingerprint(p_ref);
  IF v_fingerprint IS NULL THEN RAISE EXCEPTION 'Booking security configuration is unavailable'; END IF;
  PERFORM pg_advisory_xact_lock(8126, 1);
  DELETE FROM private.booking_reference_attempts WHERE window_started < now() - interval '1 day';
  INSERT INTO private.booking_reference_attempts (ref_fingerprint, window_started, failures)
  SELECT v_fingerprint, now(), 1
  WHERE EXISTS (
    SELECT 1 FROM private.booking_reference_attempts a WHERE a.ref_fingerprint = v_fingerprint
  ) OR (SELECT count(*) FROM private.booking_reference_attempts) < 50000
  ON CONFLICT (ref_fingerprint) DO UPDATE
  SET window_started = CASE
        WHEN private.booking_reference_attempts.window_started <= now() - interval '15 minutes' THEN now()
        ELSE private.booking_reference_attempts.window_started
      END,
      failures = CASE
        WHEN private.booking_reference_attempts.window_started <= now() - interval '15 minutes' THEN 1
        ELSE LEAST(1000, private.booking_reference_attempts.failures + 1)
      END;
END;
$function$;