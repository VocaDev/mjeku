-- Run on a local or staging Mjeku database as the migration role.
-- The fixtures and all changes are rolled back. No seed data is required.
begin;
set local request.jwt.claim.sub = '';

insert into auth.users (id, email)
values ('10000000-0000-4000-8000-000000000003', 'mjeku-sql-invite@example.invalid');

do $$
begin
  if not exists (
    select 1 from public.profiles as p where p.id = '10000000-0000-4000-8000-000000000003'
      and p.role = 'patient' and p.name = 'mjeku-sql-invite'
  ) then raise exception 'metadata-free signup did not create a patient profile'; end if;
end;
$$;

-- The Albanian date text in notifications must match DAYS and MONTHS in src/lib/format.ts.
-- Wall times are given in Europe/Belgrade, so daylight saving cannot move the expected hour.
-- A missing or shifted month, or a NULL, fails here: a NULL would also break notifications.body.
do $$
declare
  v_months constant text[] := array['jan','shk','mar','pri','maj','qer','kor','gus','sht','tet','nën','dhj'];
  v_text text;
  v_month integer;
begin
  -- Weekdays below were checked against the calendar (5 Dec 2026 is a Saturday).
  if app_private.appointment_when(make_timestamp(2027, 7, 15, 10, 0, 0) at time zone 'Europe/Belgrade')
      is distinct from 'E enjte, 15 kor në 10:00'
    or app_private.appointment_when(make_timestamp(2026, 12, 15, 10, 0, 0) at time zone 'Europe/Belgrade')
      is distinct from 'E martë, 15 dhj në 10:00'
    or app_private.appointment_when(make_timestamp(2026, 12, 5, 12, 30, 0) at time zone 'Europe/Belgrade')
      is distinct from 'E shtunë, 5 dhj në 12:30'
    or app_private.appointment_when(make_timestamp(2026, 12, 6, 20, 0, 0) at time zone 'Europe/Belgrade')
      is distinct from 'E diel, 6 dhj në 20:00' then
    raise exception 'July or December appointment text is wrong';
  end if;
  for v_month in 1..12 loop
    v_text := app_private.appointment_when(make_timestamp(2027, v_month, 15, 10, 0, 0) at time zone 'Europe/Belgrade');
    if v_text is null or v_text !~ ('^E [^ ,]+, 15 ' || v_months[v_month] || ' në 10:00$') then
      raise exception 'month % has the wrong appointment text: %', v_month, coalesce(v_text, 'NULL');
    end if;
  end loop;
end;
$$;

do $$
begin
  begin
    insert into auth.users (id, email, raw_user_meta_data)
    values ('10000000-0000-4000-8000-000000000099', 'mjeku-sql-admin-signup@example.invalid',
      '{"name":"Forbidden Admin","account_type":"admin"}');
    raise exception 'signup with account_type admin succeeded';
  exception when invalid_parameter_value then
    if sqlerrm <> 'invalid account_type' then raise; end if;
  end;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000031', 'mjeku-sql-admin@example.invalid', '{"name":"Admin i testit"}'),
  ('10000000-0000-4000-8000-000000000032', 'mjeku-sql-second-admin@example.invalid', '{"name":"Admini i dytë"}');
update public.profiles set role = 'admin' where id in (
  '10000000-0000-4000-8000-000000000031', '10000000-0000-4000-8000-000000000032');

