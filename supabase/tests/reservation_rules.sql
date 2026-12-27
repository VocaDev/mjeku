-- The four rules agreed in PR #20. Run as the migration role; everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000001', 'mjeku-rules-patient@example.invalid', '{"name":"Pacient Prove"}'),
  ('20000000-0000-4000-8000-000000000002', 'mjeku-rules-patient2@example.invalid', '{"name":"Tjeter Prove"}'),
  ('20000000-0000-4000-8000-000000000011', 'mjeku-rules-ph1@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist A","pharmacyName":"Barnatorja Rregull A","address":"Rruga 1","phone":"1","licenseNumber":"T-20A","licenseFile":"licenca.pdf"}'),
  ('20000000-0000-4000-8000-000000000012', 'mjeku-rules-ph2@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist B","pharmacyName":"Barnatorja Rregull B","address":"Rruga 2","phone":"2","licenseNumber":"T-20B","licenseFile":"licenca.pdf"}'),
  ('20000000-0000-4000-8000-000000000021', 'mjeku-rules-doc@example.invalid',
    '{"account_type":"doctor","name":"Mjek Prove","specialty":"Kardiologji","clinic":"Klinika","address":"Rruga 3","phone":"3","licenseNumber":"T-20C","licenseFile":"licenca.pdf"}');
-- Only the two pharmacies of this test take part, whatever the seed holds.
update public.pharmacies set verification = 'pending' where verification = 'verified';
update public.pharmacies set verification = 'verified', location_confirmed = true, hours = '24 orë'
where owner_id in ('20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000012');
update public.doctors set verification = 'verified', location_confirmed = true
where owner_id = '20000000-0000-4000-8000-000000000021';

-- The hold: 2 hours or closing time, in Kosovo time (12:00 UTC is 13:00 in winter, 14:00 in summer).
do $$
declare
  v_case record;
begin
  for v_case in select * from (values
    ('08:00–20:00', false, '2026-12-15 12:00+00', '2026-12-15 14:00+00'),
    ('08:00–20:00', false, '2026-12-15 17:00+00', '2026-12-15 19:00+00'),
    ('08:00–20:00', false, '2026-12-15 18:30+00', '2026-12-15 19:00+00'),
    ('08:00–20:00', false, '2026-07-15 17:30+00', '2026-07-15 18:00+00'),
    ('08:00–20:00', true, '2026-12-15 18:30+00', '2026-12-15 20:30+00'),
    ('08:00–20:00', false, '2026-12-15 19:30+00', '2026-12-15 21:30+00'),
    ('20:00–01:00', false, '2026-12-15 22:30+00', '2026-12-16 00:00+00'),
    ('20:00–01:00', false, '2026-12-15 23:30+00', '2026-12-16 00:00+00'),
    ('24 orë', false, '2026-12-15 22:30+00', '2026-12-16 00:30+00'),
    ('Hën–Pre 08:00–20:00', false, '2026-12-15 18:30+00', '2026-12-15 20:30+00')
  ) as t(hours, duty, at, expected) loop
    if app_private.hold_until(v_case.hours, v_case.duty, v_case.at::timestamptz) is distinct from v_case.expected::timestamptz then
      raise exception 'hold for "%", duty %, at % is %', v_case.hours, v_case.duty, v_case.at,
        app_private.hold_until(v_case.hours, v_case.duty, v_case.at::timestamptz);
    end if;
  end loop;
end;
$$;

do $$
declare
  v_id uuid;
begin
  perform set_config('t.ph1', (select id::text from public.pharmacies where owner_id = '20000000-0000-4000-8000-000000000011'), true);
  perform set_config('t.ph2', (select id::text from public.pharmacies where owner_id = '20000000-0000-4000-8000-000000000012'), true);
  perform set_config('t.doc', (select id::text from public.doctors where owner_id = '20000000-0000-4000-8000-000000000021'), true);
  for i in 1..5 loop
    insert into public.medicines (name, strength, form, rx) values ('Bar rregull ' || i, '1 mg', 'tableta', false) returning id into v_id;
    perform set_config('t.med' || i, v_id::text, true);
  end loop;
  insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty)
    values (current_setting('t.ph2')::uuid, current_setting('t.med4')::uuid, 3);
end;
$$;

-- Requests: 1 "E kemi" just now, 2 "E kemi" 61 minutes ago, 3 "E kemi" but the only box goes to someone else,
-- 4 "E kemi" at one pharmacy and reserved at the other, which has boxes but said no, 5 everyone says no.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  for i in 1..5 loop
    perform set_config('t.req' || i, public.broadcast_request(current_setting('t.med' || i)::uuid)->>'id', true);
  end loop;
end;
$$;

set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  for i in 1..4 loop
    if public.answer_request(current_setting('t.req' || i)::uuid, current_setting('t.ph1')::uuid, 'has') is distinct from 'ok' then
      raise exception 'answer % failed', i;
    end if;
  end loop;
  if public.answer_request(current_setting('t.req5')::uuid, current_setting('t.ph1')::uuid, 'no') is distinct from 'ok' then
    raise exception 'the first no failed';
  end if;
