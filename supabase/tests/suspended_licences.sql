-- A suspended profile that is deleted leaves its licence for the admin. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('73000000-0000-4000-8000-000000000001', 'sl-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('73000000-0000-4000-8000-000000000002', 'sl-a@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"SL Pezulluar","address":"Rruga 1","phone":"1","licenseNumber":"SL-0000 77","licenseFile":"a.pdf"}'),
  ('73000000-0000-4000-8000-000000000003', 'sl-b@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"SL Rregullt","address":"Rruga 2","phone":"2","licenseNumber":"SL-0000-88","licenseFile":"b.pdf"}');
update public.profiles set role = 'admin' where id = '73000000-0000-4000-8000-000000000001';
update public.pharmacies set location_confirmed = true where name like 'SL %';
-- An approval needs a licence file; these fixtures have none in Storage.
update public.provider_licenses set object_path = 'prove/' || file_name where object_path is null;

create function pg_temp.act(p_user int) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"73000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.ph(p_name text) returns uuid language sql as $$ select id from public.pharmacies where name = p_name $$;
create function pg_temp.before(p_kind text, p_name text) returns jsonb language sql as $$
  select i->'suspendedBefore' from jsonb_array_elements(public.list_verifications('pending')) as i
    where i->>'kind' = p_kind and i->>'name' = p_name
$$;

do $$
begin
  perform pg_temp.act(1);
  if public.approve_verification('pharmacy', pg_temp.ph('SL Pezulluar'), true, true, public.license_file('pharmacy', pg_temp.ph('SL Pezulluar'))) <> 'ok'
    or public.approve_verification('pharmacy', pg_temp.ph('SL Rregullt'), true, true, public.license_file('pharmacy', pg_temp.ph('SL Rregullt'))) <> 'ok'
    or public.suspend_provider('pharmacy', pg_temp.ph('SL Pezulluar'), 'Licenca u tërhoq') <> 'ok' then
    raise exception 'fixture: not suspended';
  end if;

  -- A second account with the same licence, while the first is still there and suspended.
  insert into auth.users (id, email, raw_user_meta_data) values
    ('73000000-0000-4000-8000-000000000004', 'sl-c@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"SL Dytë","address":"Rruga 1","phone":"1","licenseNumber":"sl000077","licenseFile":"c.pdf"}');
  if pg_temp.before('pharmacy', 'SL Dytë')->>'reason' is distinct from 'Licenca u tërhoq' then
    raise exception 'a licence that is suspended now was not shown';
  end if;
  if public.get_verification('pharmacy', pg_temp.ph('SL Pezulluar')) ? 'suspendedBefore' then
    raise exception 'a profile was compared with itself';
  end if;

  perform pg_temp.act(2);
  if public.delete_my_account() <> 'ok' then raise exception 'a suspended pharmacy could not delete its account'; end if;
  perform pg_temp.act(3);
  if public.delete_my_account() <> 'ok' then raise exception 'fixture: not deleted'; end if;

  perform pg_temp.act(1);
  if pg_temp.before('pharmacy', 'SL Dytë') is distinct from (
    select jsonb_build_object('name', 'SL Pezulluar', 'reason', 'Licenca u tërhoq', 'at', app_private.ms(suspended_at))
      from app_private.suspended_licenses where name = 'SL Pezulluar') or pg_temp.before('pharmacy', 'SL Dytë') is null then
    raise exception 'the suspension was lost with the account: %', pg_temp.before('pharmacy', 'SL Dytë');
  end if;

  -- Not for a licence that was never suspended, nor for a doctor with the same number.
  insert into auth.users (id, email, raw_user_meta_data) values
    ('73000000-0000-4000-8000-000000000005', 'sl-d@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"SL Tretë","address":"Rruga 2","phone":"2","licenseNumber":"SL-0000-88","licenseFile":"d.pdf"}'),
    ('73000000-0000-4000-8000-000000000006', 'sl-e@example.invalid', '{"account_type":"doctor","name":"SL Mjek","specialty":"Pediatre","clinic":"K","address":"Rruga 3","phone":"3","licenseNumber":"SL-0000-77","licenseFile":"e.pdf"}');
  if pg_temp.before('pharmacy', 'SL Tretë') is not null or exists (select 1 from app_private.suspended_licenses where name = 'SL Rregullt') then
    raise exception 'a profile in good standing left a record';
  end if;
  if pg_temp.before('doctor', 'SL Mjek') is not null then raise exception 'a doctor matched a pharmacy'; end if;

  -- The owner of the new profile is not told, and nobody but the admin reads the queue.
  perform pg_temp.act(4);
  if public.list_verifications('pending') <> '[]'::jsonb then raise exception 'a pharmacy read the queue'; end if;
  if has_table_privilege('authenticated', 'app_private.suspended_licenses', 'select')
    or has_function_privilege('authenticated', 'app_private.suspended_before(public.provider_kind, text, uuid)', 'execute') then
    raise exception 'the record is not private';
  end if;

  -- After 2 years it no longer counts, and the job deletes it.
  perform pg_temp.act(1);
  update app_private.suspended_licenses set deleted_at = now() - interval '2 years 1 day';
  if pg_temp.before('pharmacy', 'SL Dytë') is not null then raise exception 'the record outlived 2 years'; end if;
  if (select count(*) from cron.job where jobname = 'mjeku-forget-suspensions' and active) <> 1 then raise exception 'no cleanup job'; end if;
end;
$$;

rollback;
