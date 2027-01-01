-- Saved medicines, the alert setting and the stock 0 -> more trigger.
-- Run on a local or staging Mjeku database as the migration role, after all migrations (the last is
-- 20261223000300_stock_alerts.sql). The fixtures and all changes are rolled back. No seed data is required.
-- Success means every check passes without an error and the transaction reaches `rollback;`.
begin;
set local request.jwt.claim.sub = '';

insert into auth.users (id, email, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000001', 'mjeku-alerts-admin@example.invalid', '{"name":"Admin alerts"}'),
  -- A: setting on, radius 5, at the city centre, saved with the switch on: gets the message.
  ('20000000-0000-4000-8000-000000000011', 'mjeku-alerts-patient-a@example.invalid', '{"name":"Pacient A"}'),
  -- B: saved with the switch on, but never turned the account setting on.
  ('20000000-0000-4000-8000-000000000012', 'mjeku-alerts-patient-b@example.invalid', '{"name":"Pacient B"}'),
  -- C: setting on, saved, but the per-medicine switch is off.
  ('20000000-0000-4000-8000-000000000013', 'mjeku-alerts-patient-c@example.invalid', '{"name":"Pacient C"}'),
  -- D: everything on, but lives far from both pharmacies.
  ('20000000-0000-4000-8000-000000000014', 'mjeku-alerts-patient-d@example.invalid', '{"name":"Pacient D"}'),
  ('20000000-0000-4000-8000-000000000021', 'mjeku-alerts-pharmacy-near@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist Afër","pharmacyName":"Test Alerts Afër","address":"Rr. A","licenseNumber":"alerts-near","licenseFile":"a.pdf"}'),
  ('20000000-0000-4000-8000-000000000022', 'mjeku-alerts-pharmacy-far@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist Larg","pharmacyName":"Test Alerts Larg","address":"Rr. B","licenseNumber":"alerts-far","licenseFile":"b.pdf"}');
update public.profiles set role = 'admin' where id = '20000000-0000-4000-8000-000000000001';

select set_config('mjeku_alerts.ph_near', p.id::text, true) from public.pharmacies as p
  where p.owner_id = '20000000-0000-4000-8000-000000000021';
select set_config('mjeku_alerts.ph_far', p.id::text, true) from public.pharmacies as p
  where p.owner_id = '20000000-0000-4000-8000-000000000022';
-- An approval needs a licence file; these fixtures have none in Storage.
update public.provider_licenses set object_path = 'prove/' || file_name where object_path is null;

-- The admin adds a medicine and approves both pharmacies. Near is at the city centre (42.891, 20.866);
-- far is about 9 km away (42.95, 20.95): outside 5 km, inside 10 km.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare
  v_near uuid := current_setting('mjeku_alerts.ph_near')::uuid;
  v_far uuid := current_setting('mjeku_alerts.ph_far')::uuid;
  v_med jsonb := public.add_medicine('Mjeku Alerts Test', '10 mg', 'tableta', false, '{}');
begin
  if v_med->>'ok' is distinct from 'true' then raise exception 'medicine creation failed'; end if;
  perform set_config('mjeku_alerts.med', v_med->'medicine'->>'id', true);
  if public.set_profile_location('pharmacy', v_near, 42.891, 20.866) is distinct from 'ok'
    or public.set_profile_location('pharmacy', v_far, 42.95, 20.95) is distinct from 'ok'
    or public.approve_verification('pharmacy', v_near, true, true, public.license_file('pharmacy', v_near)) is distinct from 'ok'
    or public.approve_verification('pharmacy', v_far, true, true, public.license_file('pharmacy', v_far)) is distinct from 'ok' then
    raise exception 'pharmacy setup failed';
  end if;
end;
$$;

-- Patient A: the setting starts off, bad input is refused, and a valid one is stored rounded to 3 decimals.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
declare
  v_med uuid := current_setting('mjeku_alerts.med')::uuid;
  v_result text;
  v_got jsonb;
begin
  if public.get_medicine_alerts() is distinct from '{"enabled": false, "radiusKm": 5}'::jsonb then
    raise exception 'the alert setting is not off by default';
  end if;
  if public.set_medicine_alerts(true, 7, 42.891, 20.866) is distinct from 'not-allowed'
    or public.set_medicine_alerts(true, 5, 42.891, null) is distinct from 'not-allowed'
    or public.set_medicine_alerts(true, 5, 91, 20.866) is distinct from 'not-allowed'
    or public.set_medicine_alerts(true, 5, 42.891, 181) is distinct from 'not-allowed'
    or public.set_medicine_alerts(null, 5, null, null) is distinct from 'not-allowed' then
    raise exception 'a bad alert setting was accepted';
  end if;
  if public.get_medicine_alerts() is distinct from '{"enabled": false, "radiusKm": 5}'::jsonb then
    raise exception 'a refused alert setting changed the stored one';
  end if;
  -- The write and the read are separate statements: a STABLE function reads with the snapshot of its own statement.
  v_result := public.set_medicine_alerts(true, 5, 42.89149, 20.86649);
  v_got := public.get_medicine_alerts();
  if v_result is distinct from 'ok' or v_got is distinct from
    '{"enabled": true, "radiusKm": 5, "latitude": 42.891, "longitude": 20.866}'::jsonb then
    raise exception 'the alert setting was not stored rounded: set returned %, get returned %', v_result, v_got;
  end if;
  if public.set_saved_notify(v_med, true) is distinct from 'not-allowed' then
    raise exception 'the switch of a medicine that is not saved was accepted';
  end if;
  if public.set_saved_medicine(v_med, true) is distinct from 'ok'
    or public.set_saved_notify(v_med, true) is distinct from 'ok'
    or public.set_saved_medicine('20000000-0000-4000-8000-0000000000ff', true) is distinct from 'not-allowed' then
    raise exception 'saving a medicine failed';
  end if;
  -- A separate statement: a STABLE function does not see rows written by a function called in the same expression.
  v_got := public.list_saved_medicines();
  if v_got->0->>'medId' is distinct from v_med::text or v_got->0->>'notify' is distinct from 'true' then
    raise exception 'the saved medicine is not listed as saved with the switch on: %', v_got;
  end if;
end;
$$;

-- Patient B: saved with the switch on, account setting never turned on.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000012","role":"authenticated"}';
do $$
declare v_med uuid := current_setting('mjeku_alerts.med')::uuid;
begin
  if public.set_saved_medicine(v_med, true) is distinct from 'ok' or public.set_saved_notify(v_med, true) is distinct from 'ok'
    then raise exception 'patient B could not save'; end if;
end;
$$;

-- Patient C: setting on, saved, per-medicine switch off.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000013","role":"authenticated"}';
do $$
declare v_med uuid := current_setting('mjeku_alerts.med')::uuid;
begin
  if public.set_medicine_alerts(true, 5, 42.891, 20.866) is distinct from 'ok'
    or public.set_saved_medicine(v_med, true) is distinct from 'ok' then
    raise exception 'patient C setup failed';
  end if;
end;
$$;

-- Patient D: everything on, far from both pharmacies.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000014","role":"authenticated"}';
do $$
declare v_med uuid := current_setting('mjeku_alerts.med')::uuid;
begin
  if public.set_medicine_alerts(true, 10, 41, 21) is distinct from 'ok'
    or public.set_saved_medicine(v_med, true) is distinct from 'ok'
    or public.set_saved_notify(v_med, true) is distinct from 'ok' then
    raise exception 'patient D setup failed';
  end if;
end;
$$;

-- A pharmacy that gets its first stock row at 0 announces nothing; 0 -> 5 announces to A only.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
declare
  v_near uuid := current_setting('mjeku_alerts.ph_near')::uuid;
  v_med uuid := current_setting('mjeku_alerts.med')::uuid;
begin
  if public.set_stock(v_near, v_med, 0) is distinct from 0 then raise exception 'stock row was not created at 0'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.notifications as n where n.kind = 'stock') then
    raise exception 'a stock notification was sent although no stock arrived';
  end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