end;
$$;

reset role;
do $$
begin
  if exists (select 1 from public.notifications where title = 'Asnjëra s''e ka'
      and recipient_id = '20000000-0000-4000-8000-000000000001') then
    raise exception 'the patient was told that nobody has it before everyone answered';
  end if;
  update public.request_targets set answered_at = now() - interval '61 minutes', first_answered_at = now() - interval '61 minutes',
    first_has_at = now() - interval '61 minutes'
    where request_id = current_setting('t.req2')::uuid and pharmacy_id = current_setting('t.ph1')::uuid;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000012","role":"authenticated"}';
do $$
begin
  -- Twice, with a change of mind in between: one notice.
  if public.answer_request(current_setting('t.req5')::uuid, current_setting('t.ph2')::uuid, 'no') is distinct from 'ok'
    or public.answer_request(current_setting('t.req5')::uuid, current_setting('t.ph2')::uuid, 'has') is distinct from 'ok'
    or public.answer_request(current_setting('t.req5')::uuid, current_setting('t.ph2')::uuid, 'no') is distinct from 'ok' then
    raise exception 'the last answers failed';
  end if;
  if public.answer_request(current_setting('t.req4')::uuid, current_setting('t.ph2')::uuid, 'no') is distinct from 'ok' then
    raise exception 'the no for medicine 4 failed';
  end if;
end;
$$;

-- Someone else takes the only box of medicine 3.
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}';
select set_config('t.other', public.reserve(current_setting('t.med3')::uuid, current_setting('t.ph1')::uuid, 'self')->>'id', true);
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.confirm_reservation(current_setting('t.other')::uuid) is distinct from 'ok' then raise exception 'confirming failed'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare
  v_r jsonb;
begin
  v_r := public.reserve(current_setting('t.med1')::uuid, current_setting('t.ph1')::uuid, 'self');
  if v_r->>'status' is distinct from 'confirmed' or coalesce(v_r->>'code', '') = '' or v_r->>'expiresAt' is null then
    raise exception 'a reservation after "E kemi" was not confirmed: %', v_r;
  end if;
  perform set_config('t.res1', v_r->>'id', true);
  -- The pharmacy that still has the medicine is asked again, because its answer is spent.
  if public.cancel_reservation(current_setting('t.res1')::uuid) is distinct from 'ok' then raise exception 'cancelling failed'; end if;
  if public.reserve(current_setting('t.med1')::uuid, current_setting('t.ph1')::uuid, 'self')->>'status' is distinct from 'pending' then
    raise exception 'one "E kemi" confirmed two reservations';
  end if;
  if public.reserve(current_setting('t.med2')::uuid, current_setting('t.ph1')::uuid, 'self')->>'status' is distinct from 'pending' then
    raise exception 'an old "E kemi" confirmed a reservation';
  end if;
  if public.reserve(current_setting('t.med3')::uuid, current_setting('t.ph1')::uuid, 'self')->>'status' is distinct from 'pending' then
    raise exception 'a reservation was confirmed without a free box';
  end if;
  if public.reserve(current_setting('t.med4')::uuid, current_setting('t.ph2')::uuid, 'self')->>'status' is distinct from 'pending' then
    raise exception '"E kemi" of one pharmacy confirmed a reservation at another';
  end if;
end;
$$;

reset role;
do $$
begin
  if exists (select 1 from public.medicine_requests where status <> 'closed'
      and id in (select current_setting('t.req' || i)::uuid from generate_series(1, 4) as i)) then
    raise exception 'a request stayed open after the patient reserved';
  end if;
  if (select status from public.medicine_requests where id = current_setting('t.req5')::uuid) <> 'open' then
    raise exception 'a request nobody could answer was closed';
  end if;
  if (select count(*) from public.notifications where title = 'Asnjëra s''e ka' and body like '%Bar rregull 5%'
      and recipient_id = '20000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'the patient was not told once that nobody has it';
  end if;
  if (select string_agg(title, ',' order by title) from public.notifications where recipient_id = current_setting('t.ph1')::uuid
      and body like '%Bar rregull 1 %' and kind = 'reservation')
    is distinct from 'Rezervim i konfirmuar,Rezervim i ri,Rezervimi u anulua' then
    raise exception 'the pharmacy got the wrong notices';
  end if;
  if (select count(*) from public.notifications where recipient_id = '20000000-0000-4000-8000-000000000001'
      and title = 'Rezervimi u konfirmua' and body like '%Bar rregull 1 %') <> 1 then
    raise exception 'the patient was not told that the reservation is confirmed';
  end if;
end;
$$;

-- The hold reaches the reservation: the pharmacy closes in about 30 minutes, and the notice of the end names that time.
do $$
declare
  v_local timestamp := now() at time zone 'Europe/Belgrade';
  v_r public.reservations;
begin
  update public.pharmacies set hours = to_char(v_local - interval '1 hour', 'HH24:MI') || '–' || to_char(v_local + interval '30 minutes', 'HH24:MI')
    where id = current_setting('t.ph1')::uuid;
  perform set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}', true);
  select * into v_r from public.reservations where medicine_id = current_setting('t.med2')::uuid
    and patient_id = '20000000-0000-4000-8000-000000000001';
  if public.confirm_reservation(v_r.id) is distinct from 'ok' then raise exception 'confirming before closing failed'; end if;
  select * into v_r from public.reservations where id = v_r.id;
  if v_r.expires_at is distinct from date_trunc('minute', now() + interval '30 minutes') then
    raise exception 'the box is held until %, after the pharmacy closes', v_r.expires_at;
  end if;
  update public.reservations set created_at = created_at - interval '2 hours', confirmed_at = confirmed_at - interval '2 hours',
    expires_at = expires_at - interval '2 hours' where id = v_r.id;
  perform app_private.expire_due_reservations();
  if not exists (select 1 from public.notifications where recipient_id = v_r.patient_id and title = 'Rezervimi skadoi'
      and body like '%nuk u mor deri në ' || app_private.hhmm(v_r.expires_at - interval '2 hours') || ';%') then
    raise exception 'the notice of the end does not name the time';
  end if;
  begin
    update public.reservations set confirmed_at = now(), created_at = now(), expires_at = now() + interval '121 minutes',
      closed_at = now() + interval '121 minutes' where id = v_r.id;
    raise exception 'a hold longer than 2 hours was stored';
  exception when check_violation then null;
  end;
