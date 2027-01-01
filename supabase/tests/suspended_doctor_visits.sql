-- A suspended doctor does not read who came and why, until the profile is restored. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7a000000-0000-4000-8000-000000000001', 'sv-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('7a000000-0000-4000-8000-000000000002', 'sv-doc@example.invalid', '{"account_type":"doctor","name":"Dr. SV","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"SV-1","licenseFile":"a.pdf"}'),
  ('7a000000-0000-4000-8000-000000000003', 'sv-other@example.invalid', '{"account_type":"doctor","name":"Dr. SV Tjeter","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"SV-2","licenseFile":"b.pdf"}'),
  ('7a000000-0000-4000-8000-000000000004', 'sv-p@example.invalid', '{"name":"Pacient Prove"}');
update public.profiles set role = 'admin' where id = '7a000000-0000-4000-8000-000000000001';
update public.doctors set verification = 'verified', location_confirmed = true where name like 'Dr. SV%';
update public.provider_licenses set decided_at = now(), decided_by = '7a000000-0000-4000-8000-000000000001',
  registry_checked = true, address_checked = true where number in ('SV-1', 'SV-2');
insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, reason, status)
  select d.id, '7a000000-0000-4000-8000-000000000004', 'Pacient Prove', now() - days * interval '1 day',
    now() - days * interval '1 day' + interval '30 minutes', 30, 'Dhimbje koke', 'done'
  from public.doctors as d, unnest(array[20, 10]) as days where d.name = 'Dr. SV';
select set_config('t.doc', (select id::text from public.doctors where name = 'Dr. SV'), true),
  set_config('t.last', (select id::text from public.appointments where reason = 'Dhimbje koke' order by starts_at desc limit 1), true);

create function pg_temp.act(p_user int) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"7a000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}', true)
$$;
-- How many visits the signed-in person reads: in the calendar, and the earlier ones of the same patient.
create function pg_temp.reads() returns text language sql as $$
  select jsonb_array_length(public.list_doctor_appointments(current_setting('t.doc')::uuid, 0, 4102444800000)) || ' '
    || jsonb_array_length(public.list_earlier_visits(current_setting('t.last')::uuid))
$$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
do $$
begin
  perform pg_temp.act(2);
  if pg_temp.reads() <> '2 1' then raise exception 'an approved doctor reads %', pg_temp.reads(); end if;
  perform pg_temp.act(3);
  if pg_temp.reads() <> '0 0' then raise exception 'another doctor reads %', pg_temp.reads(); end if;

  perform pg_temp.act(1);
  if public.suspend_provider('doctor', current_setting('t.doc')::uuid, 'Licenca skadoi') <> 'ok' then raise exception 'fixture: suspend'; end if;
  perform pg_temp.act(2);
  if pg_temp.reads() <> '0 0' then raise exception 'a suspended doctor reads %', pg_temp.reads(); end if;
  -- The doctor's own things stay: the profile with the reason, and the hours.
  if public.get_doctor(current_setting('t.doc')::uuid)->'license'->>'note' is distinct from 'Licenca skadoi'
    or public.get_working_hours(current_setting('t.doc')::uuid) is null then raise exception 'the doctor lost the own profile'; end if;
  -- The patient still has the visits.
  perform pg_temp.act(4);
  if jsonb_array_length(public.list_patient_appointments()) <> 2 then raise exception 'the patient lost the visits'; end if;

  perform pg_temp.act(1);
  if public.restore_provider('doctor', current_setting('t.doc')::uuid) <> 'ok' then raise exception 'fixture: restore'; end if;
  perform pg_temp.act(2);
  if pg_temp.reads() <> '2 1' then raise exception 'a restored doctor reads %', pg_temp.reads(); end if;
end;
$$;

rollback;
