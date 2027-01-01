-- Limits on typed pickup codes (issue #21). Run as the migration role; everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('21000000-0000-4000-8000-000000000001', 'mjeku-code-patient@example.invalid', '{"name":"Pacient Prove"}'),
  ('21000000-0000-4000-8000-000000000011', 'mjeku-code-ph-a@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist A","pharmacyName":"Barnatorja A","address":"Rruga 1","phone":"1","licenseNumber":"T-21-A","licenseFile":"licenca.pdf"}'),
  ('21000000-0000-4000-8000-000000000012', 'mjeku-code-ph-b@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist B","pharmacyName":"Barnatorja B","address":"Rruga 2","phone":"2","licenseNumber":"T-21-B","licenseFile":"licenca.pdf"}');
update public.pharmacies set verification = 'verified', location_confirmed = true
where owner_id in ('21000000-0000-4000-8000-000000000011', '21000000-0000-4000-8000-000000000012');

-- Confirmed reservations with known codes. No other test fixture uses these pharmacies.
create function pg_temp.new_reservation(p_owner uuid, p_code text) returns uuid language plpgsql as $$
declare
  v_ph uuid;
  v_med uuid;
  v_id uuid;
begin
  select id into v_ph from public.pharmacies where owner_id = p_owner;
  insert into public.medicines (name, strength, form, rx) values ('Bar prove ' || p_code, '1 mg', 'tableta', false)
    returning id into v_med;
  insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty) values (v_ph, v_med, 5);
  insert into public.reservations (code, medicine_id, pharmacy_id, patient_id, patient_name, for_whom, status, created_at, confirmed_at, expires_at)
  values (p_code, v_med, v_ph, '21000000-0000-4000-8000-000000000001', 'Pacient P.', 'self', 'confirmed',
    now(), now(), now() + interval '2 hours') returning id into v_id;
  return v_id;
end;
$$;

do $$
declare
  v_a constant uuid := '21000000-0000-4000-8000-000000000011';
  v_b constant uuid := '21000000-0000-4000-8000-000000000012';
begin
  perform set_config('t.ph_a', (select id::text from public.pharmacies where owner_id = v_a), true);
  perform set_config('t.ph_b', (select id::text from public.pharmacies where owner_id = v_b), true);
  perform set_config('t.typed', pg_temp.new_reservation(v_a, '1111')::text, true);
  perform set_config('t.guessed', pg_temp.new_reservation(v_a, '2222')::text, true);
  perform set_config('t.later', pg_temp.new_reservation(v_a, '3333')::text, true);
  perform set_config('t.qr', pg_temp.new_reservation(v_a, '4444')::text, true);
  perform set_config('t.other', pg_temp.new_reservation(v_b, '5555')::text, true);
  perform set_config('t.guessed_token', (select pickup_token from public.reservations
    where id = current_setting('t.guessed')::uuid), true);
  perform set_config('t.qr_token', (select pickup_token from public.reservations
    where id = current_setting('t.qr')::uuid), true);
end;
$$;

-- The patient reads the token; the pharmacy and direct table reads do not.
set local role authenticated;
set local request.jwt.claims = '{"sub":"21000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.get_reservation(current_setting('t.qr')::uuid)->>'pickupToken' is distinct from current_setting('t.qr_token') then
    raise exception 'patient could not read the QR token';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"21000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
declare
  v_ph constant uuid := current_setting('t.ph_a')::uuid;
  v_guessed constant uuid := current_setting('t.guessed')::uuid;
begin
  if public.get_reservation(current_setting('t.qr')::uuid) ? 'pickupToken'
    or public.find_reservation_by_code(v_ph, '4444') ? 'pickupToken'
    or exists (select 1 from jsonb_array_elements(public.list_pharmacy_reservations(v_ph)) as r where r ? 'pickupToken') then
    raise exception 'pharmacy could read a QR token';
  end if;
  begin
    perform r.pickup_token from public.reservations as r limit 1;
    raise exception 'QR token available through the table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from app_private.pickup_code_attempts;
    raise exception 'attempts are readable by an API role';
  exception when insufficient_privilege then null;
  end;

  -- The right code inside the limits works as before.
  if public.hand_over_reservation(current_setting('t.typed')::uuid, '1111') is distinct from 'ok' then
    raise exception 'handover with the right code failed';
  end if;

  -- Per reservation: the fifth wrong code says that it is locked, then even the right one is refused.
  for i in 1..4 loop
    if public.hand_over_reservation(v_guessed, '900' || i) is distinct from 'not-allowed' then
      raise exception 'wrong code % was not refused', i;
    end if;
  end loop;
  if public.hand_over_reservation(v_guessed, '9005') is distinct from 'code-blocked'
    or public.hand_over_reservation(v_guessed, '9006') is distinct from 'code-blocked'
    or public.hand_over_reservation(v_guessed, '2222') is distinct from 'code-blocked' then
    raise exception 'a guessed reservation still accepts a typed code';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from app_private.pickup_code_attempts
      where reservation_id = current_setting('t.guessed')::uuid) <> 5 then
    raise exception 'refused codes were not stored, or blocked calls were';
  end if;
  if (select count(*) from public.notifications where recipient_id = '21000000-0000-4000-8000-000000000001'
      and dedupe_key = 'pickup-code-blocked:' || current_setting('t.guessed')) <> 1 then
    raise exception 'patient was not notified exactly once';
  end if;