end;
$$;

-- 24 hours: a late answer is refused even before the cron job; the job closes only the old request, with one notice.
do $$
begin
  update public.medicine_requests set created_at = now() - interval '24 hours 1 minute' where id = current_setting('t.req5')::uuid;
  if public.answer_request(current_setting('t.req5')::uuid, current_setting('t.ph1')::uuid, 'has') is distinct from 'not-allowed' then
    raise exception 'a request older than 24 hours was answered';
  end if;
  perform set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
  perform set_config('t.req6', public.broadcast_request(current_setting('t.med5')::uuid)->>'id', true);
  update public.medicine_requests set created_at = now() - interval '23 hours 59 minutes' where id = current_setting('t.req6')::uuid;
  perform app_private.close_old_requests();
  perform app_private.close_old_requests();
  if (select status from public.medicine_requests where id = current_setting('t.req5')::uuid) <> 'closed'
    or (select status from public.medicine_requests where id = current_setting('t.req6')::uuid) <> 'open' then
    raise exception 'the wrong requests were closed after 24 hours';
  end if;
  if (select count(*) from public.notifications where title = 'Kërkesa u mbyll'
      and route = '/patient/medicine/' || current_setting('t.med5')) <> 1 then
    raise exception 'closing after 24 hours did not notify once';
  end if;
  if (select count(*) from cron.job where jobname = 'mjeku-close-requests' and active) <> 1 then
    raise exception 'the job that closes requests is not scheduled';
  end if;
end;
$$;

-- "Nuk erdhi" goes to "Erdhi" today, not for another day, and to nothing else.
do $$
declare
  v_today timestamptz := ((now() at time zone 'Europe/Belgrade')::date + time '00:10') at time zone 'Europe/Belgrade';
  v_a uuid;
  v_b uuid;
begin
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, status) values
    (current_setting('t.doc')::uuid, '20000000-0000-4000-8000-000000000001', 'Pacient Prove', v_today, v_today + interval '15 minutes', 15, 'noshow')
    returning id into v_a;
  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, status) values
    (current_setting('t.doc')::uuid, '20000000-0000-4000-8000-000000000001', 'Pacient Prove', v_today - interval '15 minutes', v_today, 15, 'noshow')
    returning id into v_b;
  perform set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}', true);
  if public.set_appointment_status(v_a, 'done') is distinct from 'not-allowed' then raise exception '"Nuk erdhi" became "Kryer"'; end if;
  if public.set_appointment_status(v_b, 'arrived') is distinct from 'not-allowed' then raise exception 'yesterday''s visit was changed'; end if;
  if public.set_appointment_status(v_a, 'arrived') is distinct from 'ok' then raise exception 'a late patient could not be marked'; end if;
  if public.set_appointment_status(v_a, 'noshow') is distinct from 'not-allowed' then raise exception '"Erdhi" became "Nuk erdhi"'; end if;
  if public.set_appointment_status(v_a, 'done') is distinct from 'ok' then raise exception 'the visit could not be finished'; end if;
end;
$$;

do $$
begin
  if has_function_privilege('authenticated', 'app_private.close_old_requests()', 'execute')
    or has_function_privilege('authenticated', 'app_private.hold_until(text, boolean, timestamptz)', 'execute')
    or has_function_privilege('anon', 'public.reserve(uuid, uuid, public.pickup_for)', 'execute')
    or not has_function_privilege('authenticated', 'public.reserve(uuid, uuid, public.pickup_for)', 'execute') then
    raise exception 'wrong function grants';
  end if;
end;
$$;

rollback;
