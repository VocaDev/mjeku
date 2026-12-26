-- The admin suspends a verified pharmacy or doctor, and can restore them later.
-- Everything a patient can find, reserve or book already asks for 'verified', so the status alone closes the profile.
-- The owner can still sign in, and sees the reason.

alter table public.provider_licenses
  add column suspended_at timestamptz,
  add column suspension_reason text check (char_length(btrim(suspension_reason)) between 1 and 500),
  add constraint provider_licenses_suspension_check check (
    (suspended_at is null) = (suspension_reason is null) and (suspended_at is null or decided_at is not null));

alter table public.audit_logs drop constraint audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check check (action in (
  'approve-verification', 'reject-verification', 'set-profile-location',
  'add-medicine', 'update-medicine', 'remove-medicine', 'add-barcode', 'delete-account',
  'suspend-provider', 'restore-provider'));

-- While suspended, the date and the note are those of the suspension.
create or replace function app_private.license_json(p_kind public.provider_kind, p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'number', l.number, 'fileName', coalesce(l.object_path, l.file_name), 'responsible', l.responsible,
    'submittedAt', app_private.ms(l.submitted_at), 'decidedAt', app_private.ms(coalesce(l.suspended_at, l.decided_at)),
    'note', coalesce(l.suspension_reason, l.note)))
  from public.provider_licenses as l
  where (p_kind = 'pharmacy' and l.pharmacy_id = p_id) or (p_kind = 'doctor' and l.doctor_id = p_id)
$$;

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

create function public.suspend_provider(p_kind public.provider_kind, p_id uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_reason text := nullif(regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_name text;
  v_now timestamptz;
  v_id uuid;
  v_a public.appointments;
begin
  if v_actor.role <> 'admin' or p_kind is null or v_reason is null or char_length(v_reason) > 500 then
    return 'not-allowed';
  end if;

  -- The provider row comes first, as in reserve and book_appointment: nothing new can start behind this.
  if p_kind = 'pharmacy' then
    update public.pharmacies as p set verification = 'suspended', on_duty = false
      where p.id = p_id and p.verification = 'verified' and p.retired_at is null
        and exists (select 1 from public.provider_licenses as l where l.pharmacy_id = p.id)
      returning p.name into v_name;
  else
    update public.doctors as d set verification = 'suspended'
      where d.id = p_id and d.verification = 'verified' and d.retired_at is null
        and exists (select 1 from public.provider_licenses as l where l.doctor_id = d.id)
      returning d.name into v_name;
  end if;
  if not found then return 'not-allowed'; end if;

  v_now := clock_timestamp();
  update public.provider_licenses as l set suspended_at = v_now, suspension_reason = v_reason
    where (p_kind = 'pharmacy' and l.pharmacy_id = p_id) or (p_kind = 'doctor' and l.doctor_id = p_id);

  -- Nobody should travel to a pharmacy or doctor that no longer serves them. Patients are not told why.
  if p_kind = 'pharmacy' then
    for v_id in select r.id from public.reservations as r where r.pharmacy_id = p_id
      and r.status in ('pending', 'confirmed') order by r.medicine_id, r.id
    loop
      perform app_private.finish_reservation(v_id, 'cancelled', v_actor.id, false);
    end loop;
  else
    for v_a in update public.appointments as a set status = 'cancelled'
      where a.doctor_id = p_id and a.starts_at >= v_now and a.status in ('booked', 'arrived') returning a.*
    loop
      perform app_private.notify(v_a.patient_id, 'appointment', 'Termini u anulua',
        v_name || ' nuk pranon pacientë për momentin. U anulua termini: ' || app_private.appointment_when(v_a.starts_at)
        || '. Cakto te një mjek tjetër.', '/patient/doctors');
    end loop;
  end if;

  perform app_private.notify(p_id, 'verification', 'Profili u pezullua', 'Arsyeja: ' || v_reason,
    '/' || p_kind::text || '/profile');
  insert into public.audit_logs (actor_id, action, entity_id, details)
    values (v_actor.id, 'suspend-provider', p_id, jsonb_build_object('kind', p_kind, 'reason', v_reason));
  return 'ok';
end;
$$;

-- Cancelled reservations and appointments stay cancelled.
create function public.restore_provider(p_kind public.provider_kind, p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'admin' or p_kind is null then return 'not-allowed'; end if;
  if p_kind = 'pharmacy' then
    update public.pharmacies as p set verification = 'verified'
      where p.id = p_id and p.verification = 'suspended' and p.retired_at is null;
  else
    update public.doctors as d set verification = 'verified'
      where d.id = p_id and d.verification = 'suspended' and d.retired_at is null;
  end if;
  if not found then return 'not-allowed'; end if;

  update public.provider_licenses as l set suspended_at = null, suspension_reason = null
    where (p_kind = 'pharmacy' and l.pharmacy_id = p_id) or (p_kind = 'doctor' and l.doctor_id = p_id);
  perform app_private.notify(p_id, 'verification', 'Profili u rikthye', 'Profili yt shfaqet përsëri te pacientët.',
    '/' || p_kind::text || '/profile');
  insert into public.audit_logs (actor_id, action, entity_id, details)
    values (v_actor.id, 'restore-provider', p_id, jsonb_build_object('kind', p_kind));
  return 'ok';
end;
$$;

revoke all on function app_private.license_json(public.provider_kind, uuid), app_private.verification_items(),
  public.suspend_provider(public.provider_kind, uuid, text), public.restore_provider(public.provider_kind, uuid)
  from public, anon, authenticated;
grant execute on function public.suspend_provider(public.provider_kind, uuid, text),
  public.restore_provider(public.provider_kind, uuid) to authenticated;
