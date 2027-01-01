-- A refused pharmacy or doctor corrects the licence and sends it again. Until now a refusal was the end of the account.
-- Only from 'rejected': a suspended profile waits for the admin, and one in the queue already uses set_license_file().

-- Why it was refused the last time, for the admin who decides again. The note itself is empty while the licence waits.
alter table public.provider_licenses
  add column refused_at timestamptz,
  add column refused_reason text check (char_length(btrim(refused_reason)) between 1 and 500),
  add constraint provider_licenses_refusal_check check ((refused_at is null) = (refused_reason is null));

alter table public.audit_logs drop constraint audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check check (action in (
  'approve-verification', 'reject-verification', 'set-profile-location',
  'add-medicine', 'update-medicine', 'remove-medicine', 'add-barcode', 'delete-account',
  'suspend-provider', 'restore-provider', 'resubmit-license'));

-- The number and the new file change together, so the admin never sees one without the other. The file is uploaded first,
-- to the owner's own folder. There is no limit on how often: each time needs a new refusal by the admin in between.
create function public.resubmit_license(p_number text, p_path text) returns text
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
        and exists (select 1 from public.provider_licenses as l where l.pharmacy_id = p.id)
      returning p.id, p.name into v_id, v_name;
  else
    update public.doctors as d set verification = 'pending'
      where d.owner_id = v_actor.id and d.verification = 'rejected' and d.retired_at is null
        and exists (select 1 from public.provider_licenses as l where l.doctor_id = d.id)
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

revoke all on function public.resubmit_license(text, text) from public, anon, authenticated;
grant execute on function public.resubmit_license(text, text) to authenticated;

-- As in 20261229000100, with "refusedBefore" while a licence that was sent again waits.
create or replace function app_private.verification_items()
returns table (
  kind public.provider_kind, entity_id uuid, status public.verification_status,
  submitted_at timestamptz, decided_at timestamptz, item jsonb
) language sql stable set search_path = '' as $$
  select l.kind, p.id, p.verification, l.submitted_at, coalesce(l.suspended_at, l.decided_at),
    jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'id', p.id, 'name', p.name,
      'subtitle', p.subtitle, 'status', p.verification, 'licenseNumber', l.number,
      'licenseFile', coalesce(l.object_path, l.file_name), 'responsible', l.responsible,
      'submittedAt', app_private.ms(l.submitted_at),
      'decidedAt', app_private.ms(coalesce(l.suspended_at, l.decided_at)),
      'note', coalesce(l.suspension_reason, l.note),
      'suspendedBefore', app_private.suspended_before(l.kind, l.number, p.id),
      'refusedBefore', case when p.verification = 'pending' and l.refused_at is not null
        then jsonb_build_object('reason', l.refused_reason, 'at', app_private.ms(l.refused_at)) end,
      'locationConfirmed', p.location_confirmed,
      'latitude', case when p.location_confirmed or p.location_suggested
        then extensions.st_y(p.location::extensions.geometry) end,
      'longitude', case when p.location_confirmed or p.location_suggested
        then extensions.st_x(p.location::extensions.geometry) end))
  from public.provider_licenses as l
  join lateral (
    select ph.id, ph.name, ph.address as subtitle, ph.verification,
      ph.location, ph.location_confirmed, ph.location_suggested
    from public.pharmacies as ph
      where ph.id = l.pharmacy_id and ph.retired_at is null
    union all
    select d.id, d.name, d.specialty || ' · ' || d.clinic, d.verification,
      d.location, d.location_confirmed, d.location_suggested
    from public.doctors as d
      where d.id = l.doctor_id and d.retired_at is null
  ) as p on true
$$;