begin
  if public.set_stock(current_setting('mjeku_alerts.ph_near')::uuid, current_setting('mjeku_alerts.med')::uuid, 5)
    is distinct from 5 then raise exception 'stock 0 -> 5 failed'; end if;
end;
$$;
reset role;
do $$
declare v_med text := current_setting('mjeku_alerts.med');
begin
  if (select count(*) from public.notifications as n
      where n.kind = 'stock' and n.recipient_id = '20000000-0000-4000-8000-000000000011') <> 1
    or not exists (select 1 from public.notifications as n
      where n.kind = 'stock' and n.recipient_id = '20000000-0000-4000-8000-000000000011'
        and n.title = 'Bari i ruajtur ka në stok'
        and n.body like 'Mjeku Alerts Test tani ka në Test Alerts Afër · % km'
        and n.route = '/patient/medicine/' || v_med
        and n.read_at is null and n.pushed_at is null
        and n.subject_patient_id = n.recipient_id) then
    raise exception 'patient A did not get exactly the expected stock notification';
  end if;
  if exists (select 1 from public.notifications as n where n.kind = 'stock'
      and n.recipient_id in ('20000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000013',
        '20000000-0000-4000-8000-000000000014')) then
    raise exception 'a patient with the setting off, the switch off or too far away was notified';
  end if;
