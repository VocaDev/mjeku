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
10. `20261225000100_catalogue.sql`
11. `20261226000100_pickup_code_limits.sql`
12. `20261226000200_unanswered_status.sql`, veçmas dhe para tjetrit
13. `20261226000300_unanswered_reservations.sql`
14. `20261226000400_pharmacy_stock_list.sql`
15. `20261226000500_doctor_cancels_appointment.sql`
16. `20261226000600_reschedule_appointment.sql`
17. `20261226000700_waitlist.sql`
18. `20261226000800_suspended_status.sql`, veçmas dhe para tjetrit
19. `20261226000900_suspend_provider.sql`
20. `20261226001000_push_delivery.sql`
21. `20261227000100_reservation_rules.sql`
22. `20261228000100_waitlist_doctor_cancel.sql`
23. `20261229000100_suspended_licences.sql`
24. `20261229000200_waitlist_openings.sql`
25. `20261230000100_account_profile.sql`
26. `20261230000200_waitlist_notice_limits.sql`
27. `20261230000300_resubmit_license.sql`
28. `20261231000100_booking_and_licence_checks.sql`
29. `20261231000200_corrected_answer_and_licence.sql`
30. `20261231000300_cancelled_appointments.sql`
31. `20261231000400_search_suggestions.sql` (aktivizon `pg_trgm`, që vjen me Supabase)
32. `20261231000500_booked_for_somebody_else.sql`
33. `20261231000600_reminder_for_somebody_else.sql`
34. `20261231000700_one_way_to_resubmit.sql`
35. `20261231000800_no_takes_back_its_own_box.sql`
36. `20261231000900_lock_says_so_at_once.sql`
37. `20261231001000_search_name_and_strength.sql`
38. `20261231001100_booked_notice_says_for_whom.sql`
39. `20261231001200_doctor_photo.sql`
40. `20270101000100_approve_the_file_seen.sql`
41. `20270101000200_reschedule_limit.sql`
42. `20270101000300_suspended_doctor_reads_no_visits.sql`

Katalogu zyrtar i barnave ngarkohet pastaj me `catalogue/medicines.sql` ([si punon](../docs/KATALOGU.md)).
Provo fillimisht në staging ose në projekt provizor, pastaj ekzekuto të gjitha skedarët te `tests/`.
Përdor `seed.sql` vetëm për demo ose zhvillim.

## Provat lokale dhe CI
CI-ja (`.github/workflows/ci.yml`) e bën këtë për çdo PR dhe për çdo push në `main`: nis një databazë të re, zbaton migrimet dhe seed-in, pastaj ekzekuton çdo skedar te `tests/`. Për ta bërë të njëjtën gjë në kompjuter duhen Docker dhe Supabase CLI:

```sh
supabase db start
docker exec -i supabase_db_mjeku psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q < supabase/tests/rules_and_rls.sql
supabase stop --no-backup
```

Testi i ri shtohet si skedar `.sql` te `tests/`, brenda `begin;` … `rollback;`, dhe ngre `raise exception` kur një kontroll dështon.
