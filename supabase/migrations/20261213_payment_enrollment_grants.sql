-- The payment Edge Function uses the server-side service_role key to record
-- enrollments after verifying Razorpay's captured payment and order metadata.
-- New Supabase projects do not grant Data API table privileges automatically.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.enrollments TO service_role;
