-- A refused pharmacy or doctor sends the licence again. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('75000000-0000-4000-8000-000000000001', 'rl-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('75000000-0000-4000-8000-000000000002', 'rl-a@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"RL Barnatore","address":"Rruga 1","phone":"1","licenseNumber":"RL-1","licenseFile":"a.pdf"}'),
  ('75000000-0000-4000-8000-000000000003', 'rl-d@example.invalid', '{"account_type":"doctor","name":"Dr. RL","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"RL-2","licenseFile":"b.pdf"}'),
  ('75000000-0000-4000-8000-000000000004', 'rl-p@example.invalid', '{"name":"Pacient Prove"}'),
  ('75000000-0000-4000-8000-000000000005', 'rl-b@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"RL Tjeter","address":"Rruga 2","phone":"2","licenseNumber":"RL-3","licenseFile":"c.pdf"}'),
  ('75000000-0000-4000-8000-000000000006', 'rl-e@example.invalid', '{"account_type":"doctor","name":"Dr. RL Tjeter","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"RL-4","licenseFile":"d.pdf"}');
update public.profiles set role = 'admin' where id = '75000000-0000-4000-8000-000000000001';
update public.pharmacies set location_confirmed = true where name like 'RL %';
update public.doctors set location_confirmed = true where name = 'Dr. RL';

create function pg_temp.act(p_user int) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"75000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.file(p_user int, p_name text) returns text language sql as $$
  select '75000000-0000-4000-8000-00000000000' || p_user || '/' || p_name
$$;
create function pg_temp.ph(p_name text) returns uuid language sql as $$ select id from public.pharmacies where name = p_name $$;
create function pg_temp.doc() returns uuid language sql as $$ select id from public.doctors where name = 'Dr. RL' $$;
create function pg_temp.status(p_name text) returns text language sql as $$
  select verification::text from public.pharmacies where name = p_name
$$;

insert into storage.objects (bucket_id, name) select 'licenses', pg_temp.file(u, f)
  from (values (2, 'old.pdf'), (2, 'new.pdf'), (2, 'third.pdf'), (3, 'new.pdf'), (4, 'new.pdf'), (5, 'new.pdf')) as x(u, f);

do $$
declare
  v_ph uuid := pg_temp.ph('RL Barnatore');
  v_item jsonb;
  v_l public.provider_licenses;
  v_told bigint;
