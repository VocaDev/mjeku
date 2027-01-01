-- An approval is for the licence file the admin has looked at. The owner may replace the file while the profile waits
-- (set_license_file), and until now an approval took whichever file was there at that moment. A file in Storage can't be
-- overwritten or deleted by its owner, so its path is enough to tell.

-- p_file: what license_file() gave when the file was opened. Another one, or none, is `license-changed`, and nothing is
-- approved. Everything else is still decided in decide_verification (20261231000100).
drop function public.approve_verification(public.provider_kind, uuid, boolean, boolean);
create function public.approve_verification(
  p_kind public.provider_kind, p_id uuid, p_registry boolean, p_address boolean, p_file text default null
) returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_located boolean;
begin
  if v_actor.role <> 'admin' then return 'not-allowed'; end if;
  -- The provider row first. set_license_file() locks it too, so the file can't change between this check and the decision.
  if p_kind = 'pharmacy' then
    select p.location_confirmed into v_located from public.pharmacies as p where p.id = p_id for no key update;
  else
    select d.location_confirmed into v_located from public.doctors as d where d.id = p_id for no key update;
  end if;
  -- What the admin still has to do comes first: both checks and the location.
  if p_registry and p_address and v_located and exists (
    select 1 from public.provider_licenses as l
    where ((p_kind = 'pharmacy' and l.pharmacy_id = p_id) or (p_kind = 'doctor' and l.doctor_id = p_id))
      and l.decided_at is null and l.object_path is not null and l.object_path is distinct from p_file
  ) then return 'license-changed'; end if;
  return app_private.decide_verification(p_kind, p_id, 'verified', null, p_registry, p_address);
end;
$$;

-- A file the admin has refused. resubmit_license() keeps its path in the audit log.
create function app_private.refused_file(p_provider uuid, p_path text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.audit_logs as log
    where log.action = 'resubmit-license' and log.entity_id = p_provider and log.details->>'oldFile' = p_path)
$$;

-- As in 20261231000700_one_way_to_resubmit.sql; new is that a refused file doesn't come back while the profile waits.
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
  if v_id is null or app_private.refused_file(v_id, v_path)
    or not exists (select 1 from storage.objects as o where o.bucket_id = 'licenses' and o.name = v_path)
    then return 'not-allowed'; end if;
  update public.provider_licenses as l set object_path = v_path where l.decided_at is null
    and ((v_actor.role = 'pharmacy' and l.pharmacy_id = v_id) or (v_actor.role = 'doctor' and l.doctor_id = v_id));
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

-- As in 20261231000700_one_way_to_resubmit.sql; new is that a file refused earlier is not taken either, not only the last one.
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
        and not app_private.refused_file(p.id, v_path)
        and exists (select 1 from public.provider_licenses as l where l.pharmacy_id = p.id and l.object_path is distinct from v_path)
      returning p.id, p.name into v_id, v_name;
  else
    update public.doctors as d set verification = 'pending'
      where d.owner_id = v_actor.id and d.verification = 'rejected' and d.retired_at is null
        and not app_private.refused_file(d.id, v_path)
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

revoke all on function public.approve_verification(public.provider_kind, uuid, boolean, boolean, text),
  app_private.refused_file(uuid, text), public.set_license_file(text), public.resubmit_license(text, text)
  from public, anon, authenticated;
grant execute on function public.approve_verification(public.provider_kind, uuid, boolean, boolean, text),
  public.set_license_file(text), public.resubmit_license(text, text) to authenticated;
