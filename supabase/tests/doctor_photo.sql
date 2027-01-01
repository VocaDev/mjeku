-- The doctor's photo: consent first, own file only, seen only for approved doctors, gone when taken back.
-- Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('76000000-0000-4000-8000-000000000001', 'dp-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('76000000-0000-4000-8000-000000000002', 'dp-a@example.invalid', '{"account_type":"doctor","name":"Dr. DP Një","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"DP-1","licenseFile":"a.pdf"}'),
  ('76000000-0000-4000-8000-000000000003', 'dp-b@example.invalid', '{"account_type":"doctor","name":"Dr. DP Dy","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"DP-2","licenseFile":"b.pdf"}'),
  ('76000000-0000-4000-8000-000000000004', 'dp-p@example.invalid', '{"name":"Pacient Prove"}');
update public.profiles set role = 'admin' where id = '76000000-0000-4000-8000-000000000001';
update public.doctors set location_confirmed = true, verification = 'verified' where name = 'Dr. DP Një';
update public.provider_licenses set decided_at = now(), decided_by = '76000000-0000-4000-8000-000000000001',
  registry_checked = true, address_checked = true where number = 'DP-1';
select set_config('t.a', (select id::text from public.doctors where name = 'Dr. DP Një'), true),
  set_config('t.b', (select id::text from public.doctors where name = 'Dr. DP Dy'), true);
insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, reason, status)
  select current_setting('t.a')::uuid, '76000000-0000-4000-8000-000000000004', 'Pacient Prove',
    d, d + interval '30 minutes', 30, 'kontroll', 'done' from (select now() - interval '10 days' as d) as x;

create function pg_temp.act(p_user int) returns void language sql as $$
  select set_config('request.jwt.claims', case when p_user is null then '{"role":"anon"}'
    else '{"sub":"76000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}' end, true)
$$;
create function pg_temp.upload(p_path text) returns boolean language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name) values ('doctor-photos', p_path);
  return true;
exception when insufficient_privilege then return false;
end;
$$;
create function pg_temp.sees(p_path text) returns boolean language sql as $$
  select exists (select 1 from storage.objects where bucket_id = 'doctor-photos' and name = p_path)
$$;
create function pg_temp.photo(p_doctor text) returns text language sql as $$
  select public.get_doctor(current_setting('t.' || p_doctor)::uuid)->>'photo'
$$;
create function pg_temp.listed() returns text language sql as $$
  select d->>'photo' from jsonb_array_elements(public.list_doctors()) as d where d->>'id' = current_setting('t.a')
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- The bucket itself: private, small, only pictures.
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'doctor-photos' and not public and file_size_limit = 524288
    and allowed_mime_types = array['image/jpeg','image/png']) then raise exception 'wrong bucket'; end if;
end;
$$;

set local role authenticated;
do $$
declare
  v_a constant text := current_setting('t.a');
  v_path text;
