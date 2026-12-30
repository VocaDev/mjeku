-- The waiting list hears when the doctor opens hours, once each time and at most every 6 hours. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('74000000-0000-4000-8000-000000000001', 'wo-d@example.invalid', '{"account_type":"doctor","name":"Dr. Hap Ore","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"WO-1","licenseFile":"a.pdf"}'),
  ('74000000-0000-4000-8000-000000000002', 'wo-p@example.invalid', '{"name":"Pacient Pret"}'),
  ('74000000-0000-4000-8000-000000000003', 'wo-q@example.invalid', '{"name":"Pacient Tjeter"}');
update public.doctors set verification = 'verified', location_confirmed = true where name = 'Dr. Hap Ore';

create function pg_temp.act(p_user int) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"74000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.doc() returns uuid language sql as $$ select id from public.doctors where name = 'Dr. Hap Ore' $$;
-- Tomorrow at an hour in Kosovo, so that the test does not depend on when it runs.
create function pg_temp.at(p_minutes int) returns timestamptz language sql as $$
  select (((now() at time zone 'Europe/Belgrade')::date + 1) + p_minutes * interval '1 minute') at time zone 'Europe/Belgrade'
$$;
create function pg_temp.told(p_user int) returns bigint language sql as $$
  select count(*) from public.notifications where title = 'Ka orë të lira'
    and recipient_id = ('74000000-0000-4000-8000-00000000000' || p_user)::uuid
$$;
-- Hours on every day, or on none.
create function pg_temp.hours(p_open boolean) returns void language plpgsql as $$
begin
  perform pg_temp.act(1);
  if public.set_working_hours(pg_temp.doc(), jsonb_build_object('slotMinutes', 30, 'days',
    (select jsonb_agg(case when p_open then '{"from":540,"to":600}'::jsonb else 'null'::jsonb end) from generate_series(1, 7))))->>'ok' <> 'true'
  then raise exception 'fixture: hours'; end if;
end;
$$;

do $$
declare
  v_off uuid;
  v_ids uuid[];
