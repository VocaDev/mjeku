-- Fixes from the review of PR #10 (17 Dec 2026).
-- 1. A provider can be approved only once the admin has confirmed its map location. Until then every distance used the
--    city-centre fallback, so a verified pharmacy in Prizren looked 0 km from Prishtina and received Prishtina requests.
-- 2. The pickup code proves that the patient is at the counter, so the pharmacy never receives it and the patient gets it
--    only once the pharmacy has confirmed the reservation.

-- Coordinates sent at signup are a suggestion the admin can confirm; the city-centre fallback is not.
alter table public.pharmacies add column location_suggested boolean not null default false;
alter table public.doctors add column location_suggested boolean not null default false;

create or replace function app_private.on_auth_signup_location() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role public.account_role;
  v_lat numeric;
  v_lng numeric;
  v_location extensions.geography;
begin
  if coalesce(v_meta->'latitude', 'null'::jsonb) = 'null'::jsonb and
     coalesce(v_meta->'longitude', 'null'::jsonb) = 'null'::jsonb then
    return new;
  end if;

  select p.role into v_role from public.profiles as p where p.id = new.id;
  if v_role is null or v_role not in ('pharmacy', 'doctor') then return new; end if;

  if jsonb_typeof(v_meta->'latitude') is distinct from 'number' or
     jsonb_typeof(v_meta->'longitude') is distinct from 'number' then
    raise exception using errcode = '22023', message = 'invalid signup coordinates';
  end if;
  v_lat := (v_meta->>'latitude')::numeric;
  v_lng := (v_meta->>'longitude')::numeric;
  if not (v_lat between -90 and 90 and v_lng between -180 and 180) then
    raise exception using errcode = '22023', message = 'invalid signup coordinates';
  end if;

  v_location := extensions.st_setsrid(
    extensions.st_makepoint(v_lng::double precision, v_lat::double precision), 4326
  )::extensions.geography;
  if v_role = 'pharmacy' then
    update public.pharmacies as p set location = v_location, location_suggested = true
    where p.owner_id = new.id and not p.location_confirmed;
  else
    update public.doctors as d set location = v_location, location_suggested = true
    where d.owner_id = new.id and not d.location_confirmed;
  end if;
  return new;
end;
$$;

-- The admin queue shows whether the location is confirmed, and the suggested point when there is one.
create or replace function app_private.verification_items()
returns table (
  kind public.provider_kind, entity_id uuid, status public.verification_status,
  submitted_at timestamptz, decided_at timestamptz, item jsonb
) language sql stable set search_path = '' as $$
  select l.kind, p.id, p.verification, l.submitted_at, l.decided_at,
    jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'id', p.id, 'name', p.name,
      'subtitle', p.subtitle, 'status', p.verification, 'licenseNumber', l.number,
      'licenseFile', coalesce(l.object_path, l.file_name), 'responsible', l.responsible,
      'submittedAt', app_private.ms(l.submitted_at), 'decidedAt', app_private.ms(l.decided_at), 'note', l.note,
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

create or replace function app_private.decide_verification(
  p_kind public.provider_kind, p_id uuid, p_decision public.verification_status, p_reason text,
  p_registry boolean, p_address boolean
) returns text language plpgsql volatile set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_reason text := nullif(regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_provider uuid;
  v_route text := '/' || p_kind::text || '/profile';
  v_located boolean;
begin
  if v_actor.role <> 'admin' or p_kind is null then return 'not-allowed'; end if;
  if p_decision = 'verified' then
    if not (p_registry is true and p_address is true) then return 'not-allowed'; end if;
    -- Every distance, map pin and request target uses the confirmed point, so approval waits for it.
    if p_kind = 'pharmacy' then
      select p.location_confirmed into v_located from public.pharmacies as p
      where p.id = p_id and p.verification = 'pending' and p.retired_at is null;
    else
      select d.location_confirmed into v_located from public.doctors as d
      where d.id = p_id and d.verification = 'pending' and d.retired_at is null;
    end if;
    if v_located is false then return 'needs-location'; end if;
  elsif v_reason is null or char_length(v_reason) > 500 then
    return 'not-allowed';
  end if;

  if p_kind = 'pharmacy' then
    update public.pharmacies as p set verification = p_decision
    where p.id = p_id and p.verification = 'pending' and p.retired_at is null
      and (p_decision <> 'verified' or p.location_confirmed)
      and exists (select 1 from public.provider_licenses as l where l.pharmacy_id = p.id and l.decided_at is null)
    returning p.id into v_provider;
  else
    update public.doctors as d set verification = p_decision
    where d.id = p_id and d.verification = 'pending' and d.retired_at is null
      and (p_decision <> 'verified' or d.location_confirmed)
      and exists (select 1 from public.provider_licenses as l where l.doctor_id = d.id and l.decided_at is null)
    returning d.id into v_provider;
  end if;
  if v_provider is null then return 'not-allowed'; end if;

  update public.provider_licenses as l set decided_at = clock_timestamp(), decided_by = v_actor.id,
    note = v_reason, registry_checked = p_registry, address_checked = p_address
  where (p_kind = 'pharmacy' and l.pharmacy_id = v_provider) or (p_kind = 'doctor' and l.doctor_id = v_provider);
  insert into public.audit_logs (actor_id, action, entity_id, details)
  values (v_actor.id, case when p_decision = 'verified' then 'approve-verification' else 'reject-verification' end,
    v_provider, jsonb_build_object('kind', p_kind, 'registryChecked', p_registry, 'addressChecked', p_address));

  if p_decision = 'verified' then
    perform app_private.notify(v_provider, 'verification', 'Profili u miratua',
      'Licenca u verifikua. Profili yt tani shfaqet te pacientët.', v_route);
  else
    perform app_private.notify(v_provider, 'verification', 'Verifikimi u refuzua', 'Arsyeja: ' || v_reason, v_route);
  end if;
  return 'ok';
end;
$$;

-- The code is the patient's proof at the counter: shown to the patient once confirmed, never to the pharmacy.
-- find_reservation_by_code and hand_over_reservation still compare it on the server.
create or replace function app_private.reservation_json(p_r public.reservations) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_r.id,
    'code', case when p_r.patient_id = auth.uid() and p_r.confirmed_at is not null then p_r.code else '' end,
    'medId', p_r.medicine_id, 'pharmacyId', p_r.pharmacy_id,
    'patientId', case when p_r.patient_id = auth.uid() then p_r.patient_id::text else '' end,
    'patientName', p_r.patient_name, 'forWhom', p_r.for_whom, 'status', p_r.status,
    'createdAt', app_private.ms(p_r.created_at), 'confirmedAt', app_private.ms(p_r.confirmed_at),
    'expiresAt', app_private.ms(p_r.expires_at), 'closedAt', app_private.ms(p_r.closed_at)))
$$;

revoke all on function app_private.on_auth_signup_location(), app_private.verification_items(),
  app_private.decide_verification(public.provider_kind, uuid, public.verification_status, text, boolean, boolean),
  app_private.reservation_json(public.reservations)
  from public, anon, authenticated;
