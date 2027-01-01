-- The waiting list: who can join, who is told about a released slot, and who sees what (#25).
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('70000000-0000-4000-8000-000000000001', 'pr-a@example.invalid', '{"account_type":"doctor","name":"Dr. Prit A","specialty":"Mjeke familjare","clinic":"Klinika A","address":"Rruga 1","phone":"1","licenseNumber":"T-A","licenseFile":"a.pdf"}'),
  ('70000000-0000-4000-8000-000000000002', 'pr-b@example.invalid', '{"account_type":"doctor","name":"Dr. Prit B","specialty":"Mjeke familjare","clinic":"Klinika B","address":"Rruga 2","phone":"2","licenseNumber":"T-B","licenseFile":"b.pdf"}'),
  ('70000000-0000-4000-8000-000000000003', 'pr-c@example.invalid', '{"account_type":"doctor","name":"Dr. Prit C","specialty":"Mjeke familjare","clinic":"Klinika C","address":"Rruga 3","phone":"3","licenseNumber":"T-C","licenseFile":"c.pdf"}'),
  ('70000000-0000-4000-8000-000000000004', 'pr-p@example.invalid', '{"name":"Pacient Prove"}'),
  ('70000000-0000-4000-8000-000000000005', 'pr-q@example.invalid', '{"name":"Pacient Dy"}'),
  ('70000000-0000-4000-8000-000000000006', 'pr-r@example.invalid', '{"name":"Pacient Tre"}'),
  ('70000000-0000-4000-8000-000000000007', 'pr-s@example.invalid', '{"name":"Pacient Kater"}');
-- Dr. Prit C stays unverified.
update public.doctors set verification = 'verified', location_confirmed = true, slot_minutes = 30
  where name in ('Dr. Prit A', 'Dr. Prit B');

create temp table ids (key text primary key, id uuid, slot bigint) on commit drop;
insert into ids select right(name, 1), id from public.doctors where name like 'Dr. Prit%';
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select i.id, d, 540, 960 from ids as i, generate_series(0, 6) as d
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;
insert into ids select 's' || row_number() over (order by s.slot_start), null, app_private.ms(s.slot_start)
  from app_private.free_slots((select id from ids where key = 'A'),
    (clock_timestamp() at time zone 'Europe/Belgrade')::date + 2, clock_timestamp()) as s order by s.slot_start limit 4;
grant select, insert on ids to authenticated;

create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.slot(p_key text) returns bigint language sql stable as 'select slot from ids where key = p_key';
-- Acts as test account 1 to 7 from here on.
create function pg_temp.as_user(p_n integer) returns void language sql volatile as $$
  select set_config('request.jwt.claims',
    '{"sub":"70000000-0000-4000-8000-00000000000' || p_n || '","role":"authenticated"}', true)
$$;
create function pg_temp.book(p_key text, p_slot text) returns void language plpgsql volatile as $$
declare
  v_id uuid := (public.book_appointment(pg_temp.id_of('A'), pg_temp.slot(p_slot), '')->'appointment'->>'id')::uuid;
begin
  if v_id is null then raise exception 'fixture: % was not booked', p_key; end if;
  insert into ids values (p_key, v_id);
end;
$$;
-- Volatile, so that it sees what an earlier call in the same expression wrote.
create function pg_temp.on_list(p_key text) returns boolean language plpgsql volatile as $$
begin
  return public.is_on_waitlist(pg_temp.id_of(p_key));
end;
$$;
grant execute on function pg_temp.id_of(text), pg_temp.slot(text), pg_temp.on_list(text), pg_temp.as_user(integer), pg_temp.book(text, text)
  to authenticated;
-- How many "slot released" notices account n has.
create function pg_temp.told(p_n integer) returns bigint language sql stable as $$
  select count(*) from public.notifications as n where n.title = 'U lirua një orë'
    and n.recipient_id = ('70000000-0000-4000-8000-00000000000' || p_n)::uuid
$$;

set local role authenticated;
do $$
begin
  perform pg_temp.as_user(4);
  perform pg_temp.book('app-p', 's1');

  -- Only a patient, only for a verified doctor.
  if public.join_waitlist(pg_temp.id_of('C')) <> 'not-allowed' or public.join_waitlist(gen_random_uuid()) <> 'not-allowed' then
    raise exception 'joined the list of a doctor who is not verified';
  end if;
  perform pg_temp.as_user(2);
  if public.join_waitlist(pg_temp.id_of('A')) <> 'not-allowed' or public.leave_waitlist(pg_temp.id_of('A')) <> 'not-allowed' then
    raise exception 'a doctor used the waiting list as a patient';
  end if;

  -- Joining twice makes one entry; leaving removes it.
  perform pg_temp.as_user(5);
  if pg_temp.on_list('A') or public.join_waitlist(pg_temp.id_of('A')) <> 'ok'
    or public.join_waitlist(pg_temp.id_of('A')) <> 'ok' or not pg_temp.on_list('A')
    or pg_temp.on_list('B') or public.waitlist_count(pg_temp.id_of('A')) is not null then
    raise exception 'joining the list does not work';
  end if;
  perform pg_temp.as_user(6);
  if public.join_waitlist(pg_temp.id_of('A')) <> 'ok' then raise exception 'the second patient could not join'; end if;
  perform pg_temp.as_user(7);
  if public.join_waitlist(pg_temp.id_of('A')) <> 'ok' or public.leave_waitlist(pg_temp.id_of('A')) <> 'ok'
    or pg_temp.on_list('A') then
    raise exception 'leaving the list does not work';
  end if;

  -- The doctor sees the number, another doctor does not, and nobody reads the table.
  perform pg_temp.as_user(1);
  if public.waitlist_count(pg_temp.id_of('A')) <> 2 then raise exception 'wrong number of waiting patients'; end if;
  perform pg_temp.as_user(2);
  if public.waitlist_count(pg_temp.id_of('A')) is not null or public.waitlist_count(pg_temp.id_of('B')) <> 0 then
    raise exception 'another doctor saw the number';
  end if;
  begin
    perform 1 from public.waitlist;
    raise exception 'the table is readable' using errcode = 'P0002';
  exception when insufficient_privilege then null;
  end;

  -- The patient who cancels is on the list too, waiting for another time.
  perform pg_temp.as_user(4);
  if public.join_waitlist(pg_temp.id_of('A')) <> 'ok' or public.cancel_appointment(pg_temp.id_of('app-p')) <> 'ok' then
    raise exception 'fixture: cancelling failed';
  end if;
end;
$$;

reset role;
do $$
declare
  v_n public.notifications;
begin
  if pg_temp.told(5) <> 1 or pg_temp.told(6) <> 1 or pg_temp.told(4) <> 0 or pg_temp.told(7) <> 0 then
    raise exception 'a released slot was not announced once to each waiting patient';
  end if;
  select * into strict v_n from public.notifications
    where title = 'U lirua një orë' and recipient_id = '70000000-0000-4000-8000-000000000005';
  if v_n.route <> '/patient/doctor/' || pg_temp.id_of('A') or v_n.body <> 'Dr. Prit A, ' ||
      app_private.appointment_when(app_private.from_ms(pg_temp.slot('s1'))) || '. E merr ai që e cakton i pari.' then
    raise exception 'wrong notification: %', to_jsonb(v_n);
  end if;
  -- The two who were told, and the patient who gave the slot up: that one knows.
  if (select count(*) from public.waitlist where doctor_id = pg_temp.id_of('A') and notified_at is not null) <> 3 then
    raise exception 'notified_at was not stored';
  end if;
end;
$$;

-- The first to book gets the slot and leaves the list; the other one stays on it.
set local role authenticated;
do $$
begin
  perform pg_temp.as_user(5);
  perform pg_temp.book('app-q', 's1');
  if pg_temp.on_list('A') then raise exception 'booking did not remove the patient from the list'; end if;
  perform pg_temp.as_user(6);
  if public.book_appointment(pg_temp.id_of('A'), pg_temp.slot('s1'), '')->>'reason' is distinct from 'slot-taken'
    or not pg_temp.on_list('A') then
    raise exception 'the second patient was not refused, or lost the place on the list';
  end if;
end;
$$;

reset role;
do $$
declare
  v_doc uuid := pg_temp.id_of('A');
begin
  -- Moving an appointment releases its old time. Changes that release nothing are silent.
  update public.appointments set starts_at = app_private.from_ms(pg_temp.slot('s2')),
    ends_at = app_private.from_ms(pg_temp.slot('s2')) + interval '30 minutes' where id = pg_temp.id_of('app-q');
  if pg_temp.told(6) <> 2 then raise exception 'moving an appointment did not announce the old time'; end if;
  update public.appointments set status = 'arrived' where id = pg_temp.id_of('app-q');
  if pg_temp.told(6) <> 2 then raise exception 'a status that keeps the slot was announced'; end if;

  -- A past time, one that begins now, and one that time off covers cannot be booked, so nobody is told.
  -- The one that begins now lasts 15 minutes: a longer one could reach into an hour that can still be booked.
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes) values
    (v_doc, null, 'X', now() - interval '3 days', now() - interval '3 days' + interval '30 minutes', 30),
    (v_doc, null, 'X', now(), now() + interval '15 minutes', 15),
    (v_doc, null, 'X', app_private.from_ms(pg_temp.slot('s3')), app_private.from_ms(pg_temp.slot('s3')) + interval '30 minutes', 30);
  insert into public.doctor_time_off (doctor_id, starts_at, ends_at)
    values (v_doc, app_private.from_ms(pg_temp.slot('s3')), app_private.from_ms(pg_temp.slot('s3')) + interval '30 minutes');
  update public.appointments set status = 'cancelled' where doctor_id = v_doc and patient_name = 'X';
  if pg_temp.told(6) <> 2 then raise exception 'a slot nobody can book was announced'; end if;

  -- After 30 days the entry no longer counts, and joining again renews it.
  update public.waitlist set created_at = now() - interval '31 days' where patient_id = '70000000-0000-4000-8000-000000000006';
  update public.appointments set status = 'cancelled' where id = pg_temp.id_of('app-q');
  if pg_temp.told(6) <> 2 or pg_temp.told(4) <> 2 then raise exception 'an expired entry was used'; end if;
