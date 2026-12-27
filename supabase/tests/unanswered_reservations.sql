-- Unanswered reservations and opening hours (issue #22). Run as the migration role; everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('22000000-0000-4000-8000-000000000001', 'mjeku-wait-patient@example.invalid', '{"name":"Pacient Prove"}'),
  ('22000000-0000-4000-8000-000000000011', 'mjeku-wait-ph@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist A","pharmacyName":"Barnatorja Pritje","address":"Rruga 1","phone":"1","licenseNumber":"T-22","licenseFile":"licenca.pdf"}');
update public.pharmacies set verification = 'verified', location_confirmed = true, hours = '24 orë'
where owner_id = '22000000-0000-4000-8000-000000000011';

-- Hours are read in Kosovo time: 12:00 UTC is 13:00 in winter and 14:00 in summer.
do $$
declare
  v_case record;
begin
  for v_case in select * from (values
    ('08:00–20:00', '2026-12-15 06:59+00', false), ('08:00–20:00', '2026-12-15 07:00+00', true),
    ('08:00–20:00', '2026-12-15 18:59+00', true), ('08:00–20:00', '2026-12-15 19:00+00', false),
    ('08:00–20:00', '2026-07-15 06:00+00', true), ('08:00–20:00', '2026-07-15 18:00+00', false),
    ('20:00–06:00', '2026-12-15 22:30+00', true), ('20:00–06:00', '2026-12-15 04:59+00', true),
    ('20:00–06:00', '2026-12-15 05:00+00', false), ('24 orë', '2026-12-15 02:00+00', true),
    ('', '2026-12-15 02:00+00', true), ('Hën–Pre 08:00–20:00', '2026-12-15 02:00+00', true)
  ) as t(hours, at, expected) loop
    if app_private.pharmacy_open(v_case.hours, v_case.at::timestamptz) is distinct from v_case.expected then
      raise exception 'opening hours "%" are wrong at %', v_case.hours, v_case.at;
    end if;
  end loop;
end;
$$;

do $$
declare
  v_id uuid;
begin
  perform set_config('t.ph', (select id::text from public.pharmacies
    where owner_id = '22000000-0000-4000-8000-000000000011'), true);
  for i in 1..5 loop
    insert into public.medicines (name, strength, form, rx) values ('Bar pritje ' || i, '1 mg', 'tableta', false) returning id into v_id;
    perform set_config('t.med' || i, v_id::text, true);
    insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty) values (current_setting('t.ph')::uuid, v_id, 3);
  end loop;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"22000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  for i in 1..5 loop
    perform set_config('t.res' || i,
      public.reserve(current_setting('t.med' || i)::uuid, current_setting('t.ph')::uuid, 'self')->>'id', true);
  end loop;
end;
$$;

-- 1: 61 minutes, for the cron job. 2: 59 minutes, still open. 3: 61 minutes, confirmed late. 4: 61 minutes,
-- cancelled late. 5: confirmed and past its 2 hours.
reset role;
do $$
begin
  update public.reservations set created_at = now() - interval '61 minutes'
    where id in (current_setting('t.res3')::uuid, current_setting('t.res4')::uuid);
  update public.reservations set created_at = now() - interval '59 minutes' where id = current_setting('t.res2')::uuid;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"22000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.confirm_reservation(current_setting('t.res3')::uuid) is distinct from 'not-pending' then
    raise exception 'a reservation older than 60 minutes was confirmed';
  end if;
  -- A new statement: get_reservation is stable and would not see a change made in the same one.
  if public.get_reservation(current_setting('t.res3')::uuid)->>'status' is distinct from 'unanswered' then
    raise exception 'a late confirmation left the reservation open';
  end if;
  if public.confirm_reservation(current_setting('t.res5')::uuid) is distinct from 'ok' then
    raise exception 'a new reservation could not be confirmed';
  end if;
end;
$$;
set local request.jwt.claims = '{"sub":"22000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.cancel_reservation(current_setting('t.res4')::uuid) is distinct from 'ok' then
    raise exception 'a late cancellation failed';
  end if;
  if public.get_reservation(current_setting('t.res4')::uuid)->>'status' is distinct from 'unanswered' then
    raise exception 'a late cancellation hid that the pharmacy did not answer';
  end if;
end;
$$;

reset role;
do $$
declare
  v_open integer;
