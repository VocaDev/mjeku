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
    or public.approve_verification('pharmacy', v_near, true, true) is distinct from 'ok'
    or public.approve_verification('pharmacy', v_far, true, true) is distinct from 'ok' then
    raise exception 'pharmacy setup failed';
  end if;
end;
$$;

-- Patient A: the setting starts off, bad input is refused, and a valid one is stored rounded to 3 decimals.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
declare v_med uuid := current_setting('mjeku_alerts.med')::uuid;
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
  if public.set_medicine_alerts(true, 5, 42.89149, 20.86649) is distinct from 'ok'
    or public.get_medicine_alerts() is distinct from
      '{"enabled": true, "radiusKm": 5, "latitude": 42.891, "longitude": 20.866}'::jsonb then
    raise exception 'the alert setting was not stored rounded';
  end if;
  if public.set_saved_notify(v_med, true) is distinct from 'not-allowed' then
    raise exception 'the switch of a medicine that is not saved was accepted';
  end if;
  if public.set_saved_medicine(v_med, true) is distinct from 'ok'
    or public.set_saved_notify(v_med, true) is distinct from 'ok'
    or public.set_saved_medicine('20000000-0000-4000-8000-0000000000ff', true) is distinct from 'not-allowed'
    or public.list_saved_medicines()->0->>'medId' is distinct from v_med::text
    or public.list_saved_medicines()->0->>'notify' is distinct from 'true' then
    raise exception 'saving a medicine failed';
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