begin
  -- In the queue there is nothing to send again.
  perform pg_temp.act(2);
  if public.set_license_file(pg_temp.file(2, 'old.pdf')) <> 'ok' then raise exception 'fixture: file'; end if;
  if public.resubmit_license('RL-9', pg_temp.file(2, 'new.pdf')) <> 'not-allowed' then raise exception 'sent again while it waits'; end if;

  perform pg_temp.act(1);
  if public.get_verification('pharmacy', pg_temp.ph('RL Tjeter')) ? 'refusedBefore' then raise exception 'a first registration shows a refusal'; end if;
  if public.reject_verification('pharmacy', v_ph, 'Numri nuk është në regjistër') <> 'ok'
    or public.reject_verification('pharmacy', pg_temp.ph('RL Tjeter'), 'Tjetër arsye') <> 'ok'
    or public.reject_verification('doctor', (select id from public.doctors where name = 'Dr. RL Tjeter'), 'Tjetër arsye') <> 'ok'
    or public.reject_verification('doctor', pg_temp.doc(), 'Licenca nuk lexohet') <> 'ok' then raise exception 'fixture: reject'; end if;

  -- Not with a bad number, a missing file, somebody else's file, or another account. Nothing changes.
  perform pg_temp.act(2);
  if public.resubmit_license('   ', pg_temp.file(2, 'new.pdf')) <> 'invalid-number'
    or public.resubmit_license(null, pg_temp.file(2, 'new.pdf')) <> 'invalid-number'
    or public.resubmit_license(repeat('9', 101), pg_temp.file(2, 'new.pdf')) <> 'invalid-number' then raise exception 'a bad number was taken'; end if;
  if public.resubmit_license('RL-9', pg_temp.file(2, 'missing.pdf')) <> 'not-allowed'
    or public.resubmit_license('RL-9', pg_temp.file(3, 'new.pdf')) <> 'not-allowed'
    or public.resubmit_license('RL-9', null) <> 'not-allowed' then raise exception 'a file that is missing or not theirs was taken'; end if;
  perform pg_temp.act(4);
  if public.resubmit_license('RL-9', pg_temp.file(4, 'new.pdf')) <> 'not-allowed' then raise exception 'a patient sent a licence'; end if;
  if pg_temp.status('RL Barnatore') <> 'rejected' then raise exception 'a refused try changed the profile'; end if;

  -- The pharmacy sends it: back in the queue, with the new number and file, and every admin is told once.
  select count(*) into v_told from public.notifications where recipient_id = '75000000-0000-4000-8000-000000000001';
  perform pg_temp.act(2);
  if public.resubmit_license('  RL-9 ', pg_temp.file(2, 'new.pdf')) <> 'ok' then raise exception 'a refused pharmacy could not send it again'; end if;
  if public.resubmit_license('RL-10', pg_temp.file(2, 'third.pdf')) <> 'not-allowed' then raise exception 'a second tap was taken'; end if;
  select * into strict v_l from public.provider_licenses where pharmacy_id = v_ph;
  if pg_temp.status('RL Barnatore') <> 'pending' or v_l.number <> 'RL-9' or v_l.object_path <> pg_temp.file(2, 'new.pdf')
    or v_l.file_name <> 'new.pdf' or v_l.decided_at is not null or v_l.note is not null or v_l.submitted_at <= now() then
    raise exception 'wrong licence row: %', to_jsonb(v_l);
  end if;
  if (select count(*) from public.notifications where recipient_id = '75000000-0000-4000-8000-000000000001') <> v_told + 1
    then raise exception 'the admin was not told once'; end if;
  if (select details->>'oldFile' from public.audit_logs where action = 'resubmit-license' and entity_id = v_ph)
    is distinct from pg_temp.file(2, 'old.pdf') then raise exception 'the old file was lost'; end if;
  -- Only its own profile.
  if (select verification from public.doctors where id = pg_temp.doc()) <> 'rejected' or pg_temp.status('RL Tjeter') <> 'rejected' then raise exception 'another profile changed'; end if;
  -- Still hidden from patients until the admin approves it.
  perform pg_temp.act(4);
  if exists (select 1 from public.pharmacies as p where p.id = v_ph and p.verification = 'verified') then raise exception 'shown before approval'; end if;

  -- The admin sees why it was refused. A second refusal replaces the first; after approval it is gone from the list.
  perform pg_temp.act(1);
  select i into v_item from jsonb_array_elements(public.list_verifications('pending')) as i where i->>'id' = v_ph::text;
  if v_item->'refusedBefore'->>'reason' is distinct from 'Numri nuk është në regjistër' or v_item->'refusedBefore'->>'at' is null
    or v_item ? 'note' or v_item->>'licenseNumber' <> 'RL-9' then raise exception 'wrong item: %', v_item; end if;
  if public.reject_verification('pharmacy', v_ph, 'Skedari nuk lexohet') <> 'ok' then raise exception 'could not refuse again'; end if;
  if public.get_verification('pharmacy', v_ph) ? 'refusedBefore' then raise exception 'two reasons at once'; end if;
  perform pg_temp.act(2);
  if public.resubmit_license('RL-9', pg_temp.file(2, 'third.pdf')) <> 'ok' then raise exception 'could not send it a third time'; end if;
  perform pg_temp.act(1);
  if public.get_verification('pharmacy', v_ph)->'refusedBefore'->>'reason' <> 'Skedari nuk lexohet' then raise exception 'an old reason is shown'; end if;
  if public.approve_verification('pharmacy', v_ph, true, true, public.license_file('pharmacy', v_ph)) <> 'ok' then raise exception 'could not approve it'; end if;
  if public.get_verification('pharmacy', v_ph) ? 'refusedBefore' then raise exception 'the refusal is shown after approval'; end if;

  -- Neither a verified nor a suspended profile goes back to the queue by itself.
  perform pg_temp.act(2);
  if public.resubmit_license('RL-9', pg_temp.file(2, 'new.pdf')) <> 'not-allowed' then raise exception 'a verified profile was sent again'; end if;
  perform pg_temp.act(1);
  if public.suspend_provider('pharmacy', v_ph, 'Licenca u tërhoq') <> 'ok' then raise exception 'fixture: suspend'; end if;
  perform pg_temp.act(2);
  if public.resubmit_license('RL-9', pg_temp.file(2, 'new.pdf')) <> 'not-allowed' then raise exception 'a suspension was avoided'; end if;
  if pg_temp.status('RL Barnatore') <> 'suspended' then raise exception 'a suspended profile changed'; end if;

  -- The doctor, and a deleted account.
  perform pg_temp.act(3);
  if public.resubmit_license('RL-22', pg_temp.file(3, 'new.pdf')) <> 'ok' then raise exception 'a refused doctor could not send it again'; end if;
  if (select verification from public.doctors where id = pg_temp.doc()) <> 'pending' then raise exception 'the doctor is not in the queue'; end if;
  if (select verification from public.doctors where name = 'Dr. RL Tjeter') <> 'rejected' then raise exception 'another doctor changed'; end if;
  perform pg_temp.act(1);
  if public.reject_verification('doctor', pg_temp.doc(), 'Jo') <> 'ok' then raise exception 'fixture: reject'; end if;
  update public.doctors set retired_at = now() where id = pg_temp.doc();
  perform pg_temp.act(3);
  if public.resubmit_license('RL-22', pg_temp.file(3, 'new.pdf')) <> 'not-allowed' then raise exception 'a closed profile was sent again'; end if;

  if has_function_privilege('anon', 'public.resubmit_license(text, text)', 'execute')
    or has_function_privilege('authenticated', 'app_private.verification_items()', 'execute') then raise exception 'wrong grants'; end if;
end;
$$;

rollback;
