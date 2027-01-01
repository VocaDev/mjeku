-- A patient books at most 10 times in an hour, and no profile is approved without a licence file. Everything is rolled back.
begin;
set local request.jwt.claim.sub = '';

insert into auth.users (id, email, raw_user_meta_data) values
  ('74000000-0000-4000-8000-000000000001', 'kl-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('74000000-0000-4000-8000-000000000002', 'kl-patient@example.invalid', '{"name":"Pacient Prove"}'),
  ('74000000-0000-4000-8000-000000000003', 'kl-patient-b@example.invalid', '{"name":"Pacient Tjeter"}'),
  ('74000000-0000-4000-8000-000000000011', 'kl-doctor@example.invalid', '{"account_type":"doctor","name":"Dr. Kufi","specialty":"Pediatre","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"KL-D","licenseFile":"d.pdf"}'),
  ('74000000-0000-4000-8000-000000000012', 'kl-pharmacy@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"KL Barnatorja","address":"Rruga 2","phone":"2","licenseNumber":"KL-P","licenseFile":"p.pdf"}');
update public.profiles set role = 'admin' where id = '74000000-0000-4000-8000-000000000001';
update public.pharmacies set location_confirmed = true where name = 'KL Barnatorja';
update public.doctors set location_confirmed = true, slot_minutes = 30 where name = 'Dr. Kufi';

create temp table ids (key text primary key, id uuid, slot bigint) on commit drop;
insert into ids select 'doc', id from public.doctors where name = 'Dr. Kufi';
insert into ids select 'ph', id from public.pharmacies where name = 'KL Barnatorja';
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select i.id, d, 540, 960 from ids as i, generate_series(0, 6) as d where i.key = 'doc'
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;
insert into ids select 'slot', null, app_private.ms(min(s.slot_start))
  from app_private.free_slots((select id from ids where key = 'doc'),
    (clock_timestamp() at time zone 'Europe/Belgrade')::date + 2, clock_timestamp()) as s;
grant select on ids to authenticated;

create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.book() returns text language plpgsql volatile as $$
begin
  return public.book_appointment(pg_temp.id_of('doc'), (select slot from ids where key = 'slot'), '')->>'ok';
exception when raise_exception then
  return sqlerrm;
end;
$$;
grant execute on function pg_temp.id_of(text), pg_temp.book() to authenticated;

-- ---------- the licence file ----------

set local role authenticated;
set local request.jwt.claims = '{"sub":"74000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.approve_verification('doctor', pg_temp.id_of('doc'), true, true) is distinct from 'needs-license'
    or public.approve_verification('pharmacy', pg_temp.id_of('ph'), true, true) is distinct from 'needs-license' then
    raise exception 'a profile without a licence file was approved';
  end if;
end;
$$;
do $$
begin
  if public.get_verification('doctor', pg_temp.id_of('doc'))->>'status' is distinct from 'pending'
    or public.get_verification('pharmacy', pg_temp.id_of('ph'))->>'status' is distinct from 'pending' then
    raise exception 'a refused approval changed the profile';
  end if;
end;
$$;

-- Somebody who is not the admin learns nothing about the file.
set local request.jwt.claims = '{"sub":"74000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
begin
  if public.approve_verification('doctor', pg_temp.id_of('doc'), true, true) is distinct from 'not-allowed' then
    raise exception 'a patient got an answer about a licence';
  end if;
end;
$$;

-- The owner, still waiting, sees that the file is missing and uploads it: what the app does after an email was confirmed.
set local request.jwt.claims = '{"sub":"74000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.license_file('doctor', pg_temp.id_of('doc')) is not null then raise exception 'the owner has a file already'; end if;
  insert into storage.objects (bucket_id, name) values ('licenses', '74000000-0000-4000-8000-000000000011/licenca.pdf');
  if public.set_license_file('74000000-0000-4000-8000-000000000011/licenca.pdf') is distinct from 'ok' then
    raise exception 'a doctor who waits could not add the licence';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"74000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.license_file('doctor', pg_temp.id_of('doc')) is distinct from '74000000-0000-4000-8000-000000000011/licenca.pdf' then
    raise exception 'the admin does not see the new file';
  end if;
  if public.approve_verification('doctor', pg_temp.id_of('doc'), true, true, public.license_file('doctor', pg_temp.id_of('doc'))) is distinct from 'ok' then
    raise exception 'the approval with a file failed';
  end if;
  -- Refusing needs no file.
  if public.reject_verification('pharmacy', pg_temp.id_of('ph'), 'Dokumenti nuk lexohet') is distinct from 'ok' then
    raise exception 'refusing without a file failed';
  end if;
end;
$$;

-- ---------- ten bookings in an hour ----------

reset role;
-- Nine cancelled ones from this hour, and one from before it.
insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, status, created_at)
  select pg_temp.id_of('doc'), '74000000-0000-4000-8000-000000000002', 'Pacient Prove',
    now() + interval '9 days', now() + interval '9 days 30 minutes', 30, 'cancelled',
    now() - case when n = 10 then interval '61 minutes' else interval '10 minutes' end
  from generate_series(1, 10) as n;

set local role authenticated;
set local request.jwt.claims = '{"sub":"74000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
begin
  if pg_temp.book() is distinct from 'true' then raise exception 'the tenth booking of the hour was refused'; end if;
end;
$$;
reset role;
update public.appointments set status = 'cancelled' where doctor_id = pg_temp.id_of('doc') and status = 'booked';

set local role authenticated;
do $$
declare
  v_answer text := pg_temp.book();
begin
  if v_answer is distinct from 'limit-reached' then raise exception 'the eleventh booking of the hour: %', v_answer; end if;
end;
$$;
-- The limit is per patient, and the hour stays free for the others.
set local request.jwt.claims = '{"sub":"74000000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$
begin
  if pg_temp.book() is distinct from 'true' then raise exception 'another patient is limited too'; end if;
end;
$$;

reset role;
do $$
begin
  if has_function_privilege('anon', 'public.book_appointment(uuid,bigint,text,text)', 'execute')
    or has_function_privilege('authenticated',
      'app_private.decide_verification(public.provider_kind,uuid,public.verification_status,text,boolean,boolean)', 'execute') then
    raise exception 'a replaced function is open to more people than before';
  end if;
end;
$$;

rollback;
