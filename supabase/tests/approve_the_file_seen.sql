-- An approval is only for the licence file the admin opened, and a refused file never comes back. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('78000000-0000-4000-8000-000000000001', 'af-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('78000000-0000-4000-8000-000000000002', 'af-ph@example.invalid', '{"account_type":"pharmacy","responsible":"F","pharmacyName":"AF Barnatore","address":"Rruga 1","phone":"1","licenseNumber":"AF-1","licenseFile":"a.pdf"}'),
  ('78000000-0000-4000-8000-000000000003', 'af-doc@example.invalid', '{"account_type":"doctor","name":"Dr. AF","specialty":"Mjeke familjare","clinic":"Klinika","address":"Rruga 1","phone":"1","licenseNumber":"AF-2","licenseFile":"b.pdf"}');
update public.profiles set role = 'admin' where id = '78000000-0000-4000-8000-000000000001';

create function pg_temp.act(p_user int) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-00000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.file(p_user int, p_name text) returns text language sql as $$
  select '78000000-0000-4000-8000-00000000000' || p_user || '/' || p_name
$$;
select set_config('t.pharmacy', (select id::text from public.pharmacies where name = 'AF Barnatore'), true),
  set_config('t.doctor', (select id::text from public.doctors where name = 'Dr. AF'), true);
insert into storage.objects (bucket_id, name) select 'licenses', pg_temp.file(u, f)
  from generate_series(2, 3) as u, unnest(array['a.pdf', 'b.pdf', 'c.pdf']) as f;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
do $$
declare
  v_kind public.provider_kind;
  v_user integer;
  v_id uuid;
  v_seen text;
begin
  foreach v_kind in array array['pharmacy', 'doctor']::public.provider_kind[] loop
    v_user := case v_kind when 'pharmacy' then 2 else 3 end;
    v_id := current_setting('t.' || v_kind)::uuid;
    perform pg_temp.act(v_user);
    if public.set_license_file(pg_temp.file(v_user, 'a.pdf')) <> 'ok' then raise exception 'fixture: file'; end if;

    -- What is missing comes first: the location.
    perform pg_temp.act(1);
    v_seen := public.license_file(v_kind, v_id);
    if public.approve_verification(v_kind, v_id, true, true, null) <> 'needs-location' then raise exception '%: the location is not first', v_kind; end if;
    if public.set_profile_location(v_kind, v_id, 42.89, 20.86) <> 'ok' then raise exception 'fixture: location'; end if;

    -- The owner replaces the file after the admin opened it.
    perform pg_temp.act(v_user);
    if public.set_license_file(pg_temp.file(v_user, 'b.pdf')) <> 'ok' then raise exception '%: a waiting owner could not correct the file', v_kind; end if;
    perform pg_temp.act(1);
    if public.approve_verification(v_kind, v_id, true, true, v_seen) <> 'license-changed' then raise exception '%: a file nobody saw was approved', v_kind; end if;
    if public.approve_verification(v_kind, v_id, true, true) <> 'license-changed'
      or public.approve_verification(v_kind, v_id, true, true, '') <> 'license-changed' then raise exception '%: approved without saying which file', v_kind; end if;
    if public.approve_verification(v_kind, v_id, true, false, v_seen) <> 'not-allowed' then raise exception '%: approved without a check', v_kind; end if;
    if public.get_verification(v_kind, v_id)->>'status' <> 'pending' then raise exception '%: a refused approval changed the profile', v_kind; end if;
    -- The owner can't approve, with the right file or another.
    perform pg_temp.act(v_user);
    if public.approve_verification(v_kind, v_id, true, true, pg_temp.file(v_user, 'b.pdf')) <> 'not-allowed'
      or public.approve_verification(v_kind, v_id, true, true, v_seen) <> 'not-allowed' then raise exception '%: the owner approved', v_kind; end if;

    -- A refusal needs no file. The refused one does not come back: not at once, not while the next one waits, not after it.
    perform pg_temp.act(1);
    if public.reject_verification(v_kind, v_id, 'Nuk lexohet') <> 'ok' then raise exception '%: could not refuse', v_kind; end if;
    perform pg_temp.act(v_user);
    if public.resubmit_license('AF-9', pg_temp.file(v_user, 'b.pdf')) <> 'not-allowed' then raise exception '%: the refused file was sent at once', v_kind; end if;
    if public.resubmit_license('AF-9', pg_temp.file(v_user, 'c.pdf')) <> 'ok' then raise exception '%: a new file was not taken', v_kind; end if;
    if public.set_license_file(pg_temp.file(v_user, 'b.pdf')) <> 'not-allowed' then raise exception '%: the refused file came back while waiting', v_kind; end if;
    if public.set_license_file(pg_temp.file(v_user, 'a.pdf')) <> 'ok' then raise exception '%: a file nobody refused was not taken', v_kind; end if;
    perform pg_temp.act(1);
    if public.reject_verification(v_kind, v_id, 'Ka skaduar') <> 'ok' then raise exception '%: could not refuse again', v_kind; end if;
    perform pg_temp.act(v_user);
    if public.resubmit_license('AF-9', pg_temp.file(v_user, 'b.pdf')) <> 'not-allowed' then raise exception '%: the first refused file was sent after the second', v_kind; end if;
    if public.resubmit_license('AF-9', pg_temp.file(v_user, 'c.pdf')) <> 'ok' then raise exception '%: fixture: last file', v_kind; end if;

    -- The one that was opened is approved, once.
    perform pg_temp.act(1);
    if public.approve_verification(v_kind, v_id, true, true, public.license_file(v_kind, v_id)) <> 'ok' then raise exception '%: the file that was seen was not approved', v_kind; end if;
    if public.approve_verification(v_kind, v_id, true, true, 'tjeter') <> 'not-allowed' then raise exception '%: approved twice', v_kind; end if;
    if public.get_verification(v_kind, v_id)->>'status' <> 'verified' then raise exception '%: not approved', v_kind; end if;
  end loop;
end;
$$;
reset role;

-- The old way, which did not say which file, is gone.
do $$
begin
  if (select count(*) from pg_proc as p where p.proname = 'approve_verification') <> 1 then raise exception 'two ways to approve'; end if;
  if has_function_privilege('anon', 'public.approve_verification(public.provider_kind, uuid, boolean, boolean, text)', 'execute')
    or has_function_privilege('authenticated', 'app_private.refused_file(uuid, text)', 'execute') then raise exception 'too many may run it'; end if;
end;
$$;

rollback;
