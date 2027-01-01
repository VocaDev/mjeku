-- The admin suspends a verified pharmacy or doctor and restores them. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('50000000-0000-4000-8000-000000000001', 'pez-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('50000000-0000-4000-8000-000000000002', 'pez-d@example.invalid', '{"account_type":"doctor","name":"Dr. Pez","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"T-D","licenseFile":"d.pdf"}'),
  ('50000000-0000-4000-8000-000000000003', 'pez-f@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"Pez Barnatorja","address":"Rruga 2","phone":"2","licenseNumber":"T-F","licenseFile":"f.pdf"}'),
  ('50000000-0000-4000-8000-000000000004', 'pez-p@example.invalid', '{"name":"Pacient Prove"}'),
  ('50000000-0000-4000-8000-000000000005', 'pez-w@example.invalid', '{"account_type":"doctor","name":"Dr. Pez Pending","specialty":"Pediatre","clinic":"Klinika 2","address":"Rruga 3","phone":"3","licenseNumber":"T-W","licenseFile":"w.pdf"}');
update public.profiles set role = 'admin' where id = '50000000-0000-4000-8000-000000000001';

create temp table ids (key text primary key, id uuid, slot bigint) on commit drop;
insert into ids select case name when 'Dr. Pez' then 'doc' else 'waiting' end, id from public.doctors where name like 'Dr. Pez%';
insert into ids select 'ph', id from public.pharmacies where name = 'Pez Barnatorja';
with m as (
  insert into public.medicines (name, strength, form, rx) values ('Pezbar A', '1 mg', 'tableta', false), ('Pezbar B', '2 mg', 'tableta', false)
  returning id, name
)
insert into ids select 'med-' || right(name, 1), id from m;
-- Open at any hour: the suspension takes it off duty, and it has to take a reservation after it is restored.
update public.pharmacies set location_confirmed = true, on_duty = true, hours = '24 orë' where id = (select id from ids where key = 'ph');
update public.doctors set location_confirmed = true where id = (select id from ids where key = 'doc');
-- An approval needs a licence file; these fixtures have none in Storage.
update public.provider_licenses set object_path = 'prove/' || file_name where object_path is null;
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select i.id, d, 540, 960 from ids as i, generate_series(0, 6) as d where i.key = 'doc'
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;
insert into ids select 'slot', null, app_private.ms(min(s.slot_start))
  from app_private.free_slots((select id from ids where key = 'doc'),
    (clock_timestamp() at time zone 'Europe/Belgrade')::date + 2, clock_timestamp()) as s;

grant select, insert on ids to authenticated;
create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.slot() returns bigint language sql stable as $$ select slot from ids where key = 'slot' $$;
grant execute on function pg_temp.id_of(text), pg_temp.slot() to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.approve_verification('pharmacy', pg_temp.id_of('ph'), true, true, public.license_file('pharmacy', pg_temp.id_of('ph'))) is distinct from 'ok'
    or public.approve_verification('doctor', pg_temp.id_of('doc'), true, true, public.license_file('doctor', pg_temp.id_of('doc'))) is distinct from 'ok' then
    raise exception 'fixture: approval failed';
  end if;
end;
$$;

-- One pending and one confirmed reservation, one upcoming appointment.
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated"}';
do $$
declare
  v_booked jsonb := public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot(), 'Kontroll');
begin
  if v_booked->>'ok' is distinct from 'true' then raise exception 'fixture: booking failed: %', v_booked; end if;
  insert into ids values ('app', (v_booked->'appointment'->>'id')::uuid),
    ('res-A', (public.reserve(pg_temp.id_of('med-A'), pg_temp.id_of('ph'), 'self')->>'id')::uuid),
    ('res-B', (public.reserve(pg_temp.id_of('med-B'), pg_temp.id_of('ph'), 'self')->>'id')::uuid);
  if public.suspend_provider('doctor', pg_temp.id_of('doc'), 'Arsye') is distinct from 'not-allowed' then
    raise exception 'a patient suspended a doctor';
  end if;
end;
$$;

reset role;
-- A visit that is over, and an upcoming one whose patient deleted the account.
with old as (
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, status) values
    (pg_temp.id_of('doc'), '50000000-0000-4000-8000-000000000004', 'Pacient Prove', now() - interval '3 days', now() - interval '3 days' + interval '30 minutes', 30, 'done'),
    (pg_temp.id_of('doc'), null, 'Pacient', now() + interval '14 days', now() + interval '14 days 30 minutes', 30, 'booked')
  returning id, status
)
insert into ids select 'old-' || status, id from old;

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$
begin
  perform public.set_stock(pg_temp.id_of('ph'), pg_temp.id_of('med-A'), 1);
  if public.confirm_reservation(pg_temp.id_of('res-A')) is distinct from 'ok' then raise exception 'fixture: confirm failed'; end if;
  if public.suspend_provider('pharmacy', pg_temp.id_of('ph'), 'Arsye') is distinct from 'not-allowed'
    or public.restore_provider('pharmacy', pg_temp.id_of('ph')) is distinct from 'not-allowed' then
    raise exception 'a pharmacy used the admin functions';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.suspend_provider('doctor', pg_temp.id_of('doc'), '  ') is distinct from 'not-allowed'
    or public.suspend_provider('doctor', pg_temp.id_of('doc'), null) is distinct from 'not-allowed'
    or public.suspend_provider('doctor', pg_temp.id_of('doc'), repeat('a', 501)) is distinct from 'not-allowed' then
    raise exception 'suspended without a valid reason';
  end if;
  if public.suspend_provider('doctor', pg_temp.id_of('waiting'), 'Arsye') is distinct from 'not-allowed'
    or public.restore_provider('doctor', pg_temp.id_of('waiting')) is distinct from 'not-allowed'
    or public.restore_provider('doctor', pg_temp.id_of('doc')) is distinct from 'not-allowed' then
    raise exception 'a profile in the wrong state was suspended or restored';
  end if;
  if public.suspend_provider('doctor', pg_temp.id_of('ph'), 'Arsye') is distinct from 'not-allowed' then
    raise exception 'the kind did not have to match';
  end if;
  if public.suspend_provider('doctor', pg_temp.id_of('doc'), ' Licenca skadoi ') is distinct from 'ok'
    or public.suspend_provider('pharmacy', pg_temp.id_of('ph'), 'Ankesa') is distinct from 'ok' then
    raise exception 'suspending failed';
  end if;
  if public.suspend_provider('doctor', pg_temp.id_of('doc'), 'Përsëri') is distinct from 'not-allowed'
    or public.suspend_provider('pharmacy', pg_temp.id_of('ph'), 'Përsëri') is distinct from 'not-allowed' then
    raise exception 'suspended twice';
  end if;
  if public.get_verification('doctor', pg_temp.id_of('doc'))->>'status' is distinct from 'suspended'
    or public.get_verification('doctor', pg_temp.id_of('doc'))->>'note' is distinct from 'Licenca skadoi'
    or jsonb_array_length(public.list_verifications('suspended')) < 2 then
    raise exception 'the admin does not see the suspension';
  end if;
  if public.approve_verification('doctor', pg_temp.id_of('doc'), true, true) is distinct from 'not-allowed' then
    raise exception 'a suspended profile was approved as if new';
  end if;