begin
  perform pg_temp.hours(false);
  perform pg_temp.act(2);
  if public.join_waitlist(pg_temp.doc()) <> 'ok' then raise exception 'fixture: not on the list'; end if;
  perform app_private.announce_openings(pg_temp.at(600));
  if pg_temp.told(2) <> 0 then raise exception 'told without a free hour'; end if;

  -- New working hours. At night nobody is told; in the morning everybody is, once.
  perform pg_temp.hours(true);
  perform app_private.announce_openings(pg_temp.at(479));
  if pg_temp.told(2) <> 0 then raise exception 'told at night'; end if;
  perform app_private.announce_openings(pg_temp.at(480));
  perform app_private.announce_openings(pg_temp.at(485));
  if pg_temp.told(2) <> 1 then raise exception 'new hours were told % times', pg_temp.told(2); end if;
  if pg_temp.told(3) <> 0 then raise exception 'told somebody who does not wait'; end if;
  if (select body from public.notifications where title = 'Ka orë të lira')
    <> 'Dr. Hap Ore, ora e parë: ' || app_private.appointment_when(pg_temp.at(540)) || '. E merr ai që e cakton i pari.' then
    raise exception 'wrong text: %', (select body from public.notifications where title = 'Ka orë të lira');
  end if;

  -- A closed period that is removed counts as well.
  perform pg_temp.act(1);
  v_off := (public.add_time_off(pg_temp.doc(), app_private.ms(now() - interval '1 day'), app_private.ms(now() + interval '20 days'), null)->>'id')::uuid;
  perform app_private.announce_openings(pg_temp.at(490));
  if pg_temp.told(2) <> 1 then raise exception 'told while the doctor is away'; end if;
  if public.remove_time_off(v_off) <> 'ok' then raise exception 'fixture: time off'; end if;
  -- Not within 6 hours of the last notice, but put off and not lost.
  perform app_private.announce_openings(pg_temp.at(495));
  perform app_private.announce_openings(pg_temp.at(839));
  if pg_temp.told(2) <> 1 then raise exception 'told twice within 6 hours'; end if;
  perform app_private.announce_openings(pg_temp.at(840));
  perform app_private.announce_openings(pg_temp.at(845));
  if pg_temp.told(2) <> 2 then raise exception 'a removed closed period was told % times', pg_temp.told(2) - 1; end if;

  -- The day that comes within 7 days: closed until then, seen on the first day it is in sight.
  if (public.add_time_off(pg_temp.doc(), app_private.ms(now() - interval '1 day'), app_private.ms(pg_temp.at(7 * 1440)), null)->>'ok') <> 'true'
    then raise exception 'fixture: time off'; end if;
  perform app_private.announce_openings(pg_temp.at(850));
  if pg_temp.told(2) <> 2 then raise exception 'told about a day the app does not show'; end if;
  perform app_private.announce_openings(pg_temp.at(1440 + 500));
  if pg_temp.told(2) <> 3 then raise exception 'the new day was not told'; end if;
  delete from public.doctor_time_off where doctor_id = pg_temp.doc();

  -- An hour the doctor cancels is not offered; one the patient gives up is, by the trigger and not twice.
  perform pg_temp.act(3);
  with days as (select generate_series(0, 6) as n),
  slots as (select s.slot_start from days cross join lateral app_private.free_slots(pg_temp.doc(),
    (now() at time zone 'Europe/Belgrade')::date + days.n, now()) as s)
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, reason)
    select pg_temp.doc(), '74000000-0000-4000-8000-000000000003', 'Pacient T.', slot_start, slot_start + interval '30 minutes', 30, '' from slots;
  update public.waitlist set full_at = now(), notified_at = now() - interval '1 hour' where doctor_id = pg_temp.doc();
  if app_private.first_open_slot(pg_temp.doc(), now()) is not null then raise exception 'fixture: not full'; end if;
  select array_agg(id order by starts_at desc) into v_ids from public.appointments where doctor_id = pg_temp.doc() and status = 'booked';
  perform pg_temp.act(1);
  if public.cancel_appointment_by_doctor(v_ids[1], 'Trajnim') <> 'ok' then raise exception 'fixture: cancel'; end if;
  if app_private.first_open_slot(pg_temp.doc(), now()) is not null then raise exception 'an hour the doctor cancelled counts as open'; end if;
  perform pg_temp.act(3);
  if public.cancel_appointment(v_ids[2]) <> 'ok' then raise exception 'fixture: cancel'; end if;
  if app_private.first_open_slot(pg_temp.doc(), now()) is null then raise exception 'an hour the patient gave up is not open'; end if;
  perform app_private.announce_openings(date_trunc('day', now()) + interval '11 hours');
  if (select count(*) from public.notifications where title = 'U lirua një orë' and recipient_id = '74000000-0000-4000-8000-000000000002') <> 1
    or pg_temp.told(2) <> 3 then raise exception 'a released hour was not told once'; end if;

  -- Whoever gives the hour up while on the list is not told about it, neither by the trigger nor by the job.
  if public.join_waitlist(pg_temp.doc()) <> 'ok' then raise exception 'fixture: not on the list'; end if;
  update public.waitlist set full_at = now() - interval '1 day' where doctor_id = pg_temp.doc();
  if public.cancel_appointment(v_ids[3]) <> 'ok' then raise exception 'fixture: cancel'; end if;
  perform app_private.announce_openings(date_trunc('day', now()) + interval '11 hours');
  perform app_private.announce_openings(date_trunc('day', now()) + interval '35 hours');
  if exists (select 1 from public.notifications where recipient_id = '74000000-0000-4000-8000-000000000003'
    and title in ('U lirua një orë', 'Ka orë të lira')) then raise exception 'told about the hour they gave up'; end if;
  if (select count(*) from public.notifications where title = 'U lirua një orë' and recipient_id = '74000000-0000-4000-8000-000000000002') <> 2
    then raise exception 'the others were not told about the second released hour'; end if;
  -- The same for a visit that is moved to another hour.
  update public.waitlist set notified_at = null where doctor_id = pg_temp.doc();
  if (public.reschedule_appointment(v_ids[4], app_private.ms((select starts_at from public.appointments where id = v_ids[2])))->>'ok') <> 'true'
    then raise exception 'fixture: reschedule'; end if;
  perform app_private.announce_openings(date_trunc('day', now()) + interval '35 hours');
  if pg_temp.told(3) <> 0 then raise exception 'told about the hour they moved from'; end if;
  -- When the doctor is full again and opens hours later, this patient is told like everybody.
  update public.waitlist set full_at = now() + interval '1 minute' where patient_id = '74000000-0000-4000-8000-000000000003';
  perform app_private.announce_openings(date_trunc('day', now()) + interval '35 hours');
  if pg_temp.told(3) <> 1 then raise exception 'the patient who gave an hour up is never told again'; end if;
  delete from public.waitlist where patient_id = '74000000-0000-4000-8000-000000000003';

  -- An old entry, and a suspended doctor.
  update public.waitlist set notified_at = null, created_at = now() - interval '31 days' where doctor_id = pg_temp.doc();
  perform app_private.announce_openings(date_trunc('day', now()) + interval '11 hours');
  update public.waitlist set created_at = now() where doctor_id = pg_temp.doc();
  update public.doctors set verification = 'suspended' where id = pg_temp.doc();
  perform app_private.announce_openings(date_trunc('day', now()) + interval '11 hours');
  if pg_temp.told(2) <> 3 then raise exception 'an old entry or a suspended doctor was announced'; end if;

  if (select count(*) from cron.job where jobname = 'mjeku-announce-openings' and active) <> 1 then raise exception 'no job'; end if;
  if has_function_privilege('authenticated', 'app_private.announce_openings(timestamptz)', 'execute') then raise exception 'the job is not private'; end if;
end;
$$;

rollback;
