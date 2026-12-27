-- A suspended pharmacy or doctor can still delete the account, and could then sign up again as if nothing had happened.
-- The licence number, the name of the profile and the reason stay for 2 years, only for the admin, who sees them next
-- to every registration with the same licence. Nothing is refused by itself: the admin decides.

-- "BL-0000 2024" and "bl00002024" are the same licence.
create function app_private.license_key(p_number text) returns text
language sql immutable set search_path = '' as $$
  select nullif(lower(regexp_replace(p_number, '[^[:alnum:]]', '', 'g')), '')
$$;

create table app_private.suspended_licenses (
  provider_id uuid primary key,
  kind public.provider_kind not null,
  license_key text not null,
  name text,
  reason text not null,
  suspended_at timestamptz not null,
  deleted_at timestamptz not null default now()
);
create index suspended_licenses_key_idx on app_private.suspended_licenses (kind, license_key);
create index provider_licenses_suspended_idx on public.provider_licenses (kind, app_private.license_key(number))
  where suspended_at is not null;
alter table app_private.suspended_licenses enable row level security;
revoke all on app_private.suspended_licenses from public, anon, authenticated;

-- A trigger, so that every way to delete a suspended profile leaves the record.
create function app_private.keep_suspended_license() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into app_private.suspended_licenses (provider_id, kind, license_key, name, reason, suspended_at)
  select coalesce(old.pharmacy_id, old.doctor_id), old.kind, app_private.license_key(old.number),
    coalesce((select p.name from public.pharmacies as p where p.id = old.pharmacy_id),
      (select d.name from public.doctors as d where d.id = old.doctor_id)),
    old.suspension_reason, old.suspended_at
  where app_private.license_key(old.number) is not null
  on conflict (provider_id) do nothing;
  return old;
end;
$$;
create trigger provider_licenses_keep_suspended before delete on public.provider_licenses
  for each row when (old.suspended_at is not null) execute function app_private.keep_suspended_license();

-- The latest suspension of the same licence on another profile, deleted or still there.
create function app_private.suspended_before(p_kind public.provider_kind, p_number text, p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('name', s.name, 'reason', s.reason, 'at', app_private.ms(s.suspended_at)))
  from (
    select k.name, k.reason, k.suspended_at from app_private.suspended_licenses as k
      where k.kind = p_kind and k.license_key = app_private.license_key(p_number)
        and k.deleted_at > now() - interval '2 years'
    union all
    select coalesce(p.name, d.name), l.suspension_reason, l.suspended_at from public.provider_licenses as l
      left join public.pharmacies as p on p.id = l.pharmacy_id
      left join public.doctors as d on d.id = l.doctor_id
      where l.kind = p_kind and app_private.license_key(l.number) = app_private.license_key(p_number)
        and l.suspended_at is not null and coalesce(l.pharmacy_id, l.doctor_id) <> p_id
  ) as s order by s.suspended_at desc limit 1
$$;

-- As in 20261226000900, with "suspendedBefore". Only the admin's functions read this.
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

select cron.schedule('mjeku-forget-suspensions', '27 3 * * *',
  $$delete from app_private.suspended_licenses where deleted_at <= now() - interval '2 years'$$);

revoke all on function app_private.license_key(text), app_private.keep_suspended_license(),
  app_private.suspended_before(public.provider_kind, text, uuid), app_private.verification_items()
  from public, anon, authenticated;