insert into auth.users (id, email, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000001', 'mjeku-sql-patient-a@example.invalid', '{"name":"Arbër Demo"}'),
  ('10000000-0000-4000-8000-000000000002', 'mjeku-sql-patient-b@example.invalid', '{"name":"Blerina Berisha"}'),
  ('10000000-0000-4000-8000-000000000011', 'mjeku-sql-pharmacy-a@example.invalid',
    '{"account_type":"pharmacy","responsible":"Drita Morina","pharmacyName":"Test Barnatorja A","address":"Rr. A","licenseNumber":"test-pa","licenseFile":"a.pdf","latitude":41,"longitude":21}'),
  ('10000000-0000-4000-8000-000000000012', 'mjeku-sql-pharmacy-b@example.invalid',
    '{"account_type":"pharmacy","responsible":"Arben Zeqiri","pharmacyName":"Test Barnatorja B","address":"Rr. B","licenseNumber":"test-pb","licenseFile":"b.png"}'),
  ('10000000-0000-4000-8000-000000000013', 'mjeku-sql-pharmacy-pending@example.invalid',
    '{"account_type":"pharmacy","responsible":"Pranverë Kelmendi","pharmacyName":"Test Barnatorja Pending","address":"Rr. C","licenseNumber":"test-pc","licenseFile":"c.jpg"}'),
  ('10000000-0000-4000-8000-000000000021', 'mjeku-sql-doctor-a@example.invalid',
    '{"account_type":"doctor","name":"Arta Krasniqi","specialty":"Mjeke familjare","clinic":"Test Ordinanca A","licenseNumber":"test-da","licenseFile":"da.pdf","latitude":41,"longitude":21}'),
  ('10000000-0000-4000-8000-000000000022', 'mjeku-sql-doctor-b@example.invalid',
    '{"account_type":"doctor","name":"Blerim Hoxha","specialty":"Kardiolog","clinic":"Test Ordinanca B","licenseNumber":"test-db","licenseFile":"db.pdf"}'),
  ('10000000-0000-4000-8000-000000000023', 'mjeku-sql-doctor-pending@example.invalid',
    '{"account_type":"doctor","name":"Vjosa Berisha","specialty":"Pediatre","clinic":"Test Ordinanca Pending","licenseNumber":"test-dc","licenseFile":"dc.pdf"}');

update auth.users set raw_user_meta_data = '{"account_type":"admin","name":"Forged name"}'
  where id = '10000000-0000-4000-8000-000000000001';

-- Reservations are refused outside opening hours; these checks must pass at any time of day.
update public.pharmacies set hours = '24 orë' where owner_id in (
  '10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000012');

select set_config('mjeku_test.ph_a', p.id::text, true) from public.pharmacies as p
  where p.owner_id = '10000000-0000-4000-8000-000000000011';
select set_config('mjeku_test.ph_b', p.id::text, true) from public.pharmacies as p
  where p.owner_id = '10000000-0000-4000-8000-000000000012';
select set_config('mjeku_test.ph_pending', p.id::text, true) from public.pharmacies as p
  where p.owner_id = '10000000-0000-4000-8000-000000000013';
select set_config('mjeku_test.doc_a', d.id::text, true) from public.doctors as d
  where d.owner_id = '10000000-0000-4000-8000-000000000021';
select set_config('mjeku_test.doc_b', d.id::text, true) from public.doctors as d
  where d.owner_id = '10000000-0000-4000-8000-000000000022';
select set_config('mjeku_test.doc_pending', d.id::text, true) from public.doctors as d
  where d.owner_id = '10000000-0000-4000-8000-000000000023';
-- An approval needs a licence file; these fixtures have none in Storage.
update public.provider_licenses set object_path = 'prove/' || file_name where object_path is null;

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000031","role":"authenticated"}';
do $$
declare
  v_ph_a uuid := current_setting('mjeku_test.ph_a')::uuid;
  v_ph_b uuid := current_setting('mjeku_test.ph_b')::uuid;
  v_doc_a uuid := current_setting('mjeku_test.doc_a')::uuid;
  v_doc_b uuid := current_setting('mjeku_test.doc_b')::uuid;
  v_med jsonb;
  v_ph jsonb;
  v_doc jsonb;
begin
  if public.approve_verification('pharmacy', v_ph_a, true, false) is distinct from 'not-allowed' then
    raise exception 'approval missing a check succeeded';
  end if;
  -- Approval waits for a confirmed map location: no provider is ever public at the city-centre fallback.
  if public.approve_verification('pharmacy', v_ph_a, true, true) is distinct from 'needs-location'
    or public.approve_verification('pharmacy', v_ph_b, true, true) is distinct from 'needs-location'
    or public.approve_verification('doctor', v_doc_b, true, true) is distinct from 'needs-location'
    or public.get_pharmacy(v_ph_a)->>'verification' is distinct from 'pending' then
    raise exception 'a provider without a confirmed location was approved';
  end if;
  -- Signup coordinates are offered to the admin, the fallback is not, and neither is used for distances yet.
  if public.get_verification('pharmacy', v_ph_a)->>'locationConfirmed' is distinct from 'false'
    or public.get_verification('pharmacy', v_ph_a)->'latitude' is distinct from '41'::jsonb
    or public.get_verification('pharmacy', v_ph_a)->'longitude' is distinct from '21'::jsonb
    or public.get_verification('pharmacy', v_ph_b) ?| array['latitude', 'longitude'] then
    raise exception 'admin queue location suggestion is wrong';
  end if;
  v_ph := public.get_pharmacy(v_ph_a, 42.8914, 20.866);
  v_doc := public.get_doctor(v_doc_a, 42.8914, 20.866);
  if (v_ph->>'km')::numeric is distinct from 0 or (v_doc->>'km')::numeric is distinct from 0
    or v_ph ? 'latitude' or v_doc ? 'latitude' then
    raise exception 'unconfirmed provider coordinates were used';
  end if;
  if public.set_profile_location('pharmacy', v_ph_a, 42.891, 20.866) is distinct from 'ok'
    or public.set_profile_location('pharmacy', v_ph_b, 42.9, 20.87) is distinct from 'ok'
    or public.set_profile_location('doctor', v_doc_a, 42.892, 20.867) is distinct from 'ok'
    or public.set_profile_location('doctor', v_doc_b, 42.893, 20.868) is distinct from 'ok' then
    raise exception 'provider location confirmation failed';
  end if;
  if public.get_verification('pharmacy', v_ph_a)->>'locationConfirmed' is distinct from 'true' then
    raise exception 'admin queue did not show the confirmed location';
  end if;
  if public.approve_verification('pharmacy', v_ph_a, true, true, public.license_file('pharmacy', v_ph_a)) is distinct from 'ok' then
    raise exception 'pharmacy A approval failed';
  end if;
  if public.approve_verification('pharmacy', v_ph_b, true, true, public.license_file('pharmacy', v_ph_b)) is distinct from 'ok'
    or public.approve_verification('doctor', v_doc_a, true, true, public.license_file('doctor', v_doc_a)) is distinct from 'ok'
    or public.approve_verification('doctor', v_doc_b, true, true, public.license_file('doctor', v_doc_b)) is distinct from 'ok' then
    raise exception 'provider approval failed';
  end if;
  -- Refusing needs no location.
  if public.reject_verification('pharmacy', current_setting('mjeku_test.ph_pending')::uuid, '  ') is distinct from 'not-allowed' then
    raise exception 'a refusal without a reason succeeded';
  end if;
  if public.list_audit_logs() = '[]'::jsonb then raise exception 'admin cannot read audit events'; end if;
  if public.get_verification('pharmacy', v_ph_a)->>'licenseNumber' is distinct from 'test-pa' then
    raise exception 'admin cannot see licence';
  end if;
  if public.delete_my_account() is distinct from 'not-allowed' then raise exception 'admin deletion allowed'; end if;

  v_med := public.add_medicine('Mjeku SQL Tëst', '500 mg', 'tableta', false, array['Fjalë provuese']);
  if v_med->>'ok' is distinct from 'true' then raise exception 'admin medicine creation failed'; end if;
  perform set_config('mjeku_test.med', v_med->'medicine'->>'id', true);
  if public.add_medicine(U&'mjeku.sql\00A0test', '500mg', 'tableta', false, '{}')->>'reason'
    is distinct from 'duplicate' then raise exception 'normalized medicine duplicate accepted'; end if;
  if public.add_medicine_barcode(current_setting('mjeku_test.med')::uuid, '9202611300099') is distinct from 'ok'
    then raise exception 'barcode insert failed'; end if;
end;
$$;

reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
declare
  v_ph uuid := current_setting('mjeku_test.ph_pending')::uuid;
  v_doc uuid := current_setting('mjeku_test.doc_pending')::uuid;
  v_med text := current_setting('mjeku_test.med');
  v_day date := (now() at time zone 'Europe/Belgrade')::date + 1;
  v_midnight bigint := floor(extract(epoch from (v_day::timestamp at time zone 'Europe/Belgrade')) * 1000)::bigint;
begin
  if public.get_medicine(v_med::uuid)->>'id' is distinct from v_med
    or public.find_medicine_by_barcode('9202611300099')->>'id' is distinct from v_med
    or not exists (select 1 from jsonb_array_elements(public.search_medicines('FJALE PROVUESE')) as hit
      where hit->>'id' = v_med)
    or public.find_medicine_by_barcode('920261130009999') is not null
    or public.search_medicines(rpad('FJALE PROVUESE', 160) || 'overflow')
      is distinct from public.search_medicines('FJALE PROVUESE')
    or public.search_medicines('  ') is distinct from '[]'::jsonb
    or exists (select 1 from jsonb_array_elements(public.search_medicines('%')) as hit
      where hit->>'id' = v_med) then
    raise exception 'guest catalogue, accent folding, or literal search failed';
  end if;
  if public.get_pharmacy(v_ph) is not null or public.get_doctor(v_doc) is not null
    or public.get_working_hours(v_doc) is not null or public.list_free_slots(v_doc, v_midnight) <> '[]'::jsonb
    or public.list_pharmacy_availability(v_ph) <> '[]'::jsonb
    or public.get_pharmacy(current_setting('mjeku_test.ph_a')::uuid) ? 'license'
    or public.get_doctor(current_setting('mjeku_test.doc_a')::uuid) ? 'license'
    or public.get_working_hours(current_setting('mjeku_test.doc_a')::uuid)->'days'->0 is distinct from 'null'::jsonb then
    raise exception 'guest saw hidden provider or licence data';
  end if;
  if not exists (select 1 from jsonb_array_elements(public.nearby_pharmacies()) as nearby
    where nearby->'pharmacy'->>'id' = current_setting('mjeku_test.ph_a')
      and nearby->'qty' = 'null'::jsonb and nearby->'updatedAt' = 'null'::jsonb
      and nearby->'pharmacy'->'latitude' = '42.891'::jsonb
      and nearby->'pharmacy'->'longitude' = '20.866'::jsonb
      and nearby->'latitude' = '42.891'::jsonb and nearby->'longitude' = '20.866'::jsonb)
    or public.get_doctor(current_setting('mjeku_test.doc_a')::uuid)->'latitude' is distinct from '42.892'::jsonb
    or public.get_doctor(current_setting('mjeku_test.doc_a')::uuid)->'longitude' is distinct from '20.867'::jsonb then
    raise exception 'guest map fields or null availability are wrong';
  end if;
  if exists (select 1 from jsonb_array_elements(public.nearby_pharmacies()) as nearby
    where nearby->'pharmacy'->>'id' = current_setting('mjeku_test.ph_pending'))
    or exists (select 1 from jsonb_array_elements(public.nearby_pharmacies()) as nearby
      where nearby->'pharmacy'->>'id' = current_setting('mjeku_test.ph_b')
        and nearby->'pharmacy'->'latitude' is distinct from '42.9'::jsonb) then
    raise exception 'a pending pharmacy was listed or a confirmed one lost its coordinates';
  end if;
  begin
    perform public.reserve(v_med::uuid, current_setting('mjeku_test.ph_a')::uuid, 'self');
    raise exception 'anon could reserve';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.pharmacy_stock limit 1;
    raise exception 'anon could read raw stock';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","user_metadata":{"account_type":"admin"}}';
do $$
declare
  v_med uuid := current_setting('mjeku_test.med')::uuid;
  v_ph uuid := current_setting('mjeku_test.ph_a')::uuid;
  v_doc uuid := current_setting('mjeku_test.doc_a')::uuid;
  v_res jsonb;
  v_request jsonb;
  v_day_start bigint;
  v_slot bigint;
  v_book jsonb;
begin
  if public.get_my_profile()->>'role' is distinct from 'patient' or public.get_my_profile()->>'name' is distinct from 'Arbër Demo'
    or public.get_admin_summary() is not null or public.list_verifications() <> '[]'::jsonb
    or public.approve_verification('pharmacy', current_setting('mjeku_test.ph_pending')::uuid, true, true)
      is distinct from 'not-allowed'
    or public.remove_medicine(v_med) is distinct from 'not-found'
    or exists (select 1 from public.audit_logs) then
    raise exception 'patient escalated through metadata or an admin RPC';
  end if;
  begin
    update public.profiles set role = 'admin' where id = '10000000-0000-4000-8000-000000000001';
    raise exception 'direct self-escalation succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty) values (v_ph, v_med, 100);
    raise exception 'direct stock insert succeeded';
  exception when insufficient_privilege then null;
  end;

  v_res := public.reserve(v_med, v_ph, 'self');
  if v_res->>'status' is distinct from 'pending' or v_res->>'patientName' is distinct from 'Arbër D.'
    or public.reserve(v_med, v_ph, 'other')->>'id' is distinct from v_res->>'id' then
    raise exception 'reservation creation, name snapshot or idempotency failed';
  end if;
  -- Before the pharmacy confirms, the patient has no code to show.
  if v_res->>'code' is distinct from '' or public.get_reservation((v_res->>'id')::uuid)->>'code' is distinct from ''
    or exists (select 1 from jsonb_array_elements(public.list_patient_reservations()) as mine where mine->>'code' <> '') then
    raise exception 'patient saw the pickup code of a pending reservation';
  end if;
  perform set_config('mjeku_test.res_a', v_res->>'id', true);

  v_request := public.broadcast_request(v_med, null, null);
  if v_request->>'status' is distinct from 'open'
    or public.broadcast_request(v_med, 0, 0)->>'id' is distinct from v_request->>'id' then
    raise exception 'request creation or idempotency failed';
  end if;
  perform set_config('mjeku_test.req_a', v_request->>'id', true);

  -- Select the first free slot starting tomorrow, so this works on every weekday and near midnight.
  select starts.day_start into v_day_start
  from generate_series(1, 7) as day(offset_days)
  cross join lateral (select floor(extract(epoch from (
    (((now() at time zone 'Europe/Belgrade')::date + day.offset_days)::timestamp) at time zone 'Europe/Belgrade'
  )) * 1000)::bigint as day_start) as starts
  where jsonb_array_length(public.list_free_slots(v_doc, starts.day_start)) > 0
  order by day.offset_days limit 1;
  v_slot := (public.list_free_slots(v_doc, v_day_start)->>0)::bigint;
  v_book := public.book_appointment(v_doc, v_slot, 'Kontroll');
  if v_book->>'ok' is distinct from 'true' then raise exception 'booking a free slot failed'; end if;
  perform set_config('mjeku_test.app_a', v_book->'appointment'->>'id', true);
  perform set_config('mjeku_test.slot', v_slot::text, true);
  if public.set_favorite('medicine', v_med, true) is distinct from 'ok' then raise exception 'favorite failed'; end if;
  perform public.add_recent_search('Zemër');
  perform public.add_recent_search('Zemer');
  if public.list_recent_searches() is distinct from '["Zemer"]'::jsonb then raise exception 'recent search dedupe failed'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
declare
  v_med uuid := current_setting('mjeku_test.med')::uuid;
  v_ph uuid := current_setting('mjeku_test.ph_a')::uuid;
  v_doc uuid := current_setting('mjeku_test.doc_a')::uuid;
  v_res uuid := current_setting('mjeku_test.res_a')::uuid;
  v_req uuid := current_setting('mjeku_test.req_a')::uuid;
  v_app uuid := current_setting('mjeku_test.app_a')::uuid;
  v_slot bigint := current_setting('mjeku_test.slot')::bigint;
begin
  if public.get_reservation(v_res) is not null or public.list_patient_reservations() <> '[]'::jsonb
    or public.list_patient_requests() <> '[]'::jsonb or public.list_patient_appointments() <> '[]'::jsonb
    or public.list_notifications('10000000-0000-4000-8000-000000000001') <> '[]'::jsonb
    or public.get_unread_count('10000000-0000-4000-8000-000000000001') <> 0
    or public.list_favorites() <> '[]'::jsonb or public.list_recent_searches() <> '[]'::jsonb
    or exists (select 1 from public.reservations as r where r.id = v_res)
    or exists (select 1 from public.medicine_requests as r where r.id = v_req)
    or exists (select 1 from public.request_targets as t where t.request_id = v_req)
    or exists (select 1 from public.appointments as a where a.id = v_app) then
    raise exception 'patient B saw patient A data';
  end if;
  if public.cancel_reservation(v_res) is distinct from 'not-allowed'
    or public.close_request(v_req) is distinct from 'not-allowed'
    or public.cancel_appointment(v_app) is distinct from 'not-allowed'
    or public.book_appointment(v_doc, v_slot, '') is distinct from '{"ok":false,"reason":"slot-taken"}'::jsonb then
    raise exception 'cross-patient write or double booking succeeded';
  end if;
  perform set_config('mjeku_test.res_b', public.reserve(v_med, v_ph, 'other')->>'id', true);
end;
$$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000012","role":"authenticated"}';
do $$
declare
  v_med uuid := current_setting('mjeku_test.med')::uuid;
  v_ph uuid := current_setting('mjeku_test.ph_a')::uuid;
  v_own uuid := current_setting('mjeku_test.ph_b')::uuid;
  v_res uuid := current_setting('mjeku_test.res_a')::uuid;
  v_req uuid := current_setting('mjeku_test.req_a')::uuid;
begin
  if public.get_reservation(v_res) is not null or public.list_pharmacy_reservations(v_ph) <> '[]'::jsonb
    or public.get_stock(v_ph) <> '[]'::jsonb or public.set_stock(v_ph, v_med, 50) is not null
    or public.confirm_reservation(v_res) is distinct from 'not-pending'
    or public.cancel_reservation(v_res) is distinct from 'not-allowed'
    or public.answer_request(v_req, v_ph, 'has') is distinct from 'not-allowed'
    or public.set_on_duty(v_ph, true) is distinct from 'not-allowed'
    or exists (select 1 from public.reservations as r where r.id = v_res)
    or exists (select 1 from public.request_targets as t where t.request_id = v_req and t.pharmacy_id = v_ph)
    or not exists (select 1 from public.request_targets as t where t.request_id = v_req and t.pharmacy_id = v_own) then
    raise exception 'pharmacy could access another pharmacy or missed its own request target';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
declare
  v_med uuid := current_setting('mjeku_test.med')::uuid;
  v_ph uuid := current_setting('mjeku_test.ph_a')::uuid;
  v_res_a uuid := current_setting('mjeku_test.res_a')::uuid;
  v_res_b uuid := current_setting('mjeku_test.res_b')::uuid;
  v_req uuid := current_setting('mjeku_test.req_a')::uuid;
begin
  if public.get_reservation(v_res_a)->>'patientId' is distinct from ''
    or public.get_reservation(v_res_a)->>'patientName' is distinct from 'Arbër D.' then
    raise exception 'pharmacy patient snapshot is wrong';
  end if;
  begin
    perform r.patient_id from public.reservations as r where r.id = v_res_a;
    raise exception 'private patient_id available through Realtime table';
  exception when insufficient_privilege then null;
  end;
  if public.set_stock(v_ph, v_med, 1) is distinct from 1 then raise exception 'initial stock update failed'; end if;
  if public.get_stock(v_ph, rpad('FJALE PROVUESE', 160) || 'overflow')
    is distinct from public.get_stock(v_ph, 'FJALE PROVUESE') then
    raise exception 'oversized stock query was not truncated';
  end if;
  if public.confirm_reservation(v_res_a) is distinct from 'ok' then raise exception 'first last-box confirm failed'; end if;
  -- The pharmacy learns the code only from the patient at the counter.
  if public.get_reservation(v_res_a)->>'code' is distinct from ''
    or exists (select 1 from jsonb_array_elements(public.list_pharmacy_reservations(v_ph)) as listed
      where listed->>'code' <> '') then
    raise exception 'pharmacy could read a pickup code';
  end if;
  if public.confirm_reservation(v_res_b) is distinct from 'no-stock' then raise exception 'second last-box confirm succeeded'; end if;
  if public.set_stock(v_ph, v_med, -10) is distinct from 1 or public.adjust_stock(v_ph, v_med, -1) is distinct from 1
    then raise exception 'stock was reduced below held units'; end if;
  if public.get_reservation(v_res_a)->>'freeUnits' is distinct from '0'
    then raise exception 'confirmed reservation did not hold the last box'; end if;
  if public.answer_request(v_req, v_ph, 'has') is distinct from 'ok' then raise exception 'first has failed'; end if;
  if public.answer_request(v_req, v_ph, 'no') is distinct from 'ok' then raise exception 'answer rewrite failed'; end if;
  if public.answer_request(v_req, v_ph, 'has') is distinct from 'ok' then raise exception 'second has failed'; end if;
end;
$$;

reset role;
do $$
declare
  v_id uuid := current_setting('mjeku_test.res_a')::uuid;
begin
  update public.reservations as r set created_at = now() - interval '3 hours',
    confirmed_at = now() - interval '2 hours 1 minute', expires_at = now() - interval '1 minute'
    where r.id = v_id;
  -- The test plays the patient who reads out the code; API roles cannot read it from the pharmacy side.
  perform set_config('mjeku_test.code_a', r.code, true) from public.reservations as r where r.id = v_id;
  perform set_config('mjeku_test.code_b', r.code, true) from public.reservations as r
    where r.id = current_setting('mjeku_test.res_b')::uuid;
  begin
    update public.inventory_movements as h set by_label = 'Tampered'
      where h.medicine_id = current_setting('mjeku_test.med')::uuid;
    raise exception 'append-only history could be updated';
  exception when object_not_in_prerequisite_state then null;
  end;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
declare
  v_ph uuid := current_setting('mjeku_test.ph_a')::uuid;
  v_res_a uuid := current_setting('mjeku_test.res_a')::uuid;
  v_res_b uuid := current_setting('mjeku_test.res_b')::uuid;
  v_free text;
begin
  -- Even with the right code, a hold that has run out cannot be handed over.
  if public.hand_over_reservation(v_res_a, current_setting('mjeku_test.code_a')) is distinct from 'not-allowed'
    or public.get_reservation(v_res_a)->>'freeUnits' is distinct from '1' then
    raise exception 'late cron blocked stock or allowed expired handover';
  end if;
  if public.confirm_reservation(v_res_b) is distinct from 'ok' then
    raise exception 'expired hold prevented another confirmation';
  end if;
  -- The pharmacy finds the reservation with the code the patient tells it, and only with that code.
  if public.find_reservation_by_code(v_ph, current_setting('mjeku_test.code_b'))->>'id' is distinct from v_res_b::text
    or public.find_reservation_by_code(v_ph, current_setting('mjeku_test.code_b'))->>'code' is distinct from ''
    or public.find_reservation_by_code(v_ph, current_setting('mjeku_test.code_b') || '0') is not null then
    raise exception 'finding a reservation by its pickup code failed';
  end if;
  -- Pickup codes run from 1000 to 9999, so '0000' is never the real one.
  v_free := public.get_reservation(v_res_b)->>'freeUnits';
  if public.hand_over_reservation(v_res_b, null) is distinct from 'not-allowed'
    or public.hand_over_reservation(v_res_b, '') is distinct from 'not-allowed'
    or public.hand_over_reservation(v_res_b, '   ') is distinct from 'not-allowed'
    or public.hand_over_reservation(v_res_b, 'abcd') is distinct from 'not-allowed'
    or public.hand_over_reservation(v_res_b, '12345') is distinct from 'not-allowed'
    or public.hand_over_reservation(v_res_b, '0000') is distinct from 'not-allowed' then
    raise exception 'handover accepted a missing, blank, malformed or wrong code';
  end if;
  if public.get_reservation(v_res_b)->>'status' is distinct from 'confirmed'
    or public.get_reservation(v_res_b)->>'freeUnits' is distinct from v_free
    or exists (select 1 from jsonb_array_elements(public.list_stock_history(v_ph)) as movement
      where movement->>'reason' = 'handover') then
    raise exception 'a refused handover changed the reservation, the stock or the history';
  end if;
  if public.hand_over_reservation(v_res_b, current_setting('mjeku_test.code_b')) is distinct from 'ok' then
    raise exception 'handover with the right code failed';
  end if;
  if public.answer_request(current_setting('mjeku_test.req_a')::uuid, v_ph, 'has') is distinct from 'ok'
    then raise exception 'restocking from a request failed'; end if;
  if not exists (select 1 from jsonb_array_elements(public.list_stock_history(v_ph)) as movement
    where movement->>'reason' = 'request' and movement->>'before' = '0' and movement->>'after' = '1')
    then raise exception 'request answer did not put one box in stock and record history'; end if;
end;
$$;

-- Once the pharmacy has confirmed, the patient sees the code it has to show.
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
begin
  if public.get_reservation(current_setting('mjeku_test.res_b')::uuid)->>'code'
      is distinct from current_setting('mjeku_test.code_b') then
    raise exception 'patient did not see the pickup code of a confirmed reservation';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000022","role":"authenticated"}';
do $$
declare
  v_doc uuid := current_setting('mjeku_test.doc_a')::uuid;
  v_app uuid := current_setting('mjeku_test.app_a')::uuid;
  v_slot bigint := current_setting('mjeku_test.slot')::bigint;
begin
  if public.list_doctor_appointments(v_doc, v_slot, v_slot + 1) <> '[]'::jsonb
    or exists (select 1 from public.appointments as a where a.id = v_app)
    or public.set_appointment_status(v_app, 'arrived') is distinct from 'not-allowed'
    or public.set_working_hours(v_doc, '{}')->>'reason' is distinct from 'not-found'
    or public.add_time_off(v_doc, v_slot, v_slot + 1800000)->>'reason' is distinct from 'not-allowed' then
    raise exception 'doctor B accessed doctor A data';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
declare
  v_doc uuid := current_setting('mjeku_test.doc_a')::uuid;
  v_slot bigint := current_setting('mjeku_test.slot')::bigint;
  v_list jsonb := public.list_doctor_appointments(v_doc, v_slot, v_slot + 1);
begin
  if v_list->0->>'patientName' is distinct from 'Arbër Demo' or v_list->0->>'patientId' is distinct from ''
    or public.add_time_off(v_doc, v_slot, v_slot + 1800000)->>'reason' is distinct from 'has-appointments'
    or public.set_working_hours(v_doc, '{"slotMinutes":30,"days":5}')->>'reason' is distinct from 'invalid'
    or public.set_working_hours(v_doc,
      '{"slotMinutes":30,"days":[null,{"from":"540","to":960},null,null,null,null,null]}')->>'reason'
      is distinct from 'invalid' then
    raise exception 'doctor calendar privacy or input validation failed';
  end if;
end;
$$;

reset role;
do $$
declare
  v_res uuid := current_setting('mjeku_test.res_a')::uuid;
  v_ph uuid := current_setting('mjeku_test.ph_a')::uuid;
begin
  if (select count(distinct n.recipient_id) from public.notifications as n
      where n.title = 'Verifikim i ri' and n.body = 'Test Barnatorja Pending pret verifikim.'
        and n.recipient_id in ('10000000-0000-4000-8000-000000000031', '10000000-0000-4000-8000-000000000032')) <> 2 then
    raise exception 'a signup did not notify every admin';
  end if;
  perform app_private.expire_due_reservations();
  perform app_private.expire_due_reservations();
  if not exists (select 1 from public.reservations as r where r.id = v_res
      and r.status = 'expired' and r.closed_at = r.expires_at)
    or (select count(*) from public.notifications as n where n.route = '/patient/reservation/' || v_res
      and n.title = 'Rezervimi skadoi') <> 1
    or (select count(*) from public.notifications as n where n.recipient_id = v_ph
      and n.subject_patient_id = '10000000-0000-4000-8000-000000000001' and n.title = 'Rezervimi skadoi') <> 1
    or (select count(*) from public.notifications as n where n.recipient_id = '10000000-0000-4000-8000-000000000001'
      and n.title = 'E kemi!' and n.body like 'Test Barnatorja A%') <> 1 then
    raise exception 'expiry or first-has notification rules failed';
  end if;

  if exists (
    select 1 from pg_catalog.pg_class as c join pg_catalog.pg_namespace as n on n.oid = c.relnamespace
    cross join (values ('anon'), ('authenticated')) as roles(role_name)
    where n.nspname = 'public' and c.relkind = 'r' and c.relname in (
      'profiles','pharmacies','pharmacy_hours','doctors','doctor_hours','doctor_time_off','provider_licenses',
      'medicines','medicine_barcodes','pharmacy_stock','inventory_movements','reservations','medicine_requests',
      'request_targets','appointments','notifications','push_devices','favorites','recent_searches','audit_logs'
    ) and (not c.relrowsecurity or has_table_privilege(roles.role_name::name, c.oid, 'insert,update,delete,truncate')
      or has_any_column_privilege(roles.role_name::name, c.oid, 'insert,update'))
  ) then raise exception 'a Mjeku table lacks RLS or grants direct writes'; end if;
  if exists (select 1 from pg_catalog.pg_policies as p where p.schemaname = 'public' and p.cmd <> 'SELECT') then
    raise exception 'a public table has a write policy';
  end if;
  if has_function_privilege('authenticated', 'app_private.expire_due_reservations()', 'execute')
    or has_function_privilege('authenticated', 'app_private.link_demo_account(text,text)', 'execute')
    or has_function_privilege('anon', 'public.get_stock(uuid,text)', 'execute') then
    raise exception 'private function is executable by an API role';
  end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.delete_my_account() is distinct from 'ok' then raise exception 'patient deletion failed'; end if;
end;
$$;
reset role;
do $$
declare v_patient constant uuid := '10000000-0000-4000-8000-000000000001';
begin
  if exists (select 1 from auth.users as u where u.id = v_patient)
    or not exists (select 1 from public.reservations as r where r.id = current_setting('mjeku_test.res_a')::uuid
      and r.patient_id is null and r.patient_name = 'Pacient')
    or not exists (select 1 from public.medicine_requests as r where r.id = current_setting('mjeku_test.req_a')::uuid
      and r.patient_id is null and r.patient_name = 'Pacient' and r.status = 'closed')
    or not exists (select 1 from public.appointments as a where a.id = current_setting('mjeku_test.app_a')::uuid
      and a.patient_id is null and a.patient_name = 'Pacient' and a.reason = '' and a.status = 'cancelled')
    or exists (select 1 from public.notifications as n where n.recipient_id = v_patient or n.subject_patient_id = v_patient)
    or exists (select 1 from public.favorites as f where f.profile_id = v_patient)
    or exists (select 1 from public.recent_searches as r where r.profile_id = v_patient) then
    raise exception 'patient deletion did not remove or anonymize all linked data';
  end if;
end;
$$;

-- Use an independent patient so the closed rows from this check do not affect the other fixtures.
insert into public.push_devices (profile_id, token, platform, updated_at)
select '10000000-0000-4000-8000-000000000003', 'mjeku-sql-token-' || n, 'android',
  now() - n * interval '1 day'
from generate_series(1, 10) as tokens(n);

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$
declare
  v_med uuid := current_setting('mjeku_test.med')::uuid;
  v_ph uuid := current_setting('mjeku_test.ph_a')::uuid;
  v_request uuid;
  v_reservation uuid;
begin
  for v_attempt in 1..10 loop
    v_request := (public.broadcast_request(v_med)->>'id')::uuid;
    if v_attempt = 10 and (public.broadcast_request(v_med)->>'id')::uuid is distinct from v_request then
      raise exception 'hourly limit blocked an idempotent retry';
    end if;
    -- Reserving closes the request.
    v_reservation := (public.reserve(v_med, v_ph, 'self')->>'id')::uuid;
    if v_attempt = 10 and (public.reserve(v_med, v_ph, 'self')->>'id')::uuid is distinct from v_reservation then
      raise exception 'hourly limit blocked an idempotent retry';
    end if;
    if public.close_request(v_request) is distinct from 'not-allowed'
      or public.cancel_reservation(v_reservation) is distinct from 'ok' then
      raise exception 'could not close the hourly limit fixtures';
    end if;
  end loop;
  begin
    perform public.broadcast_request(v_med);
    raise exception 'an eleventh request was allowed';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'limit-reached' then raise; end if;
  end;
  begin
    perform public.reserve(v_med, v_ph, 'self');
    raise exception 'an eleventh reservation was allowed';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'limit-reached' then raise; end if;
  end;
  if public.register_push_token('mjeku-sql-token-new', 'android') is distinct from 'ok' then
    raise exception 'push token registration failed';
  end if;
end;
$$;

reset role;
do $$
declare
  v_patient constant uuid := '10000000-0000-4000-8000-000000000003';
begin
  if (select count(*) from public.push_devices as d where d.profile_id = v_patient) <> 10
    or exists (select 1 from public.push_devices as d where d.profile_id = v_patient and d.token = 'mjeku-sql-token-10')
    or not exists (select 1 from public.push_devices as d where d.profile_id = v_patient and d.token = 'mjeku-sql-token-new') then
    raise exception 'push token registration did not keep the 10 newest tokens';
  end if;
end;
$$;

rollback;
