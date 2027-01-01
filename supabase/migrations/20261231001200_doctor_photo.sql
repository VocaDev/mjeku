-- A doctor's photo, only with their consent. Patients and guests see it in place of the initials, only while the
-- profile is approved. The bucket is private: every picture is read through a signed link, so these rules always hold.
-- The app makes the picture small and square and takes the location and all other file data out before it is sent.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('doctor-photos', 'doctor-photos', false, 524288, array['image/jpeg','image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- One row per doctor who agreed. Taking the photo or the consent back deletes the row.
create table app_private.doctor_photos (
  doctor_id uuid primary key references public.doctors(id) on delete cascade,
  -- The photo people see, and when the doctor agreed to this one. Always both or neither.
  path text unique,
  consent_at timestamptz,
  -- Where the next file may go. Without a consent there is no such place, so nothing can be uploaded.
  upload_path text unique,
  check ((path is null) = (consent_at is null))
);
alter table app_private.doctor_photos enable row level security;
revoke all on app_private.doctor_photos from public, anon, authenticated;

create function app_private.owns_photo(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.has_role('doctor') and exists (select 1 from public.doctors as d
    where d.owner_id = auth.uid() and d.retired_at is null and d.id::text = split_part(p_path, '/', 1))
$$;

create function app_private.can_upload_photo(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.has_role('doctor') and exists (select 1 from app_private.doctor_photos as ph
    join public.doctors as d on d.id = ph.doctor_id
    where ph.upload_path = p_path and d.owner_id = auth.uid() and d.verification = 'verified' and d.retired_at is null)
$$;

create function app_private.can_see_photo(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app_private.doctor_photos as ph join public.doctors as d on d.id = ph.doctor_id
      where ph.path = p_path and d.verification = 'verified' and d.retired_at is null)
    or app_private.owns_photo(p_path) or app_private.has_role('admin')
$$;

revoke all on function app_private.owns_photo(text), app_private.can_upload_photo(text), app_private.can_see_photo(text)
  from public, anon, authenticated;
grant execute on function app_private.owns_photo(text), app_private.can_upload_photo(text) to authenticated;
grant execute on function app_private.can_see_photo(text) to anon, authenticated;

create policy mjeku_photo_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'doctor-photos' and app_private.can_see_photo(name));
create policy mjeku_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'doctor-photos' and app_private.can_upload_photo(name));
create policy mjeku_photo_delete on storage.objects for delete to authenticated
  using (bucket_id = 'doctor-photos' and (app_private.owns_photo(name) or (select app_private.has_role('admin'))));

-- As for the licences: these hold even if another Storage policy permits broader access.
create policy mjeku_photo_read_scope on storage.objects as restrictive for select to anon, authenticated
  using (bucket_id <> 'doctor-photos' or app_private.can_see_photo(name));
create policy mjeku_photo_anon_upload on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'doctor-photos');
create policy mjeku_photo_upload_scope on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'doctor-photos' or app_private.can_upload_photo(name));
create policy mjeku_photo_no_overwrite on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'doctor-photos') with check (bucket_id <> 'doctor-photos');
create policy mjeku_photo_anon_delete on storage.objects as restrictive for delete to anon
  using (bucket_id <> 'doctor-photos');
create policy mjeku_photo_delete_scope on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'doctor-photos' or app_private.owns_photo(name) or (select app_private.has_role('admin')));

-- The doctor agrees to a new photo and gets the only place where its file may go, or null when this person may not have a
-- photo. A photo that is already there stays until set_doctor_photo, with the time of its own consent: the upload can fail.
create function public.agree_to_doctor_photo() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_doctor uuid;
  v_path text;
begin
  if v_actor.role <> 'doctor' then return null; end if;
  select d.id into v_doctor from public.doctors as d
    where d.owner_id = v_actor.id and d.verification = 'verified' and d.retired_at is null for no key update;
  if v_doctor is null then return null; end if;
  insert into app_private.doctor_photos as ph (doctor_id, upload_path)
    values (v_doctor, v_doctor || '/' || gen_random_uuid())
    on conflict (doctor_id) do update set upload_path = excluded.upload_path
    returning ph.upload_path into v_path;
  return v_path;
