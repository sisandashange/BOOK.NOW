-- Send partner subscription-expiry reminders once at five days and once at one day.
CREATE TABLE IF NOT EXISTS private.subscription_expiry_reminder_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  subscription_expires_at timestamptz NOT NULL,
  days_before smallint NOT NULL CHECK (days_before IN (1, 5)),
  request_id bigint,
  attempts integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  sent_at timestamptz,
  UNIQUE (store_id, subscription_expires_at, days_before)
);

ALTER TABLE private.subscription_expiry_reminder_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.subscription_expiry_reminder_log FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.send_subscription_expiry_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions, pg_temp
AS $function$
DECLARE
  r record;
  v_secret text;
  v_url text;
  v_request_id bigint;
  v_log private.subscription_expiry_reminder_log%ROWTYPE;
  n integer := 0;
BEGIN
  SELECT value INTO v_secret FROM public.push_config WHERE key = 'shared_secret';
  SELECT value INTO v_url FROM public.push_config WHERE key = 'function_url';
  IF v_secret IS NULL OR v_url IS NULL THEN RETURN 0; END IF;

  UPDATE private.subscription_expiry_reminder_log l
  SET sent_at = now(), request_id = NULL
  FROM net._http_response h
  WHERE l.request_id = h.id
    AND CASE WHEN h.status_code BETWEEN 200 AND 299 THEN (
      COALESCE((h.content::jsonb ->> 'sent')::integer, 0) > 0
      OR lower(coalesce(h.content::jsonb ->> 'onesignal_sent', 'false')) = 'true'
    ) ELSE false END;

  UPDATE private.subscription_expiry_reminder_log l
  SET request_id = NULL
  FROM net._http_response h
  WHERE l.request_id = h.id
    AND NOT CASE WHEN h.status_code BETWEEN 200 AND 299 THEN (
      COALESCE((h.content::jsonb ->> 'sent')::integer, 0) > 0
      OR lower(coalesce(h.content::jsonb ->> 'onesignal_sent', 'false')) = 'true'
    ) ELSE false END;

  UPDATE private.subscription_expiry_reminder_log l
  SET request_id = NULL
  WHERE l.request_id IS NOT NULL
    AND l.last_attempt_at < now() - interval '6 hours'
    AND NOT EXISTS (SELECT 1 FROM net._http_response h WHERE h.id = l.request_id);

  FOR r IN
    SELECT s.id AS store_id, s.subscription_expires_at, d.days_before
    FROM public.stores s
    CROSS JOIN (VALUES (5::smallint), (1::smallint)) AS d(days_before)
    WHERE lower(coalesce(s.status, '')) = 'active'
      AND coalesce(s.is_hidden, false) = false
      AND s.subscription_expires_at > now() + ((d.days_before - 1) * interval '1 day')
      AND s.subscription_expires_at <= now() + (d.days_before * interval '1 day')
    ORDER BY s.subscription_expires_at, d.days_before DESC
  LOOP
    INSERT INTO private.subscription_expiry_reminder_log
      (store_id, subscription_expires_at, days_before)
    VALUES (r.store_id, r.subscription_expires_at, r.days_before)
    ON CONFLICT (store_id, subscription_expires_at, days_before) DO NOTHING;

    SELECT * INTO v_log
    FROM private.subscription_expiry_reminder_log
    WHERE store_id = r.store_id
      AND subscription_expires_at = r.subscription_expires_at
      AND days_before = r.days_before
    FOR UPDATE;

    IF v_log.sent_at IS NOT NULL OR v_log.request_id IS NOT NULL
       OR (v_log.last_attempt_at IS NOT NULL AND v_log.last_attempt_at > now() - interval '6 hours') THEN
      CONTINUE;
    END IF;

    BEGIN
      v_request_id := net.http_post(
        url := v_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-push-secret', v_secret
        ),
        body := jsonb_build_object(
          'kind', 'subscription_expiring',
          'store_id', r.store_id,
          'days_before', r.days_before
        )
      );
      IF v_request_id IS NULL THEN RAISE EXCEPTION 'Subscription reminder request was not queued'; END IF;
      UPDATE private.subscription_expiry_reminder_log
      SET request_id = v_request_id,
          last_attempt_at = now(),
          attempts = attempts + 1
      WHERE id = v_log.id;
      n := n + 1;
    EXCEPTION WHEN OTHERS THEN
      UPDATE private.subscription_expiry_reminder_log
      SET last_attempt_at = now(),
          attempts = attempts + 1
      WHERE id = v_log.id;
    END;
  END LOOP;

  RETURN n;
END;
$function$;

REVOKE ALL ON FUNCTION private.send_subscription_expiry_reminders() FROM PUBLIC, anon, authenticated;

DO $schedule$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'booknow-subscription-expiry-reminders'
  LIMIT 1;
  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;
  PERFORM cron.schedule(
    'booknow-subscription-expiry-reminders',
    '0 */6 * * *',
    'SELECT private.send_subscription_expiry_reminders()'
  );
END;
$schedule$;

COMMENT ON FUNCTION private.send_subscription_expiry_reminders() IS
  'Queues one partner notification five days and one day before each active shop subscription expiry; retries undelivered requests no more than every six hours.';
