-- The save-staff-working-hours Edge Function validates the signed-in shop owner
-- and staff/store relationship before using the service role for the upsert.
-- Grant only the table operations required by that server-side function.
GRANT SELECT, INSERT, UPDATE ON TABLE public.staff_working_hours TO service_role;