end;
$$;

-- The uploaded file becomes the photo people see, with the time of its consent. The app deletes the old file.
create function public.set_doctor_photo() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'doctor' then return 'not-allowed'; end if;
  update app_private.doctor_photos as ph set path = ph.upload_path, consent_at = clock_timestamp(), upload_path = null
    from public.doctors as d
    where d.id = ph.doctor_id and d.owner_id = v_actor.id and d.verification = 'verified' and d.retired_at is null
      and exists (select 1 from storage.objects as o where o.bucket_id = 'doctor-photos' and o.name = ph.upload_path);
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

-- The doctor takes the photo, and with it the consent, back; also while suspended. The admin can remove an unsuitable
-- one, and the doctor is told. From here on nobody else can open the file, and the app deletes it right after.
create function public.remove_doctor_photo(p_doctor_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if p_doctor_id is null or not (v_actor.role = 'admin' or app_private.owns_doctor(p_doctor_id)) then return 'not-allowed'; end if;
  delete from app_private.doctor_photos as ph where ph.doctor_id = p_doctor_id;
  if v_actor.role = 'admin' then
    if not found then return 'not-allowed'; end if;
    perform app_private.notify(p_doctor_id, 'verification', 'Fotografia u hoq',
      'Administratori e hoqi fotografinë tënde. Mund të vendosësh një tjetër te Profili.', '/doctor/profile');
    insert into public.audit_logs (actor_id, action, entity_id) values (v_actor.id, 'remove-doctor-photo', p_doctor_id);
  end if;
  return 'ok';
end;
$$;

alter table public.audit_logs drop constraint audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check check (action in (
  'approve-verification', 'reject-verification', 'set-profile-location',
  'add-medicine', 'update-medicine', 'remove-medicine', 'add-barcode', 'delete-account',
  'suspend-provider', 'restore-provider', 'resubmit-license', 'remove-doctor-photo'));

-- A deleted account keeps no photo and no consent. A trigger, so that every way to close the profile does it.
create function app_private.drop_doctor_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from app_private.doctor_photos as ph where ph.doctor_id = new.id;
  return null;
end;
$$;
create trigger doctors_drop_photo after update of retired_at on public.doctors
  for each row when (old.retired_at is null and new.retired_at is not null) execute function app_private.drop_doctor_photo();

-- Only the photo is new, the rest is from 20261130000300_functions.sql. The time of the consent is for the doctor alone.
create or replace function app_private.doctor_json(p_doc public.doctors, p_point extensions.geography) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_doc.id, 'name', p_doc.name, 'specialty', p_doc.specialty, 'clinic', p_doc.clinic,
    'address', p_doc.address, 'phone', p_doc.phone, 'price', p_doc.price, 'rating', p_doc.rating,
    'km', app_private.km(p_point, app_private.provider_point(p_doc.location, p_doc.location_confirmed)), 'verification', p_doc.verification,
    'latitude', case when p_doc.location_confirmed then extensions.st_y(p_doc.location::extensions.geometry) end,
    'longitude', case when p_doc.location_confirmed then extensions.st_x(p_doc.location::extensions.geometry) end,
    'workingHours', app_private.working_hours_json(p_doc.id, p_doc.slot_minutes),
    'photo', (select ph.path from app_private.doctor_photos as ph
              where ph.doctor_id = p_doc.id and app_private.can_see_photo(ph.path)),
    'photoConsentAt', (select app_private.ms(ph.consent_at) from app_private.doctor_photos as ph
                       where ph.doctor_id = p_doc.id and ph.path is not null and app_private.owns_doctor(p_doc.id)),
    'license', case when app_private.owns_doctor(p_doc.id) or app_private.has_role('admin')
                    then app_private.license_json('doctor', p_doc.id) end))
$$;

revoke all on function app_private.doctor_json(public.doctors, extensions.geography), app_private.drop_doctor_photo(),
  public.agree_to_doctor_photo(), public.set_doctor_photo(), public.remove_doctor_photo(uuid) from public, anon, authenticated;
grant execute on function public.agree_to_doctor_photo(), public.set_doctor_photo(), public.remove_doctor_photo(uuid) to authenticated;