end;
$$;

-- The daily limit: the stock goes to 0 and back the same day, and A is not told twice.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
declare
  v_near uuid := current_setting('mjeku_alerts.ph_near')::uuid;
  v_med uuid := current_setting('mjeku_alerts.med')::uuid;
begin
  if public.set_stock(v_near, v_med, 0) is distinct from 0 or public.set_stock(v_near, v_med, 3) is distinct from 3 then
    raise exception 'stock change failed';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.notifications as n where n.kind = 'stock') <> 1 then
    raise exception 'the daily limit did not hold: a second notification for the same pharmacy and medicine';
  end if;
end;
$$;

-- A pharmacy outside A's 5 km sends nothing; after A widens the radius to 10 km, its next arrival does.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000022","role":"authenticated"}';
do $$
declare
  v_far uuid := current_setting('mjeku_alerts.ph_far')::uuid;
  v_med uuid := current_setting('mjeku_alerts.med')::uuid;
begin
  if public.set_stock(v_far, v_med, 0) is distinct from 0 or public.set_stock(v_far, v_med, 5) is distinct from 5 then
    raise exception 'far pharmacy stock change failed';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.notifications as n where n.kind = 'stock') <> 1 then
    raise exception 'a pharmacy outside the radius sent a notification';
  end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.set_medicine_alerts(true, 10, 42.891, 20.866) is distinct from 'ok' then raise exception 'radius change failed'; end if;
end;
$$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000022","role":"authenticated"}';
do $$
declare
  v_far uuid := current_setting('mjeku_alerts.ph_far')::uuid;
  v_med uuid := current_setting('mjeku_alerts.med')::uuid;
begin
  if public.set_stock(v_far, v_med, 0) is distinct from 0 or public.set_stock(v_far, v_med, 5) is distinct from 5 then
    raise exception 'far pharmacy second stock change failed';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.notifications as n
      where n.kind = 'stock' and n.recipient_id = '20000000-0000-4000-8000-000000000011') <> 2
    or exists (select 1 from public.notifications as n where n.kind = 'stock'
      and n.recipient_id <> '20000000-0000-4000-8000-000000000011') then
    raise exception 'the wider radius did not produce exactly one more notification, for A only';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- More cases. Each one uses a patient, medicine and pharmacy that have not been announced before, so the daily
-- limit can never hide a failure: a "no alert" below means the rule held, not that the key was already used.
-- ---------------------------------------------------------------------------------------------------------------
reset role;
create function pg_temp.alerts_for(p_profile uuid, p_med uuid, p_pharmacy text default '')
returns bigint language sql stable as $$
  select count(*) from public.notifications as n
  where n.kind = 'stock' and n.recipient_id = p_profile and n.route = '/patient/medicine/' || p_med
    and n.body like '%' || p_pharmacy || '%'
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  -- E: alerts on, then off, then on again; also the one who has a medicine held by a reservation.
  ('20000000-0000-4000-8000-000000000015', 'mjeku-alerts-patient-e@example.invalid', '{"name":"Pacient E"}'),
  -- F: alerts on but no position stored (the backend then uses the city centre).
  ('20000000-0000-4000-8000-000000000016', 'mjeku-alerts-patient-f@example.invalid', '{"name":"Pacient F"}'),
  ('20000000-0000-4000-8000-000000000031', 'mjeku-alerts-doctor@example.invalid',
    '{"account_type":"doctor","name":"Mjeku Alerts","specialty":"Mjeke familjare","clinic":"Test Alerts Ordinanca","licenseNumber":"alerts-doc","licenseFile":"d.pdf"}'),
  -- Never approved, so never verified.
  ('20000000-0000-4000-8000-000000000023', 'mjeku-alerts-pharmacy-pending@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist Pritje","pharmacyName":"Test Alerts Pritje","address":"Rr. C","licenseNumber":"alerts-pending","licenseFile":"c.pdf"}'),
  -- Approved, then retired.
  ('20000000-0000-4000-8000-000000000024', 'mjeku-alerts-pharmacy-retired@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist Mbyllur","pharmacyName":"Test Alerts Mbyllur","address":"Rr. D","licenseNumber":"alerts-retired","licenseFile":"d.pdf"}');
select set_config('mjeku_alerts.ph_pending', p.id::text, true) from public.pharmacies as p
  where p.owner_id = '20000000-0000-4000-8000-000000000023';
select set_config('mjeku_alerts.ph_retired', p.id::text, true) from public.pharmacies as p
  where p.owner_id = '20000000-0000-4000-8000-000000000024';
update public.provider_licenses set object_path = 'prove/' || file_name where object_path is null;

set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare
  v_retired uuid := current_setting('mjeku_alerts.ph_retired')::uuid;
  v_b jsonb := public.add_medicine('Mjeku Alerts Test B', '20 mg', 'tableta', false, '{}');
  v_c jsonb := public.add_medicine('Mjeku Alerts Test C', '30 mg', 'tableta', false, '{}');
begin
  if v_b->>'ok' is distinct from 'true' or v_c->>'ok' is distinct from 'true' then
    raise exception 'second and third medicine creation failed';
  end if;
  perform set_config('mjeku_alerts.med2', v_b->'medicine'->>'id', true);
  perform set_config('mjeku_alerts.med3', v_c->'medicine'->>'id', true);
  if public.set_profile_location('pharmacy', v_retired, 42.891, 20.866) is distinct from 'ok'
    or public.approve_verification('pharmacy', v_retired, true, true, public.license_file('pharmacy', v_retired)) is distinct from 'ok' then
    raise exception 'retired pharmacy setup failed';
  end if;
end;
$$;
reset role;
update public.pharmacies set retired_at = now() where id = current_setting('mjeku_alerts.ph_retired')::uuid;
do $$
begin
  if (select verification from public.pharmacies where id = current_setting('mjeku_alerts.ph_pending')::uuid)
    is distinct from 'pending' then raise exception 'the pending pharmacy is not pending'; end if;
end;
$$;

-- E turns the setting on, saves two medicines with the switch on, then turns the setting off again.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000015","role":"authenticated"}';
do $$
declare
  v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
  v_c uuid := current_setting('mjeku_alerts.med3')::uuid;
  v_got jsonb;
begin
  if public.set_medicine_alerts(true, 5, 42.891, 20.866) is distinct from 'ok'
    or public.set_saved_medicine(v_b, true) is distinct from 'ok' or public.set_saved_notify(v_b, true) is distinct from 'ok'
    or public.set_saved_medicine(v_c, true) is distinct from 'ok' or public.set_saved_notify(v_c, true) is distinct from 'ok'
    or public.set_medicine_alerts(false, 5, 42.891, 20.866) is distinct from 'ok' then
    raise exception 'patient E setup failed';
  end if;
  v_got := public.get_medicine_alerts();
  if v_got is distinct from
    '{"enabled": false, "radiusKm": 5, "latitude": 42.891, "longitude": 20.866}'::jsonb then
    raise exception 'turning the setting off did not keep the rest of it: %', v_got;
  end if;
end;
$$;

-- F: the setting is on but no position is stored.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000016","role":"authenticated"}';
do $$
declare v_got jsonb;
begin
  if public.set_medicine_alerts(true, 5, null, null) is distinct from 'ok'
    or public.set_saved_medicine(current_setting('mjeku_alerts.med2')::uuid, true) is distinct from 'ok'
    or public.set_saved_notify(current_setting('mjeku_alerts.med2')::uuid, true) is distinct from 'ok' then
    raise exception 'patient F setup failed';
  end if;
  v_got := public.get_medicine_alerts();
  if v_got is distinct from '{"enabled": true, "radiusKm": 5}'::jsonb then
    raise exception 'patient F has a stored position or is not on: %', v_got;
  end if;
end;
$$;

-- 0 -> 5 with E's setting OFF: E hears nothing. F has no position and is placed at the city centre, where the near
-- pharmacy is, so F does.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
declare
  v_near uuid := current_setting('mjeku_alerts.ph_near')::uuid;
  v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if public.set_stock(v_near, v_b, 0) is distinct from 0 or public.set_stock(v_near, v_b, 5) is distinct from 5 then
    raise exception 'stock 0 -> 5 failed for the second medicine';
  end if;
end;
$$;
reset role;
do $$
declare v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_b) <> 0 then
    raise exception 'a patient with the setting turned off was notified';
  end if;
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000016', v_b, 'Test Alerts Afër') <> 1 then
    raise exception 'a patient with no stored position was not placed at the city centre';
  end if;
end;
$$;

-- E turns the setting on again. 5 -> 6 is more stock, not stock arriving: no alert.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000015","role":"authenticated"}';
do $$
begin
  if public.set_medicine_alerts(true, 5, 42.891, 20.866) is distinct from 'ok' then raise exception 'patient E could not turn on'; end if;
end;
$$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
declare
  v_near uuid := current_setting('mjeku_alerts.ph_near')::uuid;
  v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if public.set_stock(v_near, v_b, 6) is distinct from 6 then raise exception 'stock 5 -> 6 failed'; end if;
end;
$$;
reset role;
do $$
declare v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_b) <> 0 then
    raise exception 'stock going from 5 to 6 sent an alert';
  end if;
end;
$$;

-- Down to 0 and up again with the setting ON: E hears now. F had its alert today and does not hear twice.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
declare
  v_near uuid := current_setting('mjeku_alerts.ph_near')::uuid;
  v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if public.set_stock(v_near, v_b, 0) is distinct from 0 or public.set_stock(v_near, v_b, 5) is distinct from 5 then
    raise exception 'stock 0 -> 5 failed the second time';
  end if;
end;
$$;
reset role;
do $$
declare v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_b, 'Test Alerts Afër') <> 1
    or pg_temp.alerts_for('20000000-0000-4000-8000-000000000016', v_b) <> 1 then
    raise exception 'turning the setting back on did not bring the alert, or the daily limit broke';
  end if;
end;
$$;

-- A pharmacy outside the 5 km of the city centre (9 km away) is not announced to E or F.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000022","role":"authenticated"}';
do $$
declare
  v_far uuid := current_setting('mjeku_alerts.ph_far')::uuid;
  v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if public.set_stock(v_far, v_b, 0) is distinct from 0 or public.set_stock(v_far, v_b, 5) is distinct from 5 then
    raise exception 'far pharmacy stock change failed for the second medicine';
  end if;
