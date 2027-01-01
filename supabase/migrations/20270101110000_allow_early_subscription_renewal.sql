BEGIN;

-- Accept renewal proof only during the final five days of an active subscription.
-- Expired/new shops keep the existing application/activation path.
CREATE OR REPLACE FUNCTION public.guard_subscription_payment_request_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, auth, pg_temp
AS $function$
DECLARE
  v_owner uuid;
  v_status text;
  v_expires_at timestamptz;
BEGIN
  IF public.is_founder_mfa() THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'The subscription request owner is invalid.';
  END IF;

  SELECT s.profile_id, s.status, s.subscription_expires_at
    INTO v_owner, v_status, v_expires_at
  FROM public.stores s
  WHERE s.id = NEW.store_id
  FOR KEY SHARE;

  IF v_owner IS NULL OR v_owner IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'You can only submit subscription proof for your own business.';
  END IF;

  IF NEW.amount IS DISTINCT FROM 149::numeric
     OR upper(coalesce(NEW.status, '')) <> 'PENDING'
     OR upper(coalesce(NEW.payment_type, '')) <> 'SUBSCRIPTION' THEN
    RAISE EXCEPTION 'Subscription payment requests must use the standard R149 pending subscription amount.';
  END IF;

  IF lower(coalesce(v_status, '')) = 'active'
     AND v_expires_at IS NOT NULL
     AND v_expires_at > now() + interval '5 days' THEN
    RAISE EXCEPTION 'Renewal proof can be submitted only during the final 5 days of an active subscription.';
  END IF;

  IF NEW.payment_reference IS NULL
     OR char_length(btrim(NEW.payment_reference)) NOT BETWEEN 1 AND 80
     OR NEW.receipt_path IS NULL
     OR NEW.receipt_path !~ (
       '^' || auth.uid()::text || '/' || NEW.store_id::text ||
       '/[0-9]+\.(jpg|jpeg|png|webp|pdf)$'
     ) THEN
    RAISE EXCEPTION 'The subscription payment reference or proof file path is invalid.';
  END IF;

  RETURN NEW;
END;
$function$;

-- Extend from the later of the current expiry and now. Early renewal therefore
-- preserves all remaining days; expired shops receive 30 days from approval.
CREATE OR REPLACE FUNCTION public.approve_subscription_payment(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_store_id uuid;
  v_current_expiry timestamptz;
  v_expires_at timestamptz;
BEGIN
  IF NOT public.is_founder_mfa() THEN
    RETURN jsonb_build_object('success', false, 'message', 'Unauthorized founder access');
  END IF;

  SELECT r.store_id, s.subscription_expires_at
    INTO v_store_id, v_current_expiry
  FROM public.subscription_payment_requests r
  JOIN public.stores s ON s.id = r.store_id
  WHERE r.id = p_request_id AND r.status = 'PENDING'
  FOR UPDATE OF r, s;

  IF v_store_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Pending request not found');
  END IF;

  UPDATE public.subscription_payment_requests
  SET status = 'APPROVED', updated_at = now()
  WHERE id = p_request_id AND status = 'PENDING'
  RETURNING store_id INTO v_store_id;

  IF v_store_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Pending request not found');
  END IF;

  v_expires_at := greatest(coalesce(v_current_expiry, now()), now()) + interval '30 days';

  UPDATE public.stores
  SET status = 'active',
      is_first_time = false,
      subscription_expires_at = v_expires_at,
      updated_at = now()
  WHERE id = v_store_id;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Store subscription renewed successfully',
    'subscription_expires_at', v_expires_at
  );
END
$function$;

COMMIT;