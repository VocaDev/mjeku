-- A doctor and a pharmacy delete their own accounts (public.delete_my_account). The patient case is in rules_and_rls.sql.
-- Run on a local or staging Mjeku database as the migration role. Everything is rolled back.
begin;
set local request.jwt.claim.sub = '';

insert into auth.users (id, email, raw_user_meta_data) values
  ('20000000-0000-4000-8000-000000000001', 'mjeku-del-patient@example.invalid', '{"name":"Arbër Demo"}'),
  ('20000000-0000-4000-8000-000000000011', 'mjeku-del-pharmacy@example.invalid',
    '{"account_type":"pharmacy","responsible":"Drita Morina","pharmacyName":"Test Barnatorja Fshirje","address":"Rr. A","licenseNumber":"del-p","licenseFile":"a.pdf"}'),
  ('20000000-0000-4000-8000-000000000012', 'mjeku-del-pharmacy-other@example.invalid',
    '{"account_type":"pharmacy","responsible":"Arben Zeqiri","pharmacyName":"Test Barnatorja Tjetër","address":"Rr. B","licenseNumber":"del-q","licenseFile":"b.pdf"}'),
  ('20000000-0000-4000-8000-000000000021', 'mjeku-del-doctor@example.invalid',
    '{"account_type":"doctor","name":"Arta Krasniqi","specialty":"Pediatre","clinic":"Test Ordinanca Fshirje","licenseNumber":"del-d","licenseFile":"d.pdf"}');

do $$
declare
  v_patient constant uuid := '20000000-0000-4000-8000-000000000001';
  v_ph uuid; v_other uuid; v_doc uuid; v_med uuid; v_med2 uuid;
  v_day timestamptz := date_trunc('day', now()) + interval '3 days 9 hours';
begin
  select p.id into strict v_ph from public.pharmacies as p where p.owner_id = '20000000-0000-4000-8000-000000000011';
  select p.id into strict v_other from public.pharmacies as p where p.owner_id = '20000000-0000-4000-8000-000000000012';
  select d.id into strict v_doc from public.doctors as d where d.owner_id = '20000000-0000-4000-8000-000000000021';
  perform set_config('mjeku_test.ph', v_ph::text, true), set_config('mjeku_test.other', v_other::text, true),
    set_config('mjeku_test.doc', v_doc::text, true);

  insert into public.medicines (name, strength, form, rx) values ('Bar prove fshirje', '10 mg', 'tableta', false)
    returning id into v_med;
  insert into public.medicines (name, strength, form, rx) values ('Bar prove fshirje', '20 mg', 'tableta', false)
    returning id into v_med2;
  insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty, updated_at, updated_by)
    values (v_ph, v_med, 5, now(), '20000000-0000-4000-8000-000000000011');

  insert into public.reservations (code, medicine_id, pharmacy_id, patient_id, patient_name, for_whom, status,
      created_at, confirmed_at, expires_at, closed_at) values
    ('1111', v_med, v_ph, v_patient, 'Arbër Demo', 'self', 'pending', now(), null, null, null),
    ('2222', v_med2, v_ph, v_patient, 'Arbër Demo', 'self', 'confirmed', now(), now(), now() + interval '2 hours', null),
    ('3333', v_med, v_ph, v_patient, 'Arbër Demo', 'self', 'picked', now() - interval '3 days', now() - interval '3 days',
      now() - interval '3 days' + interval '2 hours', now() - interval '3 days' + interval '1 hour'),
    ('4444', v_med, v_other, v_patient, 'Arbër Demo', 'self', 'pending', now(), null, null, null);

  insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, reason, status) values
    (v_doc, v_patient, 'Arbër Demo', v_day, v_day + interval '30 minutes', 30, 'kontroll', 'booked'),
    (v_doc, v_patient, 'Arbër Demo', v_day - interval '10 days', v_day - interval '10 days' + interval '30 minutes', 30, 'e kaluar', 'done');

  insert into public.favorites (profile_id, kind, target_id, doctor_id) values (v_patient, 'doctor', v_doc, v_doc);
  insert into public.favorites (profile_id, kind, target_id, pharmacy_id) values (v_patient, 'pharmacy', v_ph, v_ph);