end;
$$;

set local role authenticated;
do $$
begin
  perform pg_temp.as_user(6);
  if pg_temp.on_list('A') or public.join_waitlist(pg_temp.id_of('A')) <> 'ok'
    or not pg_temp.on_list('A') then
    raise exception 'an expired entry was not renewed';
  end if;
  -- Deleting a patient account releases its slot; deleting the doctor's account announces nothing.
  perform pg_temp.as_user(7);
  perform pg_temp.book('app-s', 's4');
  if public.delete_my_account() <> 'ok' then raise exception 'fixture: deletion failed'; end if;
  perform pg_temp.as_user(5);
  perform pg_temp.book('app-q2', 's4');
  perform pg_temp.as_user(1);
  if public.delete_my_account() <> 'ok' then raise exception 'fixture: deletion failed'; end if;
end;
$$;

reset role;
do $$
begin
  if pg_temp.told(6) <> 3 then raise exception 'account deletion was announced % times instead of once', pg_temp.told(6) - 2; end if;
  if not exists (select 1 from cron.job where jobname = 'mjeku-expire-waitlist') then raise exception 'no cleanup job'; end if;
end;
$$;

-- A guest cannot call the functions.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  perform public.join_waitlist('70000000-0000-4000-8000-000000000001');
  raise exception 'a guest called the function' using errcode = 'P0002';
exception when insufficient_privilege then null;
end;
$$;

rollback;
