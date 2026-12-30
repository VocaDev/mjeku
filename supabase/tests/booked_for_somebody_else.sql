-- A visit booked for somebody else, and the earlier visits a doctor sees. Everything is rolled back.
begin;
set local request.jwt.claim.sub = '';

insert into auth.users (id, email, raw_user_meta_data) values
  ('78000000-0000-4000-8000-000000000001', 'dt-doctor@example.invalid', '{"account_type":"doctor","name":"Dr. Tjeter","specialty":"Pediatre","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"DT-1","licenseFile":"a.pdf"}'),
  ('78000000-0000-4000-8000-000000000002', 'dt-doctor-b@example.invalid', '{"account_type":"doctor","name":"Dr. Fqinj","specialty":"Pediatre","clinic":"Klinika","address":"Rruga 2","phone":"2","licenseNumber":"DT-2","licenseFile":"b.pdf"}'),
  ('78000000-0000-4000-8000-000000000003', 'dt-parent@example.invalid', '{"name":"Prind Prova"}'),
  ('78000000-0000-4000-8000-000000000004', 'dt-patient@example.invalid', '{"name":"Tjeter Prova"}'),
  ('78000000-0000-4000-8000-000000000005', 'dt-admin@example.invalid', '{"name":"Admin Prova"}');
update public.profiles set role = 'admin' where id = '78000000-0000-4000-8000-000000000005';
update public.doctors set verification = 'verified', location_confirmed = true, slot_minutes = 30 where name in ('Dr. Tjeter', 'Dr. Fqinj');

create temp table ids (key text primary key, id uuid, slot bigint) on commit drop;
insert into ids select 'doc', id from public.doctors where name = 'Dr. Tjeter';
insert into ids select 'docB', id from public.doctors where name = 'Dr. Fqinj';
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select i.id, d, 540, 960 from ids as i, generate_series(0, 6) as d
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;
insert into ids select 's' || row_number() over (order by s.slot_start), null, app_private.ms(s.slot_start)
  from app_private.free_slots((select id from ids where key = 'doc'),
    (clock_timestamp() at time zone 'Europe/Belgrade')::date + 2, clock_timestamp()) as s order by s.slot_start limit 5;

-- The past, at the first doctor unless said otherwise. The reason names the row.
insert into public.appointments (doctor_id, patient_id, patient_name, for_other, starts_at, ends_at, minutes, reason, status, created_at)
select (select id from ids where key = p.doc), ('78000000-0000-4000-8000-00000000000' || p.who)::uuid, p.name, p.other,
  now() - p.ago, now() - p.ago + interval '30 minutes', 30, p.reason, p.status::public.appointment_status, now() - p.ago
from (values
  ('doc', '3', 'Prind Prova', false, interval '10 days', 'vetë-2', 'done'),
  ('doc', '3', 'Prind i Vjetër', false, interval '20 days', 'vetë-1', 'done'),
  ('doc', '3', 'Ana Prova', true, interval '30 days', 'ana-2', 'done'),
  ('doc', '3', 'ANA   prova', true, interval '40 days', 'ana-1', 'done'),
  ('doc', '3', 'Ben Prova', true, interval '50 days', 'ben', 'done'),
  ('doc', '3', 'Ana Prova', true, interval '60 days', 'ana nuk erdhi', 'noshow'),
  ('doc', '3', 'Ana Prova', true, interval '61 days', 'ana u anulua', 'cancelled'),
  ('doc', '3', 'Ana Prova', true, interval '400 days', 'ana para një viti', 'done'),
  ('docB', '3', 'Ana Prova', true, interval '31 days', 'ana te fqinji', 'done'),
  ('doc', '4', 'Ana Prova', true, interval '32 days', 'Ana e dikujt tjetër', 'done'),
  -- Another account whose owner has the name of the child.
  ('doc', '4', 'Ana Prova', false, interval '33 days', 'llogari tjetër', 'done')
) as p(doc, who, name, other, ago, reason, status);

grant select, insert on ids to authenticated;
create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.slot(p_key text) returns bigint language sql stable as 'select slot from ids where key = p_key';
create function pg_temp.act_as(p_user text) returns void language sql volatile as $$
  select set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.earlier(p_key text) returns text language sql stable as $$
  select coalesce(string_agg(v->>'reason', ',' order by n), '')
  from jsonb_array_elements(public.list_earlier_visits(pg_temp.id_of(p_key))) with ordinality as rows(v, n)