end;
$$;

-- The doctor.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
begin
  if public.delete_my_account() is distinct from 'ok' then raise exception 'doctor deletion failed'; end if;
end;
$$;
reset role;
do $$
declare
  v_patient constant uuid := '20000000-0000-4000-8000-000000000001';
  v_doc uuid := current_setting('mjeku_test.doc')::uuid;
begin
  if exists (select 1 from auth.users as u where u.id = '20000000-0000-4000-8000-000000000021')
    or exists (select 1 from public.profiles as p where p.id = '20000000-0000-4000-8000-000000000021') then
    raise exception 'the doctor can still sign in';
  end if;
  if not exists (select 1 from public.doctors as d where d.id = v_doc and d.retired_at is not null and d.owner_id is null)
    or exists (select 1 from jsonb_array_elements(public.list_doctors()) as x where x->>'id' = v_doc::text) then
    raise exception 'a deleted doctor is still public';
  end if;
  if exists (select 1 from public.provider_licenses as l where l.doctor_id = v_doc)
    or exists (select 1 from public.favorites as f where f.doctor_id = v_doc) then
    raise exception 'the licence or the favourites of a deleted doctor remain';
  end if;
  if (select count(*) from public.appointments as a where a.doctor_id = v_doc and a.status = 'cancelled' and a.starts_at > now()) <> 1
    or (select count(*) from public.appointments as a where a.doctor_id = v_doc and a.status = 'done' and a.patient_id = v_patient) <> 1 then
    raise exception 'doctor deletion must cancel the coming appointment and keep the past one';
  end if;
  if (select count(*) from public.notifications as n where n.recipient_id = v_patient and n.kind = 'appointment') <> 1 then
    raise exception 'the patient was not told about the cancelled appointment';
  end if;
end;
$$;

-- The pharmacy.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.delete_my_account() is distinct from 'ok' then raise exception 'pharmacy deletion failed'; end if;
end;
$$;
reset role;
do $$
declare
  v_patient constant uuid := '20000000-0000-4000-8000-000000000001';
  v_ph uuid := current_setting('mjeku_test.ph')::uuid;
begin
  if exists (select 1 from auth.users as u where u.id = '20000000-0000-4000-8000-000000000011')
    or not exists (select 1 from public.pharmacies as p where p.id = v_ph and p.retired_at is not null
      and p.owner_id is null and not p.on_duty) then
    raise exception 'the pharmacy account or its public profile remains';
  end if;
  if exists (select 1 from public.provider_licenses as l where l.pharmacy_id = v_ph)
    or exists (select 1 from public.favorites as f where f.pharmacy_id = v_ph) then
    raise exception 'the licence or the favourites of a deleted pharmacy remain';
  end if;
  if (select count(*) from public.reservations as r where r.pharmacy_id = v_ph and r.status = 'cancelled') <> 2
    or (select count(*) from public.reservations as r where r.pharmacy_id = v_ph and r.status = 'picked') <> 1
    or (select r.status from public.reservations as r where r.pharmacy_id = current_setting('mjeku_test.other')::uuid)
      is distinct from 'pending' then
    raise exception 'pharmacy deletion must cancel only its own open reservations';
  end if;
  if (select count(*) from public.notifications as n where n.recipient_id = v_patient and n.kind = 'reservation') <> 2 then
    raise exception 'the patient was not told about both cancelled reservations';
  end if;
  if not exists (select 1 from auth.users as u where u.id = v_patient) then
    raise exception 'deleting a provider removed a patient';
  end if;
end;
$$;

rollback;
