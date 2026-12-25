-- "Njoftimet për barnat e ruajtura": a patient who saved a medicine and asked to be told gets an in-app notification
-- when a verified pharmacy within their radius goes from 0 to more than 0 boxes of it.
-- The setting is OFF until the patient turns it on. Remote push (phone closed) is a TODO: see docs/BACKEND.md.

-- A new kind of notification. (A new enum value can't be used in the same transaction, so nothing below uses it
-- until the trigger actually fires.)
alter type public.notification_kind add value if not exists 'stock';

-- The account-level setting. It lives in its own table, not in profiles, because it holds the patient's position
-- (rounded to 3 decimals by the app, about 100 m) and only the patient may read it.
create table public.medicine_alert_settings (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  enabled boolean not null default false,
  radius_km smallint not null default 5 check (radius_km in (2, 5, 10)),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);

alter table public.medicine_alert_settings enable row level security;
create policy medicine_alert_settings_own on public.medicine_alert_settings for select to authenticated
  using (profile_id = (select auth.uid()));
grant select (profile_id, enabled, radius_km, latitude, longitude, updated_at)
  on public.medicine_alert_settings to authenticated;

create function public.get_medicine_alerts() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(
    (select jsonb_strip_nulls(jsonb_build_object('enabled', a.enabled, 'radiusKm', a.radius_km,
        'latitude', a.latitude, 'longitude', a.longitude))
      from public.medicine_alert_settings as a where a.profile_id = (select auth.uid())),
    jsonb_build_object('enabled', false, 'radiusKm', 5))
$$;

create function public.set_medicine_alerts(
  p_enabled boolean, p_radius_km integer, p_lat double precision, p_lng double precision
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'patient' or p_enabled is null or p_radius_km is null or p_radius_km not in (2, 5, 10)
    or (p_lat is null) <> (p_lng is null)
    or (p_lat is not null and not (p_lat between -90 and 90 and p_lng between -180 and 180)) then
    return 'not-allowed';
  end if;
  insert into public.medicine_alert_settings (profile_id, enabled, radius_km, latitude, longitude, updated_at)
  values (v_actor.id, p_enabled, p_radius_km, round(p_lat::numeric, 3)::double precision,
    round(p_lng::numeric, 3)::double precision, now())
  on conflict (profile_id) do update
    set enabled = excluded.enabled, radius_km = excluded.radius_km,
      latitude = excluded.latitude, longitude = excluded.longitude, updated_at = excluded.updated_at;
  return 'ok';
end;
$$;

-- Runs after the stock of one medicine in one pharmacy goes from none to some.
-- At most one notification per patient, medicine and pharmacy per day (Kosovo time): the dedupe key says so,
-- and app_private.notify ignores a key it has seen.
create function app_private.notify_stock_arrival() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_day text := to_char(statement_timestamp() at time zone 'Europe/Belgrade', 'YYYY-MM-DD');
begin
  if new.qty <= 0 or (tg_op = 'UPDATE' and old.qty <> 0) then return null; end if;
  perform app_private.notify(
    s.profile_id,
    'stock'::public.notification_kind,
    'Bari i ruajtur ka në stok',
    m.name || ' tani ka në ' || p.name || ' · '
      || replace(to_char(round(app_private.km(app_private.point(a.latitude, a.longitude),
           app_private.provider_point(p.location, p.location_confirmed)), 1), 'FM990.0'), '.', ',') || ' km',
    '/patient/medicine/' || m.id,
    'saved-stock:' || s.profile_id || ':' || m.id || ':' || p.id || ':' || v_day,
    s.profile_id)
  from public.saved_medicines as s
  join public.medicine_alert_settings as a on a.profile_id = s.profile_id and a.enabled
  join public.pharmacies as p on p.id = new.pharmacy_id and p.verification = 'verified' and p.retired_at is null
  join public.medicines as m on m.id = new.medicine_id
  where s.medicine_id = new.medicine_id and s.notify
    and app_private.free_units(new.pharmacy_id, new.medicine_id, new.qty) > 0
    and extensions.st_dwithin(app_private.point(a.latitude, a.longitude),
      app_private.provider_point(p.location, p.location_confirmed), a.radius_km * 1000);
  return null;
end;
$$;

create trigger pharmacy_stock_arrival_update after update of qty on public.pharmacy_stock
  for each row when (old.qty = 0 and new.qty > 0) execute function app_private.notify_stock_arrival();
create trigger pharmacy_stock_arrival_insert after insert on public.pharmacy_stock
  for each row when (new.qty > 0) execute function app_private.notify_stock_arrival();

revoke all on function public.get_medicine_alerts(), public.set_medicine_alerts(boolean, integer, double precision, double precision)
  from public, anon;
grant execute on function public.get_medicine_alerts(), public.set_medicine_alerts(boolean, integer, double precision, double precision)
  to authenticated;
revoke all on function app_private.notify_stock_arrival() from public, anon, authenticated;
