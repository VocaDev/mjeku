-- pg_cron installs its scheduling API in the cron schema. The migration role
-- schedules the jobs and has exclusive access to the private entry points.
create extension if not exists pg_cron;

create function app_private.expire_due_reservations() returns integer
language plpgsql volatile set search_path = '' as $$
declare
  v_cutoff timestamptz := clock_timestamp();
  v_candidate record;
  v_r public.reservations;
  v_count integer := 0;
begin
  for v_candidate in
    select r.id, r.pharmacy_id, r.medicine_id from public.reservations as r
    where r.status = 'confirmed' and r.expires_at <= v_cutoff
    order by r.pharmacy_id, r.medicine_id, r.id
  loop
    -- Confirmation always creates this stock row before taking the reservation lock.
    -- Skip busy keys at either step so concurrent workers never wait on one another.
    perform 1 from public.pharmacy_stock as s where s.pharmacy_id = v_candidate.pharmacy_id
      and s.medicine_id = v_candidate.medicine_id for update skip locked;
    if not found then continue; end if;
    select * into v_r from public.reservations as r where r.id = v_candidate.id
      and r.status = 'confirmed' and r.expires_at <= v_cutoff for update skip locked;
    if not found then continue; end if;

    update public.reservations as r set status = 'expired', closed_at = r.expires_at
      where r.id = v_r.id returning r.* into v_r;
    perform app_private.reservation_notice(v_r, 'expired');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create function app_private.send_reminders() returns void
language plpgsql volatile set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_pickup record;
  v_visit record;
begin
  for v_pickup in
    select r.id, r.patient_id, r.code, r.expires_at, p.name from public.reservations as r
    join public.pharmacies as p on p.id = r.pharmacy_id
    where r.status = 'confirmed' and r.patient_id is not null and r.expires_at > v_now
      and r.expires_at <= v_now + interval '30 minutes'
      and not exists (select 1 from public.notifications as n where n.dedupe_key = 'pickup-reminder:' || r.id)
    order by r.expires_at, r.id for update of r skip locked
  loop
    perform app_private.notify(v_pickup.patient_id, 'info', 'Kujtesë për rezervimin',
      'Merre barin te ' || v_pickup.name || ' deri në ' || app_private.hhmm(v_pickup.expires_at) ||
      '. Kodi ' || v_pickup.code || '.', '/patient/reservation/' || v_pickup.id, 'pickup-reminder:' || v_pickup.id);
  end loop;

  for v_visit in
    select a.id, a.patient_id, a.starts_at, d.name from public.appointments as a
    join public.doctors as d on d.id = a.doctor_id
    where a.status = 'booked' and a.patient_id is not null and a.starts_at > v_now
      and a.starts_at <= v_now + interval '24 hours'
      and not exists (select 1 from public.notifications as n where n.dedupe_key = 'appointment-reminder:' || a.id)
    order by a.starts_at, a.id for update of a skip locked
  loop
    perform app_private.notify(v_visit.patient_id, 'info', 'Kujtesë për terminin',
      v_visit.name || ', ' || app_private.appointment_when(v_visit.starts_at) || '.',
      '/patient/mine', 'appointment-reminder:' || v_visit.id);
  end loop;
end;
$$;

select cron.schedule('mjeku-expire-reservations', '* * * * *', 'select app_private.expire_due_reservations()');
select cron.schedule('mjeku-send-reminders', '* * * * *', 'select app_private.send_reminders()');

-- Postgres Changes cannot RLS-filter DELETE events. This publication uses
-- INSERT/UPDATE only, including all changes clients must refetch (soft closes,
-- status transitions and read marks). This setting is publication-wide.
do $$
declare
  v_table text;
begin
  if not exists (select 1 from pg_catalog.pg_publication as p where p.pubname = 'supabase_realtime') then
    create publication supabase_realtime with (publish = 'insert, update');
  else
    alter publication supabase_realtime set (publish = 'insert, update');
  end if;
  foreach v_table in array array['reservations', 'medicine_requests', 'request_targets', 'notifications', 'appointments'] loop
    if not exists (select 1 from pg_catalog.pg_publication_tables as p
      where p.pubname = 'supabase_realtime' and p.schemaname = 'public' and p.tablename = v_table) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('licenses', 'licenses', false, 5242880, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy mjeku_license_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'licenses' and app_private.owns_license_folder(name));