$$;
grant execute on function pg_temp.id_of(text), pg_temp.slot(text), pg_temp.act_as(text), pg_temp.earlier(text) to authenticated;

set local role authenticated;

-- ---------- booking ----------

select pg_temp.act_as('3');
do $$
declare
  v_own jsonb;
  v_ana jsonb;
  v_name text;
begin
  -- Without a name, as the app calls it today.
  v_own := public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot('s1'), 'Kontroll')->'appointment';
  if v_own->>'patientName' is distinct from 'Prind Prova' or v_own ? 'bookedBy' then raise exception 'own visit: %', v_own; end if;
  v_ana := public.book_appointment(p_doctor_id => pg_temp.id_of('doc'), p_start => pg_temp.slot('s2'), p_reason => 'Kollë',
    p_for_name => '  Ana Prova ')->'appointment';
  if v_ana->>'patientName' is distinct from 'Ana Prova' or v_ana->>'bookedBy' is distinct from 'Prind Prova'
    or v_ana->>'reason' is distinct from 'Kollë' then raise exception 'visit for a child: %', v_ana; end if;
  insert into ids values ('own', (v_own->>'id')::uuid), ('ana', (v_ana->>'id')::uuid),
    ('new', (public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot('s3'), '', 'Dikush i Ri')->'appointment'->>'id')::uuid);

  -- The notice says for whom, only when it is somebody else.
  if (select count(*) from jsonb_array_elements(public.list_notifications('78000000-0000-4000-8000-000000000003')) as n
      where n->>'title' = 'Termini u caktua' and n->>'body' like 'Dr. Tjeter, për Ana P., %.') <> 1
    or (select count(*) from jsonb_array_elements(public.list_notifications('78000000-0000-4000-8000-000000000003')) as n
      where n->>'title' = 'Termini u caktua' and n->>'body' not like '%për %') <> 1 then
    raise exception 'the notice of a booking does not say for whom';
  end if;

  -- A name that is empty or too long books nothing.
  foreach v_name in array array['', '   ', repeat('a', 121)] loop
    begin
      perform public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot('s4'), '', v_name);
      raise exception 'the name "%" was accepted', left(v_name, 5);
    exception when invalid_parameter_value then null;
    end;
  end loop;
end;
$$;
do $$
declare
  v_list jsonb := public.list_patient_appointments();
  v_moved jsonb;
begin
  -- The parent finds it in the same list, and moving it keeps the name.
  if (select count(*) from jsonb_array_elements(v_list) as a where a->>'patientName' = 'Ana Prova' and a->>'bookedBy' = 'Prind Prova'
      and a->>'status' = 'booked') <> 1 then raise exception 'the visit of the child is not in the list of the parent'; end if;
  v_moved := public.reschedule_appointment(pg_temp.id_of('ana'), pg_temp.slot('s5'))->'appointment';
  if v_moved->>'patientName' is distinct from 'Ana Prova' or v_moved->>'bookedBy' is distinct from 'Prind Prova' then
    raise exception 'moved visit: %', v_moved;
  end if;
  -- The history is for the doctor.
  if pg_temp.earlier('ana') <> '' or pg_temp.earlier('own') <> '' then raise exception 'a patient reads the history'; end if;
end;
$$;

-- ---------- the doctor ----------

select pg_temp.act_as('1');
do $$
declare
  v_row jsonb;
begin
  select a into v_row from jsonb_array_elements(public.list_doctor_appointments(pg_temp.id_of('doc'),
    pg_temp.slot('s1'), pg_temp.slot('s5') + 1)) as a where a->>'id' = pg_temp.id_of('ana')::text;
  if v_row->>'patientName' is distinct from 'Ana Prova' or v_row->>'bookedBy' is distinct from 'Prind Prova' then
    raise exception 'the doctor does not see who comes and who booked: %', v_row;
  end if;
  if not exists (select 1 from jsonb_array_elements(public.list_notifications(pg_temp.id_of('doc'))) as n where n->>'title' = 'Termin i ri' and n->>'body' like 'Ana P., %') then
    raise exception 'the notice does not name who comes';
  end if;

  if pg_temp.earlier('ana') <> 'ana-2,ana-1' then raise exception 'history of the child: %', pg_temp.earlier('ana'); end if;
  -- The owner of the account, also after a change of name, and without the children.
  if pg_temp.earlier('own') <> 'vetë-2,vetë-1' then raise exception 'history of the parent: %', pg_temp.earlier('own'); end if;
  if pg_temp.earlier('new') <> '' then raise exception 'history of somebody new: %', pg_temp.earlier('new'); end if;
  if public.list_earlier_visits(null) <> '[]'::jsonb or public.list_earlier_visits(gen_random_uuid()) <> '[]'::jsonb then
    raise exception 'history without a visit';
  end if;
  if public.list_earlier_visits(pg_temp.id_of('ana'))::text like '%78000000-0000-4000-8000-000000000003%' then
    raise exception 'the doctor got the id of the account';
  end if;