end;
$$;
reset role;
do $$
declare v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_b, 'Test Alerts Larg') <> 0
    or pg_temp.alerts_for('20000000-0000-4000-8000-000000000016', v_b, 'Test Alerts Larg') <> 0 then
    raise exception 'a pharmacy outside the radius was announced';
  end if;
end;
$$;

-- An unverified and a retired pharmacy get stock written straight into the table (the migration role, no app
-- function in the way). Both sit at the city centre, so only the verification and the retirement keep them quiet.
do $$
declare v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty, updated_at) values
    (current_setting('mjeku_alerts.ph_pending')::uuid, v_b, 5, now()),
    (current_setting('mjeku_alerts.ph_retired')::uuid, v_b, 5, now());
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_b, 'Test Alerts Pritje') <> 0
    or pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_b, 'Test Alerts Mbyllur') <> 0
    or pg_temp.alerts_for('20000000-0000-4000-8000-000000000016', v_b, 'Test Alerts Pritje') <> 0
    or pg_temp.alerts_for('20000000-0000-4000-8000-000000000016', v_b, 'Test Alerts Mbyllur') <> 0 then
    raise exception 'an unverified or retired pharmacy was announced';
  end if;
end;
$$;

-- Held units: one box is held by a confirmed reservation, so 0 -> 1 leaves nothing free and nobody is told. It is
-- told once there is a free box. (The reservation is written directly; the stock below the held count is what the
-- app functions refuse to do, but a restock racing a confirmation can end up here.)
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
begin
  if public.set_stock(current_setting('mjeku_alerts.ph_near')::uuid, current_setting('mjeku_alerts.med3')::uuid, 0)
    is distinct from 0 then raise exception 'stock row for the third medicine failed'; end if;
end;
$$;
reset role;
do $$
declare
  v_near uuid := current_setting('mjeku_alerts.ph_near')::uuid;
  v_c uuid := current_setting('mjeku_alerts.med3')::uuid;
begin
  insert into public.reservations (code, medicine_id, pharmacy_id, patient_name, for_whom, status, confirmed_at, expires_at)
    values ('4321', v_c, v_near, 'Pacient i testit', 'self', 'confirmed', now(), now() + interval '2 hours');
  update public.pharmacy_stock set qty = 1 where pharmacy_id = v_near and medicine_id = v_c;
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_c) <> 0 then
    raise exception 'a box that is held was announced as available';
  end if;
  update public.pharmacy_stock set qty = 0 where pharmacy_id = v_near and medicine_id = v_c;
  update public.pharmacy_stock set qty = 2 where pharmacy_id = v_near and medicine_id = v_c;
  if pg_temp.alerts_for('20000000-0000-4000-8000-000000000015', v_c) <> 1 then
    raise exception 'a free box was not announced';
  end if;
end;
$$;

-- A doctor and an admin cannot use the patient features: nothing is stored and nothing is read.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000031","role":"authenticated"}';
do $$
declare v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if public.set_medicine_alerts(true, 5, 42.891, 20.866) is distinct from 'not-allowed'
    or public.set_saved_medicine(v_b, true) is distinct from 'not-allowed'
    or public.set_saved_notify(v_b, true) is distinct from 'not-allowed'
    or public.list_saved_medicines() is distinct from '[]'::jsonb
    or public.get_medicine_alerts() is distinct from '{"enabled": false, "radiusKm": 5}'::jsonb then
    raise exception 'a doctor account can use the saved-medicine or alert features';
  end if;
end;
$$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare v_b uuid := current_setting('mjeku_alerts.med2')::uuid;
begin
  if public.set_medicine_alerts(true, 5, null, null) is distinct from 'not-allowed'
    or public.set_saved_medicine(v_b, true) is distinct from 'not-allowed'
    or public.list_saved_medicines() is distinct from '[]'::jsonb then
    raise exception 'an admin account can use the saved-medicine or alert features';
  end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from public.medicine_alert_settings as a
      where a.profile_id in ('20000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000000001'))
    or exists (select 1 from public.saved_medicines as s
      where s.profile_id in ('20000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000000001')) then
    raise exception 'a refused call still stored a row';
  end if;