create policy mjeku_license_read on storage.objects for select to authenticated
  using (bucket_id = 'licenses' and
    (app_private.owns_license_folder(name) or (select app_private.has_role('admin'))));

-- Restrict this bucket even if another Storage policy permits broader access.
-- Anon rules are separate so they do not need EXECUTE on private predicates.
create policy mjeku_license_anon_read on storage.objects as restrictive for select to anon
  using (bucket_id <> 'licenses');
create policy mjeku_license_anon_upload on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'licenses');
create policy mjeku_license_read_scope on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'licenses' or app_private.owns_license_folder(name) or (select app_private.has_role('admin')));
create policy mjeku_license_upload_scope on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'licenses' or app_private.owns_license_folder(name));
create policy mjeku_license_no_overwrite on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'licenses') with check (bucket_id <> 'licenses');
create policy mjeku_license_no_delete on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'licenses');

-- Dev only. An operator links an existing, normally signed-up patient profile.
-- This refuses to replace real provider links or to function without the demo fixtures.
create function app_private.link_demo_account(p_email text, p_role text) returns uuid
language plpgsql volatile set search_path = '' as $$
declare
  v_profile public.profiles;
  v_email text := lower(app_private.clean(p_email, 254));
  v_role text := app_private.clean(p_role, 20);
  v_ph constant uuid := '00000000-0000-4000-8000-000000000201';
  v_doc constant uuid := '00000000-0000-4000-8000-000000000301';
begin
  if v_role not in ('patient', 'pharmacy', 'doctor', 'admin') then
    raise exception using errcode = '22023', message = 'invalid demo role';
  end if;
  if not exists (select 1 from public.pharmacies as p where p.id = v_ph and p.retired_at is null)
    or not exists (select 1 from public.doctors as d where d.id = v_doc and d.retired_at is null) then
    raise exception 'demo fixtures are missing';
  end if;
  select p.* into strict v_profile from auth.users as u join public.profiles as p on p.id = u.id
    where lower(u.email) = v_email for update of p;
  if v_profile.role::text <> v_role and v_profile.role <> 'patient' then
    raise exception 'use a patient signup to link a demo role';
  end if;

  if v_role = 'pharmacy' then
    update public.pharmacies as p set owner_id = v_profile.id where p.id = v_ph
      and p.retired_at is null and (p.owner_id is null or p.owner_id = v_profile.id);
    if not found then raise exception 'demo pharmacy already linked'; end if;
  elsif v_role = 'doctor' then
    update public.doctors as d set owner_id = v_profile.id where d.id = v_doc
      and d.retired_at is null and (d.owner_id is null or d.owner_id = v_profile.id);
    if not found then raise exception 'demo doctor already linked'; end if;
  elsif v_role = 'patient' then
    perform app_private.notify(v_profile.id, 'info', 'Mirë se erdhe në Mjeku',
      'Këtu shfaqen njoftimet për rezervimet, kërkesat dhe terminet e tua.', null, 'demo-welcome:' || v_profile.id);
  elsif v_role = 'admin' then
    perform app_private.notify(v_profile.id, 'verification', 'Verifikim i ri', p.name || ' pret verifikim.',
      '/admin/verify', 'demo-verification:' || v_profile.id || ':' || p.id)
    from public.pharmacies as p
    where p.verification = 'pending' and p.id in (
      '00000000-0000-4000-8000-000000000207', '00000000-0000-4000-8000-000000000208');
  end if;

  update public.profiles as p set role = v_role::public.account_role where p.id = v_profile.id;
  return v_profile.id;
end;
$$;

revoke all on function app_private.expire_due_reservations(), app_private.send_reminders(),
  app_private.link_demo_account(text, text) from public, anon, authenticated;