end;
$$;

-- The patient finds, reserves and books nothing there.
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated"}';
do $$
begin
  if public.get_doctor(pg_temp.id_of('doc')) is not null or public.get_pharmacy(pg_temp.id_of('ph')) is not null
    or public.list_doctors() @> jsonb_build_array(jsonb_build_object('id', pg_temp.id_of('doc')))
    or public.list_on_duty_pharmacies() @> jsonb_build_array(jsonb_build_object('id', pg_temp.id_of('ph'))) then
    raise exception 'a suspended profile is still public';
  end if;
  if public.reserve(pg_temp.id_of('med-A'), pg_temp.id_of('ph'), 'self') is not null
    or public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot(), '')->>'ok' is distinct from 'false' then
    raise exception 'a suspended profile still takes patients';
  end if;
end;
$$;

-- The owner sees the reason, and cannot lift the suspension.
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
begin
  if public.get_doctor(pg_temp.id_of('doc'))->>'verification' is distinct from 'suspended'
    or public.get_doctor(pg_temp.id_of('doc'))->'license'->>'note' is distinct from 'Licenca skadoi' then
    raise exception 'the doctor does not see the suspension';
  end if;
  if public.restore_provider('doctor', pg_temp.id_of('doc')) is distinct from 'not-allowed' then
    raise exception 'the doctor lifted the suspension';
  end if;
end;
$$;

reset role;
do $$
declare
  v_patient constant uuid := '50000000-0000-4000-8000-000000000004';
begin
  if (select count(*) from public.reservations where pharmacy_id = pg_temp.id_of('ph') and status = 'cancelled') <> 2 then
    raise exception 'open reservations were not cancelled';
  end if;
  if (select status from public.appointments where id = pg_temp.id_of('app')) <> 'cancelled'
    or (select status from public.appointments where id = pg_temp.id_of('old-booked')) <> 'cancelled'
    or (select status from public.appointments where id = pg_temp.id_of('old-done')) <> 'done' then
    raise exception 'the wrong appointments were cancelled';
  end if;
  if (select count(*) from public.notifications where recipient_id = v_patient and title = 'Rezervimi u anulua') <> 2
    or (select count(*) from public.notifications where recipient_id = v_patient and title = 'Termini u anulua') <> 1 then
    raise exception 'the patient was not told exactly once each';
  end if;
  if exists (select 1 from public.notifications where recipient_id = v_patient and body ~* 'pezull|skadoi|ankesa') then
    raise exception 'the patient was told the reason';
  end if;
  if not exists (select 1 from public.notifications where recipient_id = pg_temp.id_of('doc')
      and title = 'Profili u pezullua' and body = 'Arsyeja: Licenca skadoi') then
    raise exception 'the doctor was not told';
  end if;
  if (select on_duty from public.pharmacies where id = pg_temp.id_of('ph')) then raise exception 'still on duty'; end if;
  if (select details->>'reason' from public.audit_logs where action = 'suspend-provider' and entity_id = pg_temp.id_of('doc'))
      is distinct from 'Licenca skadoi' then
    raise exception 'the suspension is not in the audit log';
  end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.restore_provider('doctor', pg_temp.id_of('doc')) is distinct from 'ok'
    or public.restore_provider('pharmacy', pg_temp.id_of('ph')) is distinct from 'ok' then
    raise exception 'restoring failed';
  end if;
  if public.get_verification('doctor', pg_temp.id_of('doc'))->>'status' is distinct from 'verified'
    or public.get_verification('doctor', pg_temp.id_of('doc')) ? 'note' then
    raise exception 'the old reason stayed after restoring';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated"}';
do $$
begin
  if public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot(), '')->>'ok' is distinct from 'true'
    or public.reserve(pg_temp.id_of('med-A'), pg_temp.id_of('ph'), 'self') is null then
    raise exception 'a restored profile does not take patients';
  end if;
end;
$$;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  perform public.suspend_provider('doctor', pg_temp.id_of('doc'), 'Arsye');
  raise exception 'a guest reached suspend_provider';
exception when insufficient_privilege then null;
end;
$$;

rollback;
