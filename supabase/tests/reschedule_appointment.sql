-- The patient moves an appointment to another free slot and never loses the old one (#26).
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('50000000-0000-4000-8000-000000000001', 'zhv-a@example.invalid', '{"account_type":"doctor","name":"Dr. Zhv A","specialty":"Mjeke familjare","clinic":"Klinika A","address":"Rruga 1","phone":"1","licenseNumber":"T-A","licenseFile":"a.pdf"}'),
  ('50000000-0000-4000-8000-000000000002', 'zhv-f@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"Zhv Barnatorja","address":"Rruga 3","phone":"3","licenseNumber":"T-F","licenseFile":"f.pdf"}'),
  ('50000000-0000-4000-8000-000000000003', 'zhv-p@example.invalid', '{"name":"Pacient Prove"}'),
  ('50000000-0000-4000-8000-000000000004', 'zhv-q@example.invalid', '{"name":"Pacient Tjeter"}');
update public.doctors set verification = 'verified', location_confirmed = true, slot_minutes = 30 where name = 'Dr. Zhv A';
update public.pharmacies set verification = 'verified', location_confirmed = true where name = 'Zhv Barnatorja';

create temp table ids (key text primary key, id uuid, slot bigint) on commit drop;
insert into ids select 'doc', id from public.doctors where name = 'Dr. Zhv A';
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select i.id, d, 540, 960 from ids as i, generate_series(0, 6) as d
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;
-- Three slots in two days, and one that time off covers.
insert into ids select 's' || row_number() over (order by s.slot_start), null, app_private.ms(s.slot_start)
  from app_private.free_slots((select id from ids where key = 'doc'),
    (clock_timestamp() at time zone 'Europe/Belgrade')::date + 2, clock_timestamp()) as s order by s.slot_start limit 4;
insert into public.doctor_time_off (doctor_id, starts_at, ends_at)
  select d.id, app_private.from_ms(s.slot), app_private.from_ms(s.slot) + interval '30 minutes'
  from ids as d, ids as s where d.key = 'doc' and s.key = 's4';

-- Rows that can no longer move: finished, cancelled, and booked ones that start in under two hours.
with old as (
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, status)
  select (select id from ids where key = 'doc'), '50000000-0000-4000-8000-000000000003', 'Pacient Prove',
    t.at, t.at + interval '30 minutes', 30, t.status
  from (values
    (now() + interval '10 days', 'arrived'::public.appointment_status), (now() + interval '11 days', 'done'),
    (now() + interval '12 days', 'noshow'), (now() + interval '13 days', 'cancelled'),
    (now() + interval '119 minutes', 'booked')) as t(at, status)
  returning id, status
)
insert into ids select 'old-' || status, id from old;

grant select, insert on ids to authenticated;
create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.slot(p_key text) returns bigint language sql stable as 'select slot from ids where key = p_key';
create function pg_temp.reason(p_key text, p_slot bigint) returns text language sql volatile as
  $$ select public.reschedule_appointment(pg_temp.id_of(p_key), p_slot)->>'reason' $$;
grant execute on function pg_temp.id_of(text), pg_temp.slot(text), pg_temp.reason(text, bigint) to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated"}';
insert into ids select 'app', (public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot('s1'), 'Kontroll')->'appointment'->>'id')::uuid;
set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated"}';
insert into ids select 'other', (public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot('s2'), '')->'appointment'->>'id')::uuid;

-- Another patient, the doctor and a pharmacy cannot move it.
do $$
declare
  v_who text;
begin
  if pg_temp.id_of('app') is null or pg_temp.id_of('other') is null or pg_temp.slot('s4') is null then
    raise exception 'fixture: appointments or slots are missing';
  end if;
  foreach v_who in array array['4', '1', '2'] loop
    perform set_config('request.jwt.claims',
      '{"sub":"50000000-0000-4000-8000-00000000000' || v_who || '","role":"authenticated"}', true);
    if pg_temp.reason('app', pg_temp.slot('s3')) is distinct from 'not-allowed' then
      raise exception 'account % moved the appointment of another patient', v_who;
    end if;
  end loop;
end;
$$;

set local request.jwt.claims = '{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$
declare
  v_key text;
  v_slot bigint;