end;
$$;

-- Another doctor, another patient and the admin get nothing.
do $$
declare
  v_who text;
begin
  foreach v_who in array array['2', '4', '5'] loop
    perform pg_temp.act_as(v_who);
    if pg_temp.earlier('ana') <> '' then raise exception 'user % reads the history of a patient', v_who; end if;
  end loop;
end;
$$;

-- ---------- the doctor cancels ----------

select pg_temp.act_as('3');
insert into ids select 'mine', (public.book_appointment(pg_temp.id_of('doc'), pg_temp.slot('s4'), '')->'appointment'->>'id')::uuid;
select pg_temp.act_as('1');
do $$
begin
  if public.cancel_appointment_by_doctor(pg_temp.id_of('new'), 'Trajnim') is distinct from 'ok'
    or public.cancel_appointment_by_doctor(pg_temp.id_of('mine'), 'Trajnim') is distinct from 'ok' then
    raise exception 'the doctor could not cancel';
  end if;
end;
$$;
select pg_temp.act_as('3');
do $$
declare
  v_bodies text[] := array(select n->>'body' from jsonb_array_elements(public.list_notifications('78000000-0000-4000-8000-000000000003')) as n
    where n->>'title' = 'Mjeku e anuloi terminin');
begin
  if cardinality(v_bodies) <> 2
    or not exists (select 1 from unnest(v_bodies) as b where b like 'Dr. Tjeter, për Dikush i., %. Arsyeja: Trajnim')
    or not exists (select 1 from unnest(v_bodies) as b where b not like '%për %') then
    raise exception 'the notices of a cancelled visit: %', v_bodies;
  end if;
end;
$$;

-- ---------- the reminder ----------

reset role;
update public.appointments set starts_at = now() + interval '20 hours', ends_at = now() + interval '20 hours 30 minutes'
  where id = pg_temp.id_of('ana');
update public.appointments set starts_at = now() + interval '21 hours', ends_at = now() + interval '21 hours 30 minutes'
  where id = pg_temp.id_of('own');
do $$
declare
  v_ana text;
  v_own text;
begin
  perform app_private.send_reminders();
  select body into v_ana from public.notifications where dedupe_key = 'appointment-reminder:' || pg_temp.id_of('ana');
  select body into v_own from public.notifications where dedupe_key = 'appointment-reminder:' || pg_temp.id_of('own');
  -- The parent is told whose visit it is; their own has no name.
  if v_ana is null or v_ana not like 'Dr. Tjeter, për Ana P., %.' then raise exception 'reminder for the child: %', v_ana; end if;
  if v_own is null or v_own like '%për %' then raise exception 'own reminder: %', v_own; end if;
  if has_function_privilege('authenticated', 'app_private.send_reminders()', 'execute') then
    raise exception 'anybody can send reminders';
  end if;
end;
$$;
set local role authenticated;

-- ---------- the account is deleted ----------

select pg_temp.act_as('3');
do $$ begin if public.delete_my_account() is distinct from 'ok' then raise exception 'the account was not deleted'; end if; end $$;
reset role;
do $$
begin
  if exists (select 1 from public.appointments as a where a.doctor_id in (pg_temp.id_of('doc'), pg_temp.id_of('docB'))
      and a.patient_id is distinct from '78000000-0000-4000-8000-000000000004' and (a.patient_id is not null or a.patient_name <> 'Pacient')) then
    raise exception 'a name stayed after the account was deleted';
  end if;
  if has_function_privilege('anon', 'public.book_appointment(uuid,bigint,text,text)', 'execute')
    or has_function_privilege('anon', 'public.list_earlier_visits(uuid)', 'execute')
    or to_regprocedure('public.book_appointment(uuid,bigint,text)') is not null then
    raise exception 'the functions are open to more people than they should be';
  end if;
end;
$$;
set local role authenticated;
select pg_temp.act_as('1');
do $$ begin if pg_temp.earlier('ana') <> '' then raise exception 'history after the account was deleted'; end if; end $$;

rollback;
