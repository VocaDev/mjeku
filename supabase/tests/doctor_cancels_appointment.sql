-- The doctor cancels an upcoming appointment, and the patient receives the reason (#27).
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('40000000-0000-4000-8000-000000000001', 'anul-a@example.invalid', '{"account_type":"doctor","name":"Dr. Anul A","specialty":"Mjeke familjare","clinic":"Klinika A","address":"Rruga 1","phone":"1","licenseNumber":"T-A","licenseFile":"a.pdf"}'),
  ('40000000-0000-4000-8000-000000000002', 'anul-b@example.invalid', '{"account_type":"doctor","name":"Dr. Anul B","specialty":"Mjeke familjare","clinic":"Klinika B","address":"Rruga 2","phone":"2","licenseNumber":"T-B","licenseFile":"b.pdf"}'),
  ('40000000-0000-4000-8000-000000000003', 'anul-f@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"Anul Barnatorja","address":"Rruga 3","phone":"3","licenseNumber":"T-F","licenseFile":"f.pdf"}'),
  ('40000000-0000-4000-8000-000000000004', 'anul-p@example.invalid', '{"name":"Pacient Prove"}'),
  ('40000000-0000-4000-8000-000000000005', 'anul-q@example.invalid', '{"name":"Pacient Tjeter"}');
update public.doctors set verification = 'verified', location_confirmed = true where name like 'Dr. Anul%';
update public.pharmacies set verification = 'verified', location_confirmed = true where name = 'Anul Barnatorja';

create temp table ids (key text primary key, id uuid, slot bigint) on commit drop;
insert into ids select right(name, 1), id from public.doctors where name like 'Dr. Anul%';

-- Open every day, so there is a free slot in two days whatever day the test runs.
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select i.id, d, 540, 960 from ids as i, generate_series(0, 6) as d
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;
insert into ids select 'slot', null, app_private.ms(min(s.slot_start))
  from app_private.free_slots((select id from ids where key = 'A'),
    (clock_timestamp() at time zone 'Europe/Belgrade')::date + 2, clock_timestamp()) as s;

-- Appointments that can no longer be cancelled: one per finished status, and a booked one that has begun.
with old as (
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, status)
  select (select id from ids where key = 'A'), '40000000-0000-4000-8000-000000000004', 'Pacient Prove',
    t.at, t.at + interval '30 minutes', 30, t.status
  from (values
    (now() + interval '10 days', 'arrived'::public.appointment_status),
    (now() + interval '11 days', 'done'), (now() + interval '12 days', 'noshow'),
    (now() + interval '13 days', 'cancelled'), (now() - interval '5 minutes', 'booked')) as t(at, status)
  returning id, status
)
insert into ids select 'old-' || status, id from old;
-- One whose patient has deleted the account.
with gone as (
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes)
  select id, null, 'Pacient', now() + interval '14 days', now() + interval '14 days 30 minutes', 30 from ids where key = 'A'
  returning id
)
insert into ids select 'gone', id from gone;

grant select, insert on ids to authenticated;
create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.slot() returns bigint language sql stable as $$ select slot from ids where key = 'slot' $$;
create function pg_temp.slot_is_free() returns boolean language sql stable as $$
  select exists (select 1 from app_private.free_slots(pg_temp.id_of('A'),
    (app_private.from_ms(pg_temp.slot()) at time zone 'Europe/Belgrade')::date, clock_timestamp()) as s
    where app_private.ms(s.slot_start) = pg_temp.slot())
$$;
grant execute on function pg_temp.id_of(text), pg_temp.slot() to authenticated;

do $$
begin
  if pg_temp.slot() is null or not pg_temp.slot_is_free() then raise exception 'fixture: no free slot'; end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-4000-8000-000000000004","role":"authenticated"}';
do $$
declare
  v_booked jsonb := public.book_appointment(pg_temp.id_of('A'), pg_temp.slot(), 'Kontroll');
begin
  if v_booked->>'ok' is distinct from 'true' then raise exception 'fixture: booking failed: %', v_booked; end if;
  insert into ids values ('app', (v_booked->'appointment'->>'id')::uuid);
  -- The patient has cancel_appointment, not this function.
  if public.cancel_appointment_by_doctor(pg_temp.id_of('app'), 'Arsye') is distinct from 'not-allowed' then
    raise exception 'the patient cancelled as a doctor';
  end if;