end;
$$;

set local role authenticated;
do $$
declare
  v_ph constant uuid := current_setting('t.ph_a')::uuid;
begin
  -- Malformed input and correct lookups are not guesses. Lookups and handovers share the pharmacy limit: 5 + 5 = 10.
  -- The tenth already says so.
  if public.find_reservation_by_code(v_ph, 'abcd') is not null or public.find_reservation_by_code(v_ph, null) is not null
    or public.find_reservation_by_code(v_ph, '3333')->>'id' is distinct from current_setting('t.later') then
    raise exception 'lookup rules changed';
  end if;
  for i in 1..4 loop
    if public.find_reservation_by_code(v_ph, '910' || i) is not null then
      raise exception 'wrong lookup % was blocked too early or found something', i;
    end if;
  end loop;
  if public.find_reservation_by_code(v_ph, '9105')->>'reason' is distinct from 'too-many-attempts'
    or public.find_reservation_by_code(v_ph, '9106')->>'reason' is distinct from 'too-many-attempts'
    or public.find_reservation_by_code(v_ph, '3333') is distinct from '{"reason":"too-many-attempts"}'::jsonb
    or public.hand_over_reservation(current_setting('t.later')::uuid, '3333') is distinct from 'too-many-attempts' then
    raise exception 'the pharmacy limit did not say so with the tenth code and stop the next';
  end if;

  -- The QR keeps working through both blocks, with the right token only.
  if public.hand_over_reservation(current_setting('t.qr')::uuid, repeat('0', 32)) is distinct from 'not-allowed'
    or public.hand_over_reservation(current_setting('t.qr')::uuid, current_setting('t.guessed_token')) is distinct from 'not-allowed'
    or public.hand_over_reservation(current_setting('t.qr')::uuid, current_setting('t.qr_token')) is distinct from 'ok'
    or public.hand_over_reservation(current_setting('t.guessed')::uuid, current_setting('t.guessed_token')) is distinct from 'ok' then
    raise exception 'QR handover failed or accepted a wrong token';
  end if;
end;
$$;

-- Another pharmacy has its own limit, and cannot use or guess against this one.
set local request.jwt.claims = '{"sub":"21000000-0000-4000-8000-000000000012","role":"authenticated"}';
do $$
begin
  if public.find_reservation_by_code(current_setting('t.ph_a')::uuid, '3333') is not null
    or public.hand_over_reservation(current_setting('t.later')::uuid, '9999') is distinct from 'not-allowed'
    or public.find_reservation_by_code(current_setting('t.ph_b')::uuid, '5555')->>'id' is distinct from current_setting('t.other')
    or public.hand_over_reservation(current_setting('t.other')::uuid, '5555') is distinct from 'ok' then
    raise exception 'one pharmacy affected another';
  end if;
end;
$$;

reset role;
do $$
begin
  if exists (select 1 from app_private.pickup_code_attempts where actor_id = '21000000-0000-4000-8000-000000000012') then
    raise exception 'a call without access was counted against the pharmacy';
  end if;
  -- The block lasts 15 minutes from the tenth wrong code, not from the first: spread them over 14 minutes.
  update app_private.pickup_code_attempts as a set created_at = clock_timestamp() - interval '14 minutes'
    - (select count(*) from app_private.pickup_code_attempts as b where b.pharmacy_id = a.pharmacy_id and b.id > a.id)
      * interval '90 seconds';
end;
$$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"21000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.hand_over_reservation(current_setting('t.later')::uuid, '3333') is distinct from 'too-many-attempts' then
    raise exception 'the block ended before 15 minutes';
  end if;
end;
$$;
reset role;
update app_private.pickup_code_attempts set created_at = created_at - interval '2 minutes';
set local role authenticated;
do $$
begin
  if public.find_reservation_by_code(current_setting('t.ph_a')::uuid, '9999') is not null
    or public.find_reservation_by_code(current_setting('t.ph_a')::uuid, '3333')->>'id' is distinct from current_setting('t.later')
    or public.hand_over_reservation(current_setting('t.later')::uuid, '3333') is distinct from 'ok' then
    raise exception 'typed codes did not work again after 15 minutes';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from cron.job where jobname = 'mjeku-clean-pickup-attempts' and active) <> 1 then
    raise exception 'old attempts are not cleaned up';
  end if;
end;
$$;

rollback;
