-- Editing the profile (public.update_my_profile) and finding the licence file (public.license_file), per role.
-- Run on a local or staging Mjeku database as the migration role. Everything is rolled back.
begin;
set local request.jwt.claim.sub = '';

insert into auth.users (id, email, raw_user_meta_data) values
  ('72000000-0000-4000-8000-000000000001', 'prof-patient@example.invalid', '{"name":"Arbër Demo"}'),
  ('72000000-0000-4000-8000-000000000002', 'prof-patient-b@example.invalid', '{"name":"Blerta Demo"}'),
  ('72000000-0000-4000-8000-000000000011', 'prof-pharmacy@example.invalid',
    '{"account_type":"pharmacy","responsible":"Drita Morina","pharmacyName":"Barnatorja Profil","address":"Rr. A","phone":"028 111 111","licenseNumber":"prof-p","licenseFile":"a.pdf"}'),
  ('72000000-0000-4000-8000-000000000021', 'prof-doctor@example.invalid',
    '{"account_type":"doctor","name":"Dr. Profil Prova","specialty":"Pediatre","clinic":"Ordinanca Profil","phone":"028 222 222","licenseNumber":"prof-d","licenseFile":"d.pdf"}'),
  ('72000000-0000-4000-8000-000000000031', 'prof-admin@example.invalid', '{"name":"Admin Prova"}');
update public.profiles set role = 'admin' where id = '72000000-0000-4000-8000-000000000031';
update public.provider_licenses set object_path = '72000000-0000-4000-8000-000000000011/test-a.pdf'
  where number = 'prof-p';

do $$
begin
  perform set_config('mjeku_test.ph', (select p.id::text from public.pharmacies as p
    where p.owner_id = '72000000-0000-4000-8000-000000000011'), true);
  perform set_config('mjeku_test.doc', (select d.id::text from public.doctors as d
    where d.owner_id = '72000000-0000-4000-8000-000000000021'), true);
  if has_function_privilege('anon', 'public.update_my_profile(text,text)', 'execute')
    or has_function_privilege('anon', 'public.license_file(public.provider_kind,uuid)', 'execute') then
    raise exception 'a guest can call the profile functions';
  end if;
end;
$$;

set local role authenticated;

-- A patient changes their own name and phone, and nothing else moves.
set local request.jwt.claims = '{"sub":"72000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.get_my_profile() ? 'phone' then raise exception 'a new patient has a phone'; end if;
  if public.update_my_profile('  ', '044 000 000') is distinct from 'missing-name' then raise exception 'empty name accepted'; end if;
  if public.update_my_profile('Arbër Hoxha', '12345') is distinct from 'invalid-phone' then raise exception 'short phone accepted'; end if;
  if public.update_my_profile('Arbër Hoxha', 'thirr 044 000 000') is distinct from 'invalid-phone' then raise exception 'words accepted as a phone'; end if;
  if public.update_my_profile(' Arbër Hoxha ', ' +383 44 000 000 ') is distinct from 'ok' then raise exception 'patient update failed'; end if;
  if public.get_my_profile()->>'name' is distinct from 'Arbër Hoxha'
    or public.get_my_profile()->>'phone' is distinct from '+383 44 000 000' then
    raise exception 'patient profile not saved';
  end if;
  -- Written and read in two statements: inside one, get_my_profile() still sees the profile from before the change.
  if public.update_my_profile('Arbër Hoxha', '') is distinct from 'ok' then raise exception 'removing the phone was refused'; end if;
  if public.get_my_profile() ? 'phone' then
    raise exception 'the phone could not be removed';
  end if;
  if public.license_file('pharmacy', current_setting('mjeku_test.ph')::uuid) is not null then
    raise exception 'a patient can find a licence';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"72000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
begin
  if public.get_my_profile()->>'name' is distinct from 'Blerta Demo' then raise exception 'another account changed'; end if;
end;
$$;

-- A doctor changes the phone patients call, never the verified name.
set local request.jwt.claims = '{"sub":"72000000-0000-4000-8000-000000000021","role":"authenticated"}';
do $$
begin
  if public.get_my_profile()->>'phone' is distinct from '028 222 222' then raise exception 'doctor phone missing'; end if;
  if public.update_my_profile('Dr. Tjetër Emër', '028 333 333') is distinct from 'not-allowed' then
    raise exception 'a doctor renamed a verified profile';
  end if;
  if public.update_my_profile('Dr. Profil Prova', '028 333 333') is distinct from 'ok' then raise exception 'the doctor phone was refused'; end if;
  if public.get_my_profile()->>'phone' is distinct from '028 333 333' then
    raise exception 'doctor phone not saved';
  end if;
  if public.license_file('doctor', current_setting('mjeku_test.doc')::uuid) is not null then
    raise exception 'a licence without a file has a path';
  end if;
  if public.license_file('pharmacy', current_setting('mjeku_test.ph')::uuid) is not null then
    raise exception 'a doctor can find another licence';
  end if;
end;
$$;

-- The pharmacy uses its own contact function, and finds its own file.
set local request.jwt.claims = '{"sub":"72000000-0000-4000-8000-000000000011","role":"authenticated"}';
do $$
begin
  if public.update_my_profile('Drita Morina', '044 111 111') is distinct from 'not-allowed' then
    raise exception 'a pharmacy changed its account here';
  end if;
  if public.get_my_profile()->>'phone' is distinct from '028 111 111' then raise exception 'pharmacy phone missing'; end if;
  if public.license_file('pharmacy', current_setting('mjeku_test.ph')::uuid)
    is distinct from '72000000-0000-4000-8000-000000000011/test-a.pdf' then
    raise exception 'the owner cannot find the file';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"72000000-0000-4000-8000-000000000031","role":"authenticated"}';
do $$
begin
  if public.license_file('pharmacy', current_setting('mjeku_test.ph')::uuid) is null then
    raise exception 'the admin cannot find the file';
  end if;
  if public.update_my_profile('Admin Tjetër', '') is distinct from 'ok' then raise exception 'admin update failed'; end if;
end;
$$;

reset role;
do $$
begin
  if exists (select 1 from public.doctors as d where d.id = current_setting('mjeku_test.doc')::uuid
    and d.name is distinct from 'Dr. Profil Prova') then
    raise exception 'the public name of the doctor changed';
  end if;
end;
$$;

rollback;