begin
  update public.reservations set created_at = now() - interval '61 minutes' where id = current_setting('t.res1')::uuid;
  update public.reservations set created_at = now() - interval '3 hours', confirmed_at = now() - interval '121 minutes',
    expires_at = now() - interval '1 minute' where id = current_setting('t.res5')::uuid;
  perform app_private.expire_due_reservations();
  perform app_private.expire_due_reservations();

  if (select string_agg(status::text, ',' order by k) from (select k, r.status from generate_series(1, 5) as k
      join public.reservations as r on r.id = current_setting('t.res' || k)::uuid) as s)
    is distinct from 'unanswered,pending,unanswered,unanswered,expired' then
    raise exception 'the two deadlines closed the wrong reservations';
  end if;
  if exists (select 1 from public.reservations where status = 'unanswered' and closed_at <> created_at + interval '60 minutes') then
    raise exception 'an unanswered reservation has the wrong closing time';
  end if;
  -- One notice each, for the cron job, the late confirmation and the late cancellation.
  for i in 1..5 loop
    continue when i in (2, 5);
    if (select count(*) from public.notifications where recipient_id = '22000000-0000-4000-8000-000000000001'
        and title = 'Barnatorja nuk u përgjigj' and route = '/patient/medicine/' || current_setting('t.med' || i)) <> 1
      or (select count(*) from public.notifications where recipient_id = current_setting('t.ph')::uuid
        and title = 'Rezervimi skadoi pa përgjigje' and body like '%Bar pritje ' || i || ' %'
        and subject_patient_id = '22000000-0000-4000-8000-000000000001') <> 1 then
      raise exception 'reservation % did not notify each side once', i;
    end if;
  end loop;
  select count(*) into v_open from public.reservations
    where patient_id = '22000000-0000-4000-8000-000000000001' and status in ('pending', 'confirmed');
  if v_open <> 1 then raise exception 'closed reservations still count as open'; end if;
end;
$$;

-- The place is free again: the same medicine at the same pharmacy gives a new reservation.
set local role authenticated;
set local request.jwt.claims = '{"sub":"22000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare
  v_new jsonb := public.reserve(current_setting('t.med1')::uuid, current_setting('t.ph')::uuid, 'self');
begin
  if v_new->>'status' is distinct from 'pending' or v_new->>'id' = current_setting('t.res1') then
    raise exception 'the medicine could not be reserved again';
  end if;
end;
$$;

-- Closed now, whatever the time of the test: the label is a one-minute opening twelve hours away.
reset role;
update public.pharmacies set hours = to_char((now() at time zone 'Europe/Belgrade') + interval '12 hours', 'HH24:MI') || '–'
  || to_char((now() at time zone 'Europe/Belgrade') + interval '12 hours 1 minute', 'HH24:MI')
where id = current_setting('t.ph')::uuid;
set local role authenticated;
do $$
begin
  begin
    perform public.reserve(current_setting('t.med3')::uuid, current_setting('t.ph')::uuid, 'self');
    raise exception 'a closed pharmacy took a reservation';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'pharmacy-closed' then raise; end if;
  end;
  -- Asking again for an open reservation returns it, as before.
  if public.reserve(current_setting('t.med2')::uuid, current_setting('t.ph')::uuid, 'self')->>'id'
    is distinct from current_setting('t.res2') then
    raise exception 'closing time hid an open reservation';
  end if;
end;
$$;

-- On duty the same pharmacy takes reservations outside its hours, and stops again when the duty ends.
reset role;
update public.pharmacies set on_duty = true where id = current_setting('t.ph')::uuid;
set local role authenticated;
do $$
begin
  if public.reserve(current_setting('t.med3')::uuid, current_setting('t.ph')::uuid, 'self')->>'status'
    is distinct from 'pending' then
    raise exception 'a pharmacy on duty refused a reservation outside its hours';
  end if;
end;
$$;
reset role;
update public.pharmacies set on_duty = false where id = current_setting('t.ph')::uuid;
set local role authenticated;
do $$
begin
  perform public.reserve(current_setting('t.med4')::uuid, current_setting('t.ph')::uuid, 'self');
  raise exception 'a pharmacy took a reservation after its duty ended';
exception when sqlstate 'P0001' then
  if sqlerrm <> 'pharmacy-closed' then raise; end if;
end;
$$;

rollback;