end;
$$;

-- Row security: a patient reads only their own rows and cannot write the tables directly.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000012","role":"authenticated"}';
do $$
begin
  if (select count(*) from public.saved_medicines) <> 1
    or (select count(*) from public.saved_medicines where profile_id <> '20000000-0000-4000-8000-000000000012') <> 0
    or (select count(*) from public.medicine_alert_settings) <> 0
    or public.get_medicine_alerts() is distinct from '{"enabled": false, "radiusKm": 5}'::jsonb
    or public.list_saved_medicines() is distinct from jsonb_build_array(jsonb_build_object(
      'medId', current_setting('mjeku_alerts.med'), 'notify', true,
      'savedAt', (public.list_saved_medicines()->0->>'savedAt')::bigint)) then
    raise exception 'patient B can see another patient''s saved or alert rows';
  end if;
  if public.list_notifications('20000000-0000-4000-8000-000000000011') is distinct from '[]'::jsonb
    or public.get_unread_count('20000000-0000-4000-8000-000000000011') <> 0 then
    raise exception 'patient B can read patient A''s notifications';
  end if;
  begin
    insert into public.medicine_alert_settings (profile_id, enabled) values ('20000000-0000-4000-8000-000000000012', true);
    raise exception 'direct insert into medicine_alert_settings succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.medicine_alert_settings set enabled = true;
    raise exception 'direct update of medicine_alert_settings succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.medicine_alert_settings;
    raise exception 'direct delete from medicine_alert_settings succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.saved_medicines (profile_id, medicine_id)
      values ('20000000-0000-4000-8000-000000000011', current_setting('mjeku_alerts.med')::uuid);
    raise exception 'direct insert into saved_medicines succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.saved_medicines set notify = false;
    raise exception 'direct update of saved_medicines succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.saved_medicines;
    raise exception 'direct delete from saved_medicines succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- A pharmacy sees none of it and cannot use the patient functions.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
begin
  if (select count(*) from public.saved_medicines) <> 0 or (select count(*) from public.medicine_alert_settings) <> 0
    or public.list_saved_medicines() is distinct from '[]'::jsonb
    or public.get_medicine_alerts() is distinct from '{"enabled": false, "radiusKm": 5}'::jsonb
    or public.set_medicine_alerts(true, 5, 42.891, 20.866) is distinct from 'not-allowed'
    or public.set_saved_medicine(current_setting('mjeku_alerts.med')::uuid, true) is distinct from 'not-allowed' then
    raise exception 'a pharmacy account can see or change saved medicines or alert settings';
  end if;
end;
$$;

-- A guest has no access at all, and nobody can call the trigger function.
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  begin
    perform count(*) from public.saved_medicines;
    raise exception 'guest read saved_medicines';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.medicine_alert_settings;
    raise exception 'guest read medicine_alert_settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_medicine_alerts();
    raise exception 'guest called get_medicine_alerts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_medicine_alerts(true, 5, null, null);
    raise exception 'guest called set_medicine_alerts';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('anon', 'app_private.notify_stock_arrival()', 'execute')
    or has_function_privilege('authenticated', 'app_private.notify_stock_arrival()', 'execute') then
    raise exception 'the stock trigger function can be executed by app roles';
  end if;
end;
$$;

-- Deleting the account removes the saved medicines, the setting and the alert notifications.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.delete_my_account() is distinct from 'ok' then raise exception 'patient deletion failed'; end if;
end;
$$;
reset role;
do $$
declare v_patient constant uuid := '20000000-0000-4000-8000-000000000011';
begin
  if exists (select 1 from public.saved_medicines as s where s.profile_id = v_patient)
    or exists (select 1 from public.medicine_alert_settings as a where a.profile_id = v_patient)
    or exists (select 1 from public.notifications as n where n.recipient_id = v_patient or n.subject_patient_id = v_patient) then
    raise exception 'account deletion left saved medicines, alert settings or alert notifications behind';
  end if;
end;
$$;

rollback;
