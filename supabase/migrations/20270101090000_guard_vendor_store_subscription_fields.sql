-- Prevent shop owners from self-activating or hiding stores by editing protected fields.
-- Owners may still update normal business profile and operating settings.
CREATE OR REPLACE FUNCTION public.guard_store_owner_subscription_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Trusted backend operations have no end-user JWT. Founders must satisfy MFA.
  IF v_uid IS NULL OR public.is_founder_mfa() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.profile_id IS DISTINCT FROM v_uid THEN
      RAISE EXCEPTION 'A shop must belong to the signed-in account.';
    END IF;

    IF coalesce(NEW.status, 'pending_payment') <> 'pending_payment'
       OR coalesce(NEW.is_first_time, true) IS NOT TRUE
       OR NEW.subscription_expires_at IS NOT NULL
       OR coalesce(NEW.is_hidden, false) IS TRUE
       OR NEW.hidden_reason IS NOT NULL
       OR NEW.hidden_at IS NOT NULL THEN
      RAISE EXCEPTION 'New shops must be submitted for founder activation.';
    END IF;

    NEW.status := 'pending_payment';
    NEW.is_first_time := true;
    NEW.subscription_expires_at := NULL;
    NEW.is_hidden := false;
    NEW.hidden_reason := NULL;
    NEW.hidden_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.profile_id IS DISTINCT FROM OLD.profile_id THEN
    RAISE EXCEPTION 'Shop identity and ownership cannot be changed by a shop owner.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IS DISTINCT FROM 'pending_approval'
       OR NOT EXISTS (
         SELECT 1
         FROM public.subscription_payment_requests r
         WHERE r.store_id = OLD.id
           AND r.owner_id = v_uid
           AND r.status = 'PENDING'
       ) THEN
      RAISE EXCEPTION 'Only a pending payment request may change the shop review status.';
    END IF;
  END IF;

  IF NEW.is_first_time IS DISTINCT FROM OLD.is_first_time
     OR NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at
     OR NEW.is_hidden IS DISTINCT FROM OLD.is_hidden
     OR NEW.hidden_reason IS DISTINCT FROM OLD.hidden_reason
     OR NEW.hidden_at IS DISTINCT FROM OLD.hidden_at THEN
    RAISE EXCEPTION 'Subscription and moderation fields can only be changed by BOOK.NOW.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_store_owner_subscription_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guard_store_owner_subscription_fields ON public.stores;
CREATE TRIGGER guard_store_owner_subscription_fields
BEFORE INSERT OR UPDATE ON public.stores
FOR EACH ROW
EXECUTE FUNCTION public.guard_store_owner_subscription_fields();
