alter table public.bookings
  add column if not exists payment_proof_path text,
  add column if not exists payment_proof_uploaded_at timestamptz,
  add column if not exists payment_proof_status text not null default 'NONE',
  add column if not exists payment_proof_rejection_note text,
  add column if not exists payment_proof_reviewed_at timestamptz,
  add column if not exists payment_proof_reviewed_by uuid;

alter table public.bookings
  drop constraint if exists bookings_payment_proof_status_check;
alter table public.bookings
  add constraint bookings_payment_proof_status_check
  check (payment_proof_status in ('NONE','PENDING','APPROVED','REJECTED'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('booking-payment-proofs', 'booking-payment-proofs', false, 5242880,
  array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

-- Proof objects are accessed only through the booking-payment-proof Edge Function,
-- which validates the booking reference/phone for guests and store ownership for partners.
