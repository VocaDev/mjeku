-- At most 10 moves of visits in an hour per patient. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('79000000-0000-4000-8000-000000000001', 'kz-doc@example.invalid', '{"account_type":"doctor","name":"Dr. KZ","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"KZ-1","licenseFile":"a.pdf"}'),
  ('79000000-0000-4000-8000-000000000002', 'kz-p@example.invalid', '{"name":"Pacient Prove"}'),
  ('79000000-0000-4000-8000-000000000003', 'kz-q@example.invalid', '{"name":"Pacient Tjeter"}');
update public.doctors set verification = 'verified', location_confirmed = true, slot_minutes = 30 where name = 'Dr. KZ';
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select d.id, w, 540, 960 from public.doctors as d, generate_series(0, 6) as w where d.name = 'Dr. KZ'
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;

select set_config('t.doc', (select id::text from public.doctors where name = 'Dr. KZ'), true);

create temp table slots on commit drop as
  select row_number() over (order by s.slot_start)::int as n, app_private.ms(s.slot_start) as ms
  from generate_series(2, 4) as day cross join lateral app_private.free_slots((select id from public.doctors where name = 'Dr. KZ'),
    (clock_timestamp() at time zone 'Europe/Belgrade')::date + day, clock_timestamp()) as s;
create temp table visits (key text primary key, id uuid) on commit drop;
grant select, insert on slots, visits to authenticated;

create function pg_temp.act(p_user int) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.book(p_key text, p_slot int) returns void language sql as $$
  insert into visits select p_key, (public.book_appointment(current_setting('t.doc')::uuid,
    (select ms from slots where n = p_slot), '')->'appointment'->>'id')::uuid
$$;
create function pg_temp.move(p_key text, p_slot int) returns text language plpgsql as $$
declare v jsonb;
begin
  v := public.reschedule_appointment((select id from visits where key = p_key), (select ms from slots where n = p_slot));
  return coalesce(v->>'reason', v->>'ok');
exception when sqlstate 'P0001' then return sqlerrm;
end;
$$;
create function pg_temp.told() returns bigint language sql security definer as $$
  select count(*) from public.notifications as n join public.doctors as d on d.id = n.recipient_id
  where d.name = 'Dr. KZ' and n.title = 'Termini u zhvendos'
$$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
do $$
begin
  if (select count(*) from slots) < 30 then raise exception 'fixture: too few free hours'; end if;
  perform pg_temp.act(3);
  perform pg_temp.book('other', 30);
  perform pg_temp.act(2);
  perform pg_temp.book('a', 1);
  perform pg_temp.book('b', 2);

  -- An hour that is taken, or somebody else's visit, moves nothing and is not counted.
  for i in 1..12 loop
    if pg_temp.move('a', 30) <> 'slot-taken' or pg_temp.move('other', 29) <> 'not-allowed' then raise exception 'moved what it may not'; end if;
  end loop;

  -- Ten, over both visits together.
  for i in 1..10 loop
    if pg_temp.move(case when i % 2 = 0 then 'a' else 'b' end, 2 + i) <> 'true' then raise exception 'move % was refused', i; end if;
  end loop;
  if pg_temp.move('a', 20) <> 'limit-reached' or pg_temp.move('b', 21) <> 'limit-reached' then raise exception 'the eleventh move was made'; end if;
  if pg_temp.told() <> 10 then raise exception 'the doctor was told % times', pg_temp.told(); end if;
  -- The visit stays where it was, and the patient can still cancel it.
  if (select v->>'start' from jsonb_array_elements(public.list_patient_appointments()) as v where v->>'id' = (select id::text from visits where key = 'a'))
    is distinct from (select ms::text from slots where n = 12) then raise exception 'the visit lost its hour'; end if;
  if public.cancel_appointment((select id from visits where key = 'a')) <> 'ok' then raise exception 'the limit also stopped a cancellation'; end if;

  -- The limit is of this patient only.
  perform pg_temp.act(3);
  if pg_temp.move('other', 29) <> 'true' then raise exception 'another patient was stopped'; end if;
end;
$$;
reset role;

-- An hour later the patient moves again, and the old moves are gone.
update app_private.appointment_moves set moved_at = moved_at - interval '61 minutes' where patient_id = '79000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  perform pg_temp.act(2);
  if pg_temp.move('b', 25) <> 'true' then raise exception 'still stopped after an hour'; end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from app_private.appointment_moves where patient_id = '79000000-0000-4000-8000-000000000002') <> 1 then raise exception 'the old moves were kept'; end if;
  delete from auth.users where id = '79000000-0000-4000-8000-000000000003';
  if exists (select 1 from app_private.appointment_moves where patient_id = '79000000-0000-4000-8000-000000000003') then raise exception 'the moves outlived the account'; end if;
  if has_table_privilege('authenticated', 'app_private.appointment_moves', 'select') then raise exception 'the moves are readable'; end if;
end;
$$;

rollback;
