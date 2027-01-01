-- Record shop-confirmed no-shows without automatically penalising customers.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS no_show_at timestamptz,
  ADD COLUMN IF NOT EXISTS no_show_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS bookings_no_show_at_idx
  ON public.bookings (store_id, no_show_at)
  WHERE no_show_at IS NOT NULL;

COMMENT ON COLUMN public.bookings.no_show_at IS
  'Timestamp when the shop recorded a customer no-show. This is an operational record only and does not automatically restrict the customer.';
COMMENT ON COLUMN public.bookings.no_show_by IS
  'Authenticated shop owner or staff account that recorded the no-show.';