begin
  foreach v_key in array array['old-arrived', 'old-done', 'old-noshow', 'old-cancelled', 'old-booked'] loop
    if pg_temp.id_of(v_key) is null or pg_temp.reason(v_key, pg_temp.slot('s3')) is distinct from 'not-allowed' then
      raise exception 'appointment % was moved', v_key;
    end if;
  end loop;
  -- Taken, in time off, outside the hours (08:30), between two slots, in the past, and missing.
  foreach v_slot in array array[pg_temp.slot('s2'), pg_temp.slot('s4'), pg_temp.slot('s1') - 1800000,
    pg_temp.slot('s3') + 60000, pg_temp.slot('s3') - 7 * 86400000::bigint, null] loop
    if pg_temp.reason('app', v_slot) is distinct from 'slot-taken' then
      raise exception 'the appointment moved to a slot that is not free: %', v_slot;
    end if;
  end loop;
end;
$$;

reset role;
do $$
begin
  if not exists (select 1 from public.appointments as a where a.id = pg_temp.id_of('app') and a.status = 'booked'
      and app_private.ms(a.starts_at) = pg_temp.slot('s1'))
    or exists (select 1 from public.notifications where title = 'Termini u zhvendos') then
    raise exception 'a refused move changed something';
  end if;
  -- The reminder for the old time has been sent.
  perform app_private.notify('50000000-0000-4000-8000-000000000003', 'info', 'Kujtesë për terminin', 'Ora e vjeter',
    '/patient/mine', 'appointment-reminder:' || pg_temp.id_of('app'));
  -- Five open appointments are the limit for a new booking, but moving one keeps the number.
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes)
    select pg_temp.id_of('doc'), '50000000-0000-4000-8000-000000000003', 'Pacient Prove',
      now() + d * interval '1 day', now() + d * interval '1 day' + interval '30 minutes', 30 from generate_series(20, 23) as d;
end;
$$;

set local role authenticated;
do $$
declare
  v_moved jsonb := public.reschedule_appointment(pg_temp.id_of('app'), pg_temp.slot('s3'));
begin
  if v_moved->>'ok' is distinct from 'true'
    or v_moved->'appointment'->>'id' is distinct from pg_temp.id_of('app')::text
    or (v_moved->'appointment'->>'start')::bigint is distinct from pg_temp.slot('s3')
    or v_moved->'appointment'->>'reason' is distinct from 'Kontroll' then
    raise exception 'the appointment did not move: %', v_moved;
  end if;
end;
$$;

reset role;
do $$
declare
  v_n public.notifications;
begin
  if not exists (select 1 from public.appointments as a where a.id = pg_temp.id_of('app') and a.status = 'booked'
      and a.doctor_id = pg_temp.id_of('doc') and app_private.ms(a.starts_at) = pg_temp.slot('s3')
      and a.ends_at = a.starts_at + interval '30 minutes') then
    raise exception 'the row was not updated';
  end if;
  if not exists (select 1 from app_private.free_slots(pg_temp.id_of('doc'),
      (app_private.from_ms(pg_temp.slot('s1')) at time zone 'Europe/Belgrade')::date, clock_timestamp()) as s
      where app_private.ms(s.slot_start) = pg_temp.slot('s1')) then
    raise exception 'the old slot was not released';
  end if;
  -- The doctor is told once, with both times.
  select * into strict v_n from public.notifications where title = 'Termini u zhvendos';
  if v_n.recipient_id <> pg_temp.id_of('doc') or v_n.route <> '/doctor/week'
    or v_n.body <> 'Pacient P.: nga ' || app_private.appointment_when(app_private.from_ms(pg_temp.slot('s1'))) ||
      ', tani ' || app_private.appointment_when(app_private.from_ms(pg_temp.slot('s3'))) || '.' then
    raise exception 'wrong notification: %', to_jsonb(v_n);
  end if;

  -- The job sends a reminder for the new time, even though the old one had been sent.
  update public.appointments set starts_at = now() + interval '20 hours', ends_at = now() + interval '20 hours 30 minutes'
    where id = pg_temp.id_of('app');
  perform app_private.send_reminders();
  if (select count(*) from public.notifications where dedupe_key = 'appointment-reminder:' || pg_temp.id_of('app')
      and body <> 'Ora e vjeter') <> 1 then
    raise exception 'no reminder for the new time';
  end if;
end;
$$;

-- A guest cannot call it at all.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  perform public.reschedule_appointment('50000000-0000-4000-8000-000000000001', 0);
  raise exception 'a guest called the function' using errcode = 'P0002';
exception when insufficient_privilege then null;
end;
$$;

rollback;