end;
$$;

-- Another patient, the other doctor and a pharmacy.
do $$
declare
  v_who text;
begin
  foreach v_who in array array['5', '2', '3'] loop
    perform set_config('request.jwt.claims',
      '{"sub":"40000000-0000-4000-8000-00000000000' || v_who || '","role":"authenticated"}', true);
    if public.cancel_appointment_by_doctor(pg_temp.id_of('app'), 'Arsye') is distinct from 'not-allowed' then
      raise exception 'account % cancelled an appointment of doctor A', v_who;
    end if;
  end loop;
end;
$$;

set local request.jwt.claims = '{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare
  v_key text;
  v_reason text;
begin
  foreach v_key in array array['old-arrived', 'old-done', 'old-noshow', 'old-cancelled', 'old-booked'] loop
    if pg_temp.id_of(v_key) is null
      or public.cancel_appointment_by_doctor(pg_temp.id_of(v_key), 'Arsye') is distinct from 'not-allowed' then
      raise exception 'appointment % was cancelled', v_key;
    end if;
  end loop;

  -- The reason is required and at most 120 characters.
  foreach v_reason in array array[null, '', '   ', repeat('a', 121)] loop
    begin
      perform public.cancel_appointment_by_doctor(pg_temp.id_of('app'), v_reason);
      raise exception 'accepted an invalid reason' using errcode = 'P0002';
    exception when invalid_parameter_value then null;
    end;
  end loop;
end;
$$;

reset role;
do $$
begin
  if (select status from public.appointments where id = pg_temp.id_of('app')) <> 'booked'
    or pg_temp.slot_is_free()
    or exists (select 1 from public.notifications where title = 'Mjeku e anuloi terminin') then
    raise exception 'a refused cancellation changed something';
  end if;
end;
$$;

set local role authenticated;
do $$
begin
  if public.cancel_appointment_by_doctor(pg_temp.id_of('app'), '  Urgjence ne spital ') is distinct from 'ok' then
    raise exception 'the doctor could not cancel an upcoming appointment';
  end if;
  if public.cancel_appointment_by_doctor(pg_temp.id_of('app'), 'Perseri') is distinct from 'not-allowed' then
    raise exception 'the appointment was cancelled twice';
  end if;
  if public.cancel_appointment_by_doctor(pg_temp.id_of('gone'), 'Arsye') is distinct from 'ok' then
    raise exception 'an appointment without an account could not be cancelled';
  end if;
end;
$$;

reset role;
do $$
declare
  v_n public.notifications;
begin
  if (select status from public.appointments where id = pg_temp.id_of('app')) <> 'cancelled' or not pg_temp.slot_is_free() then
    raise exception 'the slot was not released';
  end if;
  -- Exactly one notification, for the patient, with the time, the reason and the way to another slot.
  select * into strict v_n from public.notifications where title = 'Mjeku e anuloi terminin';
  if v_n.recipient_id <> '40000000-0000-4000-8000-000000000004'
    or v_n.body <> 'Dr. Anul A, ' || app_private.appointment_when(app_private.from_ms(pg_temp.slot())) || '. Arsyeja: Urgjence ne spital'
    or v_n.route <> '/patient/doctor/' || pg_temp.id_of('A') then
    raise exception 'wrong notification: %', to_jsonb(v_n);
  end if;
end;
$$;

-- The released slot can be booked by somebody else.
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-4000-8000-000000000005","role":"authenticated"}';
do $$
begin
  if public.book_appointment(pg_temp.id_of('A'), pg_temp.slot(), '')->>'ok' is distinct from 'true' then
    raise exception 'the released slot could not be booked again';
  end if;
end;
$$;

-- A guest cannot call it at all.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  perform public.cancel_appointment_by_doctor('40000000-0000-4000-8000-000000000001', 'Arsye');
  raise exception 'a guest called the function' using errcode = 'P0002';
exception when insufficient_privilege then null;
end;
$$;

rollback;
