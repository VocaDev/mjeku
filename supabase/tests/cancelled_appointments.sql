-- A cancelled appointment stays in the patient's list with who and why. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('76000000-0000-4000-8000-000000000001', 'cnc-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('76000000-0000-4000-8000-000000000002', 'cnc-patient@example.invalid', '{"name":"Pacient Prove"}'),
  ('76000000-0000-4000-8000-000000000003', 'cnc-other@example.invalid', '{"name":"Pacient Tjeter"}'),
  ('76000000-0000-4000-8000-000000000012', 'cnc-doctor@example.invalid',
    '{"account_type":"doctor","name":"Dr. Anuluar","specialty":"Kardiologji","clinic":"Klinika","address":"Rruga 2","phone":"2","licenseNumber":"CN-2","licenseFile":"b.pdf"}');
update public.profiles set role = 'admin' where id = '76000000-0000-4000-8000-000000000001';
update public.doctors set location_confirmed = true where owner_id = '76000000-0000-4000-8000-000000000012';
-- An approval needs a licence file; this fixture has none in Storage.
update public.provider_licenses set object_path = 'prove/' || file_name where number = 'CN-2';

create temp table ids (key text primary key, id uuid) on commit drop;
insert into ids select 'doc', id from public.doctors where owner_id = '76000000-0000-4000-8000-000000000012';
with made as (
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, status)
  select (select id from ids where key = 'doc'), '76000000-0000-4000-8000-000000000002', 'Pacient Prove',
    now() + n * interval '1 day', now() + n * interval '1 day' + interval '30 minutes', 30,
    case when n = 9 then 'cancelled' else 'booked' end::public.appointment_status
  from unnest(array[2, 3, 4, 5, 9]) as n
  returning id, starts_at
)
insert into ids select 'app' || round(extract(epoch from starts_at - now()) / 86400), id from made;
grant select on ids to authenticated;

create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.act_as(p_user text) returns void language sql volatile as $$
  select set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-0000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.row_of(p_key text) returns jsonb language sql volatile as $$
  select line from jsonb_array_elements(public.list_patient_appointments()) as line where line->>'id' = pg_temp.id_of(p_key)::text
$$;
grant execute on function pg_temp.id_of(text), pg_temp.act_as(text), pg_temp.row_of(text) to authenticated;

set local role authenticated;

-- Only an approved profile can be suspended further down.
select pg_temp.act_as('01');
do $$
begin
  if public.approve_verification('doctor', pg_temp.id_of('doc'), true, true, public.license_file('doctor', pg_temp.id_of('doc'))) is distinct from 'ok' then
    raise exception 'fixture: approve';
  end if;
end;
$$;

select pg_temp.act_as('02');
do $$
begin
  if public.cancel_appointment(pg_temp.id_of('app2')) is distinct from 'ok' then raise exception 'the patient could not cancel'; end if;
end;
$$;
select pg_temp.act_as('12');
do $$
begin
  if public.cancel_appointment_by_doctor(pg_temp.id_of('app3'), '  Mungoj për urgjencë ') is distinct from 'ok' then
    raise exception 'the doctor could not cancel';
  end if;
  if public.list_doctor_appointments(pg_temp.id_of('doc'), 0, 9999999999999) @? '$[*] ? (@.status == "cancelled")' then
    raise exception 'a cancelled appointment is in the day of the doctor';
  end if;
end;
$$;
select pg_temp.act_as('01');
do $$
begin
  if public.suspend_provider('doctor', pg_temp.id_of('doc'), 'Licenca ka skaduar') is distinct from 'ok' then
    raise exception 'fixture: suspend';
  end if;
end;
$$;

select pg_temp.act_as('02');
do $$
declare
  v_row jsonb;
begin
  if jsonb_array_length(public.list_patient_appointments()) <> 5 then raise exception 'the list is not complete'; end if;
  v_row := pg_temp.row_of('app2');
  if v_row->>'status' <> 'cancelled' or v_row->>'cancelledBy' is distinct from 'patient' or v_row ? 'cancelReason' then
    raise exception 'cancelled by the patient: %', v_row;
  end if;
  v_row := pg_temp.row_of('app3');
  if v_row->>'cancelledBy' is distinct from 'doctor' or v_row->>'cancelReason' is distinct from 'Mungoj për urgjencë'
    or v_row->'doctor'->>'name' is distinct from 'Dr. Anuluar' then
    raise exception 'cancelled by the doctor: %', v_row;
  end if;
  -- The admin's reason is not for patients.
  v_row := pg_temp.row_of('app4');
  if v_row->>'cancelledBy' is distinct from 'profile' or v_row ? 'cancelReason' then
    raise exception 'cancelled with the profile: %', v_row;
  end if;
  -- From before: nobody knows who it was.
  v_row := pg_temp.row_of('app9');
  if v_row->>'status' <> 'cancelled' or v_row ? 'cancelledBy' then raise exception 'cancelled before: %', v_row; end if;
end;
$$;
select pg_temp.act_as('03');
do $$
begin
  if public.list_patient_appointments() <> '[]'::jsonb then raise exception 'somebody else sees the appointments'; end if;
end;
$$;

-- The reason goes with the patient's account.
reset role;
update public.appointments set patient_id = null where id = pg_temp.id_of('app3');
do $$
begin
  if (select cancel_reason from public.appointments where id = pg_temp.id_of('app3')) <> '' then
    raise exception 'the reason stayed without its patient';
  end if;
end;
$$;

rollback;
