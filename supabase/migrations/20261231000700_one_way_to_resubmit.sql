-- One way to send a licence again after a refusal: resubmit_license (20261230000300), where the number and the file
-- change together and the admin sees why it was refused. 20261231000200 had opened a second way through set_license_file.

-- Only for a licence that still waits, as in 20261130000300_functions.sql.
create or replace function public.set_license_file(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_path text := btrim(p_path);
  v_id uuid;
begin
  if v_actor.role not in ('pharmacy', 'doctor') or not coalesce(app_private.owns_license_folder(v_path), false)
    then return 'not-allowed'; end if;
  if v_actor.role = 'pharmacy' then
    select p.id into v_id from public.pharmacies as p where p.owner_id = v_actor.id
      and p.verification = 'pending' and p.retired_at is null for share;
  else
    select d.id into v_id from public.doctors as d where d.owner_id = v_actor.id
      and d.verification = 'pending' and d.retired_at is null for share;
  end if;
  if v_id is null or not exists (select 1 from storage.objects as o where o.bucket_id = 'licenses' and o.name = v_path)
    then return 'not-allowed'; end if;
  update public.provider_licenses as l set object_path = v_path where l.decided_at is null
    and ((v_actor.role = 'pharmacy' and l.pharmacy_id = v_id) or (v_actor.role = 'doctor' and l.doctor_id = v_id));
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

-- The file that was refused is not a new one. Only the two checks of object_path are new, the rest is from
-- 20261230000300_resubmit_license.sql.
create or replace function public.resubmit_license(p_number text, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_number text := regexp_replace(p_number, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_path text := btrim(p_path);
  v_id uuid;
  v_name text;
  v_old_file text;
begin
  if v_actor.role not in ('pharmacy', 'doctor') then return 'not-allowed'; end if;
  if coalesce(v_number, '') = '' or char_length(v_number) > 100 then return 'invalid-number'; end if;
  if not coalesce(app_private.owns_license_folder(v_path), false)
    or not exists (select 1 from storage.objects as o where o.bucket_id = 'licenses' and o.name = v_path)
    then return 'not-allowed'; end if;

  -- The provider row first, as when the admin decides. A second tap finds it 'pending' and changes nothing.
  if v_actor.role = 'pharmacy' then
    update public.pharmacies as p set verification = 'pending'
      where p.owner_id = v_actor.id and p.verification = 'rejected' and p.retired_at is null
        and exists (select 1 from public.provider_licenses as l where l.pharmacy_id = p.id and l.object_path is distinct from v_path)
      returning p.id, p.name into v_id, v_name;
  else
    update public.doctors as d set verification = 'pending'
      where d.owner_id = v_actor.id and d.verification = 'rejected' and d.retired_at is null
        and exists (select 1 from public.provider_licenses as l where l.doctor_id = d.id and l.object_path is distinct from v_path)
      returning d.id, d.name into v_id, v_name;
  end if;
  if v_id is null then return 'not-allowed'; end if;

  select l.object_path into v_old_file from public.provider_licenses as l where l.pharmacy_id = v_id or l.doctor_id = v_id;
  update public.provider_licenses as l set
    number = v_number, object_path = v_path, file_name = left(regexp_replace(v_path, '^.*/', ''), 255),
    submitted_at = clock_timestamp(), refused_at = l.decided_at, refused_reason = l.note,
    decided_at = null, decided_by = null, note = null, registry_checked = false, address_checked = false
  where l.pharmacy_id = v_id or l.doctor_id = v_id;

  -- The old file stays in Storage, where only the Storage API can remove it. Its path is kept for that.
  insert into public.audit_logs (actor_id, action, entity_id, details)
    values (v_actor.id, 'resubmit-license', v_id, jsonb_strip_nulls(jsonb_build_object('kind', v_actor.role, 'oldFile', v_old_file)));
  perform app_private.notify_admins(v_name || ' e dërgoi përsëri licencën dhe pret verifikim.');
  return 'ok';
end;
$$;

revoke all on function public.set_license_file(text), public.resubmit_license(text, text) from public, anon, authenticated;
grant execute on function public.set_license_file(text), public.resubmit_license(text, text) to authenticated;
