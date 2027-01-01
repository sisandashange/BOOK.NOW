-- Record shop-confirmed no-shows without automatically penalising customers.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS no_show_at timestamptz,
  ADD COLUMN IF NOT EXISTS no_show_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS bookings_no_show_at_idx
  ON public.bookings (store_id, no_show_at)
  WHERE no_show_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.guard_booking_no_show_record()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $function$
BEGIN
  IF NEW.status = 'no_show' AND OLD.status IS DISTINCT FROM 'no_show' THEN
    IF OLD.status NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'Only a pending or confirmed booking can be recorded as a no-show.';
    END IF;
    IF OLD.appointment_at IS NULL
       OR OLD.appointment_at + make_interval(mins => greatest(coalesce(OLD.duration_minutes, 30), 30) + 15) > now() THEN
      RAISE EXCEPTION 'A no-show can only be recorded after the appointment duration and 15-minute grace period.';
    END IF;
    IF auth.uid() IS NULL OR NEW.no_show_by IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'A no-show must be recorded by the signed-in shop account.';
    END IF;
    NEW.no_show_at := coalesce(NEW.no_show_at, now());
  ELSIF OLD.status = 'no_show' AND NEW.status = 'no_show'
        AND (NEW.no_show_at IS DISTINCT FROM OLD.no_show_at OR NEW.no_show_by IS DISTINCT FROM OLD.no_show_by) THEN
    RAISE EXCEPTION 'The original no-show record cannot be rewritten.';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_booking_no_show_record ON public.bookings;
CREATE TRIGGER guard_booking_no_show_record
BEFORE UPDATE OF status, no_show_at, no_show_by ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.guard_booking_no_show_record();

REVOKE ALL ON FUNCTION public.guard_booking_no_show_record() FROM PUBLIC, anon, authenticated;

COMMENT ON COLUMN public.bookings.no_show_at IS
  'Timestamp when the shop recorded a customer no-show. This is an operational record only and does not automatically restrict the customer.';
COMMENT ON COLUMN public.bookings.no_show_by IS
  'Authenticated shop owner or staff account that recorded the no-show.';