begin
  -- Nothing can be uploaded before the consent, not even to the doctor's own folder.
  perform pg_temp.act(2);
  if pg_temp.upload(v_a || '/pa-pelqim') then raise exception 'uploaded without a consent'; end if;
  if public.set_doctor_photo() <> 'not-allowed' then raise exception 'a photo without a consent'; end if;

  -- Only an approved doctor can agree.
  perform pg_temp.act(3);
  if public.agree_to_doctor_photo() is not null then raise exception 'a doctor in verification may upload'; end if;
  perform pg_temp.act(4);
  if public.agree_to_doctor_photo() is not null then raise exception 'a patient may upload'; end if;

  perform pg_temp.act(2);
  v_path := public.agree_to_doctor_photo();
  if v_path is null or v_path not like v_a || '/%' then raise exception 'wrong place: %', v_path; end if;
  perform set_config('t.first', v_path, true);
  if public.set_doctor_photo() <> 'not-allowed' then raise exception 'a photo without a file'; end if;
  -- Only that one place, and only for this doctor.
  if pg_temp.upload(v_a || '/tjeter') then raise exception 'uploaded to another name'; end if;
  perform pg_temp.act(3);
  if pg_temp.upload(v_path) then raise exception 'another doctor uploaded there'; end if;
  perform pg_temp.act(1);
  if pg_temp.upload(v_path) then raise exception 'the admin uploaded there'; end if;
  perform pg_temp.act(2);
  if not pg_temp.upload(v_path) then raise exception 'the doctor could not upload'; end if;

  -- Uploaded but not set yet: nobody else sees it.
  perform pg_temp.act(4);
  if pg_temp.sees(v_path) or pg_temp.photo('a') is not null then raise exception 'seen before it was set'; end if;
  perform pg_temp.act(2);
  if public.set_doctor_photo() <> 'ok' then raise exception 'the photo was not set'; end if;
  if public.set_doctor_photo() <> 'not-allowed' then raise exception 'set twice'; end if;
  if (public.get_doctor(v_a::uuid)->>'photoConsentAt')::bigint is null then raise exception 'the doctor does not see the consent'; end if;

  -- A patient sees it in the list, on the page and in the visits, but not when the consent was given.
  perform pg_temp.act(4);
  if not pg_temp.sees(v_path) or pg_temp.photo('a') is distinct from v_path or pg_temp.listed() is distinct from v_path
    or public.list_patient_appointments()->0->'doctor'->>'photo' is distinct from v_path then raise exception 'a patient does not see it'; end if;
  if public.get_doctor(v_a::uuid) ? 'photoConsentAt' then raise exception 'a patient sees the consent'; end if;
  -- Nobody writes over it, and only the doctor and the admin delete it.
  update storage.objects set name = v_a || '/tjeter' where name = v_path;
  if found then raise exception 'a patient changed it'; end if;
  if public.remove_doctor_photo(v_a::uuid) <> 'not-allowed' then raise exception 'a patient removed it'; end if;
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where name = v_path;
  if found then raise exception 'a patient deleted the file'; end if;
  perform pg_temp.act(3);
  delete from storage.objects where name = v_path;
  if found or public.remove_doctor_photo(v_a::uuid) <> 'not-allowed' then raise exception 'another doctor removed it'; end if;
  perform pg_temp.act(2);
  update storage.objects set name = v_a || '/tjeter' where name = v_path;
  if found then raise exception 'the file was written over'; end if;
end;
$$;

-- A guest.
set local role anon;
do $$
begin
  perform pg_temp.act(null);
  if not pg_temp.sees(current_setting('t.first')) or pg_temp.listed() is distinct from current_setting('t.first') then
    raise exception 'a guest does not see it'; end if;
  if pg_temp.upload(current_setting('t.a') || '/mysafir') then raise exception 'a guest uploaded'; end if;
end;
$$;

set local role authenticated;
do $$
declare
  v_a constant text := current_setting('t.a');
  v_first constant text := current_setting('t.first');
  v_path text;
  v_visit jsonb;
  v_consent bigint;
