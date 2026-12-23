# Supabase për Mjekun
Udhëzuesi i plotë është te [Lidhja e Mjekut me Supabase](../docs/BACKEND.md).
Zbato skedarët nga `migrations/` sipas kësaj radhe:
1. `20261130000100_schema.sql`
2. `20261130000200_security.sql`
3. `20261130000300_functions.sql`
4. `20261130000400_jobs_realtime_storage.sql`
5. `20261130000500_signup_location.sql`
6. `20261217000100_review_fixes.sql`
7. `20261223000100_medicine_info.sql`
8. `20261223000200_saved_medicines.sql`
9. `20261223000300_stock_alerts.sql`
Provo fillimisht në staging ose në projekt provizor, pastaj ekzekuto `tests/rules_and_rls.sql`.
Përdor `seed.sql` vetëm për demo ose zhvillim.
