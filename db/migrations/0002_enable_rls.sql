-- Supabase exposes the public schema through its REST API (anon key).
-- The app talks to Postgres directly as the owner role, which bypasses RLS,
-- so enabling RLS with no policies blocks the public API without affecting the app.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "salons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "salon_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointment_services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bills" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "staff_earnings" ENABLE ROW LEVEL SECURITY;