begin
  -- Another photo: the first stays until the second is set, then only the second is seen.
  -- The time of the consent belongs to the photo that is seen: an upload that fails does not change it.
  perform pg_temp.act(2);
  v_consent := (public.get_doctor(v_a::uuid)->>'photoConsentAt')::bigint;
  perform pg_sleep(0.01);
  v_path := public.agree_to_doctor_photo();
  if (public.get_doctor(v_a::uuid)->>'photoConsentAt')::bigint is distinct from v_consent or public.set_doctor_photo() <> 'not-allowed'
    or (public.get_doctor(v_a::uuid)->>'photoConsentAt')::bigint is distinct from v_consent then
    raise exception 'the old photo got the time of a new consent'; end if;
  if v_path = v_first or pg_temp.photo('a') is distinct from v_first then raise exception 'the first photo went too early'; end if;
  if not pg_temp.upload(v_path) or public.set_doctor_photo() <> 'ok' then raise exception 'the photo was not replaced'; end if;
  if (public.get_doctor(v_a::uuid)->>'photoConsentAt')::bigint <= v_consent then raise exception 'the new photo kept the old time'; end if;
  perform pg_temp.act(4);
  if pg_temp.photo('a') is distinct from v_path or pg_temp.sees(v_first) then raise exception 'the first photo is still seen'; end if;
  perform pg_temp.act(2);
  delete from storage.objects where name = v_first;
  if not found then raise exception 'the doctor could not delete the old file'; end if;

  -- Suspended: patients and guests don't see it, also not in an earlier visit. The doctor does. Restored: it is back.
  perform pg_temp.act(1);
  if public.suspend_provider('doctor', v_a::uuid, 'Prove') <> 'ok' then raise exception 'fixture: suspend'; end if;
  perform pg_temp.act(4);
  v_visit := public.list_patient_appointments()->0->'doctor';
  if v_visit->>'name' is null or v_visit ? 'photo' or pg_temp.sees(v_path) then raise exception 'seen while suspended'; end if;
  perform pg_temp.act(2);
  if pg_temp.photo('a') is distinct from v_path then raise exception 'the suspended doctor does not see it'; end if;
  if public.agree_to_doctor_photo() is not null then raise exception 'a suspended doctor may upload'; end if;
  perform pg_temp.act(1);
  if public.restore_provider('doctor', v_a::uuid) <> 'ok' then raise exception 'fixture: restore'; end if;
  perform pg_temp.act(4);
  if pg_temp.photo('a') is distinct from v_path then raise exception 'not back after the suspension'; end if;

  -- The admin removes it, and the doctor is told.
  perform pg_temp.act(1);
  if public.remove_doctor_photo(v_a::uuid) <> 'ok' then raise exception 'the admin could not remove it'; end if;
  if public.remove_doctor_photo(v_a::uuid) <> 'not-allowed' then raise exception 'removed twice'; end if;
  delete from storage.objects where name = v_path;
  if not found then raise exception 'the admin could not delete the file'; end if;
  perform pg_temp.act(2);
  if (select count(*) from public.notifications where recipient_id = v_a::uuid and title = 'Fotografia u hoq') <> 1 then
    raise exception 'the doctor was not told'; end if;

  -- The doctor takes the consent back: the photo is gone for everybody, and nothing more can be uploaded.
  v_path := public.agree_to_doctor_photo();
  if not pg_temp.upload(v_path) or public.set_doctor_photo() <> 'ok' then raise exception 'fixture: third photo'; end if;
  perform set_config('t.third', public.agree_to_doctor_photo(), true);
  if public.remove_doctor_photo(v_a::uuid) <> 'ok' then raise exception 'the doctor could not remove it'; end if;
  if pg_temp.photo('a') is not null or public.get_doctor(v_a::uuid) ? 'photoConsentAt' then raise exception 'the consent is still there'; end if;
  if pg_temp.upload(current_setting('t.third')) then raise exception 'uploaded after the consent was taken back'; end if;
  perform pg_temp.act(4);
  if pg_temp.photo('a') is not null or pg_temp.sees(v_path) then raise exception 'seen after it was removed'; end if;

  -- The account is deleted: the photo and the consent go with it.
  perform pg_temp.act(2);
  v_path := public.agree_to_doctor_photo();
  if not pg_temp.upload(v_path) or public.set_doctor_photo() <> 'ok' then raise exception 'fixture: last photo'; end if;
  if public.delete_my_account() <> 'ok' then raise exception 'fixture: delete the account'; end if;
  perform pg_temp.act(4);
  if pg_temp.sees(v_path) or public.list_patient_appointments()->0->'doctor' ? 'photo' then raise exception 'seen after the account was deleted'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from app_private.doctor_photos where doctor_id = current_setting('t.a')::uuid) then
    raise exception 'a consent outlived the account'; end if;
  if (select count(*) from public.audit_logs where action = 'remove-doctor-photo' and entity_id = current_setting('t.a')::uuid) <> 1 then
    raise exception 'the removal by the admin is not in the log'; end if;
end;
$$;
rollback;
