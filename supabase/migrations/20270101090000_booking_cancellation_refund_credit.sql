-- Customer-selected refund or store-credit requests for paid booking cancellations.
CREATE TABLE IF NOT EXISTS public.booking_cancellation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  payment_ref text NOT NULL,
  requested_option text NOT NULL CHECK (requested_option IN ('refund', 'store_credit')),
  amount numeric(10,2) NOT NULL CHECK (amount >= 0),
  payment_method text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'refund_paid', 'credit_issued')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processed_note text
);

CREATE INDEX IF NOT EXISTS booking_cancellation_requests_store_status_idx
  ON public.booking_cancellation_requests (store_id, status, requested_at DESC);

ALTER TABLE public.booking_cancellation_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_cancellation_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.booking_cancellation_requests TO authenticated;

DROP POLICY IF EXISTS booking_cancellation_requests_store_read ON public.booking_cancellation_requests;
CREATE POLICY booking_cancellation_requests_store_read
  ON public.booking_cancellation_requests
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.stores s
    WHERE s.id = booking_cancellation_requests.store_id
      AND s.profile_id = (SELECT auth.uid())
  ));

CREATE OR REPLACE FUNCTION public.cancel_my_booking_with_resolution(
  p_ref text, p_phone text, p_resolution_choice text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $function$
DECLARE
  b record;
  v_paid boolean;
  v_choice text := lower(btrim(coalesce(p_resolution_choice, '')));
BEGIN
  PERFORM private.booking_reference_throttle(p_ref);

  SELECT * INTO b
  FROM public.bookings
  WHERE upper(btrim(payment_ref)) = upper(btrim(p_ref))
    AND public.phone_matches(customer_phone, p_phone)
    AND length(public.phone_digits(p_phone)) >= 9
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    PERFORM private.booking_reference_record_failure(p_ref);
    PERFORM pg_sleep(0.4);
    RETURN jsonb_build_object('success', false, 'message', 'We could not find that booking.');
  END IF;

  PERFORM private.booking_reference_clear(p_ref);

  IF lower(coalesce(b.status, '')) NOT IN ('pending', 'confirmed') THEN
    RETURN jsonb_build_object('success', false, 'message', 'Can no longer be cancelled.');
  END IF;
  IF b.appointment_at IS NULL OR b.appointment_at < now() + interval '2 hours' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Only up to 2 hours before.');
  END IF;

  v_paid := upper(coalesce(b.payment_status, '')) = 'PAID';
  IF v_paid AND v_choice NOT IN ('refund', 'store_credit') THEN
    RETURN jsonb_build_object('success', false, 'message', 'Please choose a refund or store credit before cancelling.');
  END IF;

  IF v_paid THEN
    INSERT INTO public.booking_cancellation_requests
      (booking_id, store_id, payment_ref, requested_option, amount, payment_method)
    VALUES
      (b.id, b.store_id, b.payment_ref, v_choice, greatest(coalesce(b.booked_price, 0), 0), b.payment_method)
    ON CONFLICT (booking_id) DO NOTHING;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('success', false, 'message', 'A refund or store-credit request already exists for this booking. Please refresh the page.');
    END IF;
  END IF;

  UPDATE public.bookings SET status = 'cancelled' WHERE id = b.id;
  RETURN jsonb_build_object(
    'success', true,
    'message', 'Cancelled.',
    'was_paid', v_paid,
    'resolution_choice', CASE WHEN v_paid THEN v_choice ELSE NULL END
  );
END;
$function$;


-- Preserve the legacy RPC for unpaid cancellations while preventing it from
-- bypassing the required customer choice for paid bookings.
CREATE OR REPLACE FUNCTION public.cancel_my_booking(p_ref text, p_phone text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $function$
  SELECT public.cancel_my_booking_with_resolution(p_ref, p_phone, NULL);
$function$;

CREATE OR REPLACE FUNCTION public.get_my_cancellation_request(p_ref text, p_phone text)
RETURNS TABLE(requested_option text, amount numeric, status text, requested_at timestamptz, processed_at timestamptz, processed_note text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM private.booking_reference_throttle(p_ref);
  IF length(coalesce(btrim(p_ref), '')) < 4
     OR length(public.phone_digits(p_phone)) < 9
     OR NOT EXISTS (
       SELECT 1 FROM public.bookings b
       WHERE upper(btrim(b.payment_ref)) = upper(btrim(p_ref))
         AND public.phone_matches(b.customer_phone, p_phone)
     ) THEN
    PERFORM private.booking_reference_record_failure(p_ref);
    PERFORM pg_sleep(0.4);
    RETURN;
  END IF;
  PERFORM private.booking_reference_clear(p_ref);

  RETURN QUERY
  SELECT r.requested_option, r.amount, r.status, r.requested_at, r.processed_at, r.processed_note
  FROM public.booking_cancellation_requests r
  JOIN public.bookings b ON b.id = r.booking_id
  WHERE upper(btrim(b.payment_ref)) = upper(btrim(p_ref))
    AND public.phone_matches(b.customer_phone, p_phone)
  ORDER BY r.requested_at DESC
  LIMIT 1;
END;
$function$;

CREATE OR REPLACE FUNCTION public.process_store_cancellation_request(
  p_request_id uuid, p_action text, p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $function$
DECLARE
  r public.booking_cancellation_requests%ROWTYPE;
  v_status text;
BEGIN
  SELECT cr.* INTO r
  FROM public.booking_cancellation_requests cr
  JOIN public.stores s ON s.id = cr.store_id
  WHERE cr.id = p_request_id AND s.profile_id = auth.uid()
  FOR UPDATE OF cr;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Request not found or access denied.');
  END IF;
  IF r.status <> 'pending' THEN
    RETURN jsonb_build_object('success', false, 'message', 'This request has already been processed.');
  END IF;

  IF r.requested_option = 'refund' AND p_action = 'refund_paid' THEN
    v_status := 'refund_paid';
  ELSIF r.requested_option = 'store_credit' AND p_action = 'credit_issued' THEN
    v_status := 'credit_issued';
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Choose the action matching the customer request.');
  END IF;

  UPDATE public.booking_cancellation_requests
  SET status = v_status,
      processed_at = now(),
      processed_note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
  WHERE id = r.id;

  RETURN jsonb_build_object('success', true, 'status', v_status);
END;
$function$;

REVOKE ALL ON FUNCTION public.cancel_my_booking_with_resolution(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_cancellation_request(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_store_cancellation_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_my_booking_with_resolution(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_cancellation_request(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_store_cancellation_request(uuid, text, text) TO authenticated;

COMMENT ON TABLE public.booking_cancellation_requests IS
  'Customer-selected refund or store-credit requests for paid bookings. Shops pay refunds directly; BOOK.NOW does not hold customer funds.';
