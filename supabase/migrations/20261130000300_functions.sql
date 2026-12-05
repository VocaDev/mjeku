-- Private projections and shared rules. Only public RPCs are granted to API roles below.
create function app_private.ms(p_time timestamptz) returns bigint
language sql immutable strict set search_path = '' as $$
  select floor(extract(epoch from p_time) * 1000)::bigint
$$;

create function app_private.from_ms(p_time bigint) returns timestamptz
language sql immutable strict set search_path = '' as $$
  -- Restrict untrusted epochs to the representable calendar used by the app.
  select case when p_time between -62135596800000 and 253402300799999
    then to_timestamp((p_time / 1000)::double precision) + (p_time % 1000) * interval '1 millisecond' end
$$;

create function app_private.short_name(p_name text) returns text
language sql immutable strict set search_path = '' as $$
  select parts[1] || coalesce(' ' || left(parts[2], 1) || '.', '')
  from regexp_split_to_array(btrim(p_name), '[[:space:]]+') as names(parts)
$$;

create function app_private.hhmm(p_time timestamptz) returns text
language sql stable strict set search_path = '' as $$
  select to_char(p_time at time zone 'Europe/Belgrade', 'HH24:MI')
$$;

create function app_private.appointment_when(p_time timestamptz) returns text
language sql stable strict set search_path = '' as $$
  select (array['E diel','E hënë','E martë','E mërkurë','E enjte','E premte','E shtunë'])
      [extract(dow from local_time)::int + 1] || ', ' || extract(day from local_time)::text || ' ' ||
    (array['jan','shk','mar','pri','maj','qer','kor','gus','sht','tet','nën','dhj'])
      [extract(month from local_time)::int] || ' në ' || app_private.hhmm(p_time)
  from (select p_time at time zone 'Europe/Belgrade' as local_time) as t
$$;

create function app_private.point(p_lat double precision, p_lng double precision)
returns extensions.geography
language plpgsql immutable set search_path = '' as $$
begin
  if (p_lat is not null and not (p_lat between -90 and 90))
    or (p_lng is not null and not (p_lng between -180 and 180)) then
    raise exception using errcode = '22023', message = 'invalid coordinates';
  end if;

  return extensions.st_setsrid(extensions.st_makepoint(coalesce(p_lng, 20.866), coalesce(p_lat, 42.8914)), 4326)
    ::extensions.geography;
end;
$$;

-- Keep suggested coordinates private until an admin confirms them.
create function app_private.provider_point(p_location extensions.geography, p_confirmed boolean)
returns extensions.geography
language sql immutable set search_path = '' as $$
  select case when p_confirmed then p_location else app_private.point(null, null) end
$$;

create function app_private.km(p_from extensions.geography, p_to extensions.geography) returns numeric
language sql immutable strict set search_path = '' as $$
  select round((extensions.st_distance(p_from, p_to) / 1000)::numeric, 2)
$$;

-- Serialize per-account limits and deletion. Other writes take a compatible key-share lock.
create function app_private.actor(p_serial boolean default false) returns public.profiles
language plpgsql volatile set search_path = '' as $$
declare
  v_actor public.profiles;
begin
  if p_serial then
    select * into v_actor from public.profiles as p where p.id = auth.uid() for update;
  else
    select * into v_actor from public.profiles as p where p.id = auth.uid() for key share;
  end if;
  if v_actor.id is null then
    raise exception using errcode = '42501', message = 'not-signed-in';
  end if;
  return v_actor;
end;
$$;

create function app_private.held(p_pharmacy_id uuid, p_med_id uuid, p_now timestamptz) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer from public.reservations as r
  where r.pharmacy_id = p_pharmacy_id and r.medicine_id = p_med_id
    and r.status = 'confirmed' and r.expires_at > p_now
$$;

create function app_private.free_units(p_pharmacy_id uuid, p_med_id uuid, p_qty integer) returns integer
language sql stable set search_path = '' as $$
  select greatest(0, coalesce(p_qty, 0) - app_private.held(p_pharmacy_id, p_med_id, statement_timestamp()))
$$;

create function app_private.medicine_json(p_med public.medicines) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_build_object('id', p_med.id, 'name', p_med.name, 'strength', p_med.strength,
    'form', p_med.form, 'rx', p_med.rx, 'aliases', p_med.aliases)
$$;

create function app_private.matches(p_med public.medicines, p_query text) returns boolean
language sql stable strict set search_path = '' as $$
  select p_query <> '' and exists (
    select 1 from unnest(array_prepend(p_med.name, p_med.aliases)) as labels(label)
    where strpos(app_private.fold(labels.label), p_query) > 0
  )
$$;

create function app_private.license_json(p_kind public.provider_kind, p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'number', l.number, 'fileName', coalesce(l.object_path, l.file_name), 'responsible', l.responsible,
    'submittedAt', app_private.ms(l.submitted_at), 'decidedAt', app_private.ms(l.decided_at), 'note', l.note))
  from public.provider_licenses as l
  where (p_kind = 'pharmacy' and l.pharmacy_id = p_id) or (p_kind = 'doctor' and l.doctor_id = p_id)
$$;

create function app_private.pharmacy_json(p_ph public.pharmacies, p_point extensions.geography, p_km numeric default null)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_ph.id, 'name', p_ph.name, 'address', p_ph.address, 'phone', p_ph.phone, 'hours', p_ph.hours,
    'onDuty', p_ph.on_duty, 'verification', p_ph.verification, 'km', coalesce(p_km, app_private.km(p_point, app_private.provider_point(p_ph.location, p_ph.location_confirmed))),
    'latitude', case when p_ph.location_confirmed then extensions.st_y(p_ph.location::extensions.geometry) end,
    'longitude', case when p_ph.location_confirmed then extensions.st_x(p_ph.location::extensions.geometry) end,
    'license', case when app_private.owns_pharmacy(p_ph.id) or app_private.has_role('admin')
                    then app_private.license_json('pharmacy', p_ph.id) end))
$$;

create function app_private.working_hours_json(p_id uuid, p_minutes smallint) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('slotMinutes', p_minutes,
    'days', jsonb_agg(case when h.id is not null then jsonb_build_object('from', h.from_minute, 'to', h.to_minute) end
                      order by days.day))
  from generate_series(0, 6) as days(day)
  left join public.doctor_hours as h on h.doctor_id = p_id and h.weekday = days.day
$$;

create function app_private.doctor_json(p_doc public.doctors, p_point extensions.geography) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_doc.id, 'name', p_doc.name, 'specialty', p_doc.specialty, 'clinic', p_doc.clinic,
    'address', p_doc.address, 'phone', p_doc.phone, 'price', p_doc.price, 'rating', p_doc.rating,
    'km', app_private.km(p_point, app_private.provider_point(p_doc.location, p_doc.location_confirmed)), 'verification', p_doc.verification,
    'latitude', case when p_doc.location_confirmed then extensions.st_y(p_doc.location::extensions.geometry) end,
    'longitude', case when p_doc.location_confirmed then extensions.st_x(p_doc.location::extensions.geometry) end,
    'workingHours', app_private.working_hours_json(p_doc.id, p_doc.slot_minutes),
    'license', case when app_private.owns_doctor(p_doc.id) or app_private.has_role('admin')
                    then app_private.license_json('doctor', p_doc.id) end))
$$;

create function app_private.free_slots(p_doctor_id uuid, p_day date, p_now timestamptz)
returns table (slot_start timestamptz, slot_end timestamptz)
language sql stable set search_path = '' as $$
  with candidates as (
    select wall.starts_at at time zone 'Europe/Belgrade' as from_time,
      (wall.starts_at + d.slot_minutes * interval '1 minute') at time zone 'Europe/Belgrade' as until_time,
      wall.starts_at as local_start, d.slot_minutes
    from public.doctors as d
    join public.doctor_hours as h on h.doctor_id = d.id and h.weekday = extract(dow from p_day)
    cross join lateral generate_series(
      p_day + h.from_minute * interval '1 minute',
      p_day + (h.to_minute - d.slot_minutes) * interval '1 minute',
      d.slot_minutes * interval '1 minute'
    ) as wall(starts_at)
    where d.id = p_doctor_id and d.retired_at is null
  )
  select c.from_time, c.until_time from candidates as c
  where c.from_time > p_now + interval '15 minutes'
    -- Skip skipped wall times and intervals straddling an offset change. A repeated
    -- wall time generates one slot, using PostgreSQL's standard-time interpretation.
    and c.from_time at time zone 'Europe/Belgrade' = c.local_start
    and c.until_time = c.from_time + c.slot_minutes * interval '1 minute'
    and not exists (select 1 from public.appointments as a
      where a.doctor_id = p_doctor_id and a.status <> 'cancelled'
        and tstzrange(a.starts_at, a.ends_at) && tstzrange(c.from_time, greatest(c.from_time, c.until_time)))
    and not exists (select 1 from public.doctor_time_off as o
      where o.doctor_id = p_doctor_id
        and tstzrange(o.starts_at, o.ends_at) && tstzrange(c.from_time, greatest(c.from_time, c.until_time)))
  order by c.from_time
$$;

-- Catalogue and places. Guest-facing projections never select raw stock or license rows into the response.
create function public.list_medicines() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.medicine_json(m) order by m.catalogue_order), '[]'::jsonb)
  from public.medicines as m
$$;

create function public.get_medicine(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.medicine_json(m) from public.medicines as m where m.id = p_id
$$;

create function public.search_medicines(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.medicine_json(m) ||
    jsonb_build_object('pharmacyCount', (
      select count(*) from public.pharmacy_stock as s
      join public.pharmacies as p on p.id = s.pharmacy_id
      where s.medicine_id = m.id and p.verification = 'verified' and p.retired_at is null
        and app_private.free_units(p.id, m.id, s.qty) > 0
    )) order by m.catalogue_order), '[]'::jsonb)
  from public.medicines as m
  where app_private.matches(m, app_private.fold(app_private.clean(left(p_query, 160), 160, false)))
$$;

create function public.find_medicine_by_barcode(p_barcode text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.medicine_json(m) from public.medicine_barcodes as b
  join public.medicines as m on m.id = b.medicine_id
  where b.barcode = substring(p_barcode from '^[[:space:]]*([0-9]{8,14})[[:space:]]*$')
$$;

create function public.nearby_pharmacies(
  p_lat double precision default null, p_lng double precision default null,
  p_medicine_id uuid default null, p_radius_km double precision default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_point extensions.geography := app_private.point(p_lat, p_lng);
begin
  if p_radius_km is not null and not (p_radius_km between 0 and 20100) then
    raise exception using errcode = '22023', message = 'invalid radius';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'pharmacy', app_private.pharmacy_json(p, v_point),
      'qty', case when p_medicine_id is not null then app_private.free_units(p.id, p_medicine_id, s.qty) end,
      'updatedAt', case when p_medicine_id is not null then app_private.ms(s.updated_at) end,
      'latitude', case when p.location_confirmed then extensions.st_y(p.location::extensions.geometry) end,
      'longitude', case when p.location_confirmed then extensions.st_x(p.location::extensions.geometry) end
    ) order by extensions.st_distance(app_private.provider_point(p.location, p.location_confirmed), v_point), p.id), '[]'::jsonb)
    from public.pharmacies as p
    left join public.pharmacy_stock as s on s.pharmacy_id = p.id and s.medicine_id = p_medicine_id
    where p.verification = 'verified' and p.retired_at is null
      and (p_radius_km is null or (p.location_confirmed and extensions.st_dwithin(p.location, v_point, p_radius_km * 1000))
        or (not p.location_confirmed and extensions.st_dwithin(app_private.point(null, null), v_point, p_radius_km * 1000)))
  );
end;
$$;

create function public.pharmacies_with_medicine(
  p_med_id uuid, p_lat double precision default null, p_lng double precision default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_point extensions.geography := app_private.point(p_lat, p_lng);
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object('pharmacy', app_private.pharmacy_json(p, v_point),
      'qty', f.units, 'updatedAt', app_private.ms(s.updated_at))
      order by extensions.st_distance(app_private.provider_point(p.location, p.location_confirmed), v_point), p.id), '[]'::jsonb)
    from public.pharmacy_stock as s
    join public.pharmacies as p on p.id = s.pharmacy_id
    cross join lateral (select app_private.free_units(p.id, s.medicine_id, s.qty) as units) as f
    where s.medicine_id = p_med_id and p.verification = 'verified' and p.retired_at is null and f.units > 0
  );
end;
$$;

create function public.list_on_duty_pharmacies(
  p_lat double precision default null, p_lng double precision default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_point extensions.geography := app_private.point(p_lat, p_lng);
begin
  return (
    select coalesce(jsonb_agg(app_private.pharmacy_json(p, v_point)
       order by extensions.st_distance(app_private.provider_point(p.location, p.location_confirmed), v_point), p.id), '[]'::jsonb)
    from public.pharmacies as p
    where p.verification = 'verified' and p.retired_at is null and p.on_duty
  );
end;
$$;

create function public.get_pharmacy(p_id uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_point extensions.geography := app_private.point(p_lat, p_lng);
begin
  return (
    select app_private.pharmacy_json(p, v_point)
    from public.pharmacies as p where p.id = p_id and
      ((p.verification = 'verified' and p.retired_at is null)
        or app_private.owns_pharmacy(p.id) or app_private.has_role('admin'))
  );
end;
$$;

create function public.list_pharmacy_availability(p_pharmacy_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('medicine', app_private.medicine_json(m),
    'qty', f.units, 'updatedAt', app_private.ms(s.updated_at)) order by m.catalogue_order), '[]'::jsonb)
  from public.pharmacies as p join public.pharmacy_stock as s on s.pharmacy_id = p.id
  join public.medicines as m on m.id = s.medicine_id
  cross join lateral (select app_private.free_units(p.id, m.id, s.qty) as units) as f
  where p.id = p_pharmacy_id and f.units > 0 and
    ((p.verification = 'verified' and p.retired_at is null)
      or app_private.owns_pharmacy(p.id) or app_private.has_role('admin'))
$$;

create function public.list_doctors(p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_point extensions.geography := app_private.point(p_lat, p_lng);
begin
  return (
    select coalesce(jsonb_agg(app_private.doctor_json(d, v_point) ||
      jsonb_build_object('nextFree', app_private.ms(n.next_free))
      order by extensions.st_distance(app_private.provider_point(d.location, d.location_confirmed), v_point), d.id), '[]'::jsonb)
    from public.doctors as d

    cross join lateral (
      select min(s.slot_start) as next_free
      from generate_series(0, 6) as days(day)
      cross join lateral app_private.free_slots(d.id,
        (statement_timestamp() at time zone 'Europe/Belgrade')::date + days.day, statement_timestamp()) as s
    ) as n
    where d.verification = 'verified' and d.retired_at is null
  );
end;
$$;

create function public.get_doctor(p_id uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_point extensions.geography := app_private.point(p_lat, p_lng);
begin
  return (
    select app_private.doctor_json(d, v_point)
    from public.doctors as d where d.id = p_id and app_private.can_see_doctor(d.id)
  );
end;
$$;

create function public.get_working_hours(p_doctor_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('slotMinutes', d.slot_minutes,
    'days', (select jsonb_agg(case when h.weekday is not null
        then jsonb_build_object('from', h.from_minute, 'to', h.to_minute) end order by days.day)
      from generate_series(0, 6) as days(day)
      left join public.doctor_hours as h on h.doctor_id = d.id and h.weekday = days.day))
  from public.doctors as d where d.id = p_doctor_id
$$;

create function public.list_free_slots(p_doctor_id uuid, p_day_start bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.ms(s.slot_start) order by s.slot_start), '[]'::jsonb)
  from app_private.free_slots(p_doctor_id,
    ((app_private.from_ms(p_day_start) + interval '12 hours') at time zone 'Europe/Belgrade')::date,
    statement_timestamp()) as s
  where app_private.can_see_doctor(p_doctor_id)
$$;

-- Reservation and stock mutations lock the medicine (FK lifetime), then stock,
-- then the reservation or request. Never wait for stock while holding either child row.
create function app_private.lock_stock(p_pharmacy_id uuid, p_med_id uuid) returns integer
language plpgsql volatile set search_path = '' as $$
declare
  v_qty integer;
begin
  perform 1 from public.medicines as m where m.id = p_med_id for key share;
  if not found then return null; end if;

  insert into public.pharmacy_stock (pharmacy_id, medicine_id) values (p_pharmacy_id, p_med_id)
    on conflict (pharmacy_id, medicine_id) do nothing;
  select s.qty into v_qty from public.pharmacy_stock as s
    where s.pharmacy_id = p_pharmacy_id and s.medicine_id = p_med_id for update;
  return v_qty;
end;
$$;

create function app_private.lock_owned_pharmacy(p_id uuid, p_verified boolean default false) returns boolean
language plpgsql volatile set search_path = '' as $$
begin
  perform 1 from public.pharmacies as p
  where p.id = p_id and p.owner_id = auth.uid() and p.retired_at is null
    and (not p_verified or p.verification = 'verified') for share;
  return found;
end;
$$;

create function app_private.record_stock(
  p_pharmacy_id uuid, p_med_id uuid, p_before integer, p_after integer, p_reason public.stock_reason,
  p_actor uuid, p_label text, p_at timestamptz
) returns void language plpgsql volatile set search_path = '' as $$
begin
  update public.pharmacy_stock as s set qty = p_after, updated_at = p_at, updated_by = p_actor
    where s.pharmacy_id = p_pharmacy_id and s.medicine_id = p_med_id;
  if p_before <> p_after then
    insert into public.inventory_movements
      (pharmacy_id, medicine_id, before_qty, after_qty, reason, actor_id, by_label, created_at)
    values (p_pharmacy_id, p_med_id, p_before, p_after, p_reason, p_actor, p_label, p_at);
  end if;
end;
$$;

create function app_private.reservation_json(p_r public.reservations) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_r.id, 'code', p_r.code, 'medId', p_r.medicine_id, 'pharmacyId', p_r.pharmacy_id,
    'patientId', case when p_r.patient_id = auth.uid() then p_r.patient_id::text else '' end,
    'patientName', p_r.patient_name, 'forWhom', p_r.for_whom, 'status', p_r.status,
    'createdAt', app_private.ms(p_r.created_at), 'confirmedAt', app_private.ms(p_r.confirmed_at),
    'expiresAt', app_private.ms(p_r.expires_at), 'closedAt', app_private.ms(p_r.closed_at)))
$$;

create function app_private.reservation_detail(p_r public.reservations) returns jsonb
language sql stable strict set search_path = '' as $$
  select app_private.reservation_json(p_r) || jsonb_build_object(
    'medicine', app_private.medicine_json(m), 'pharmacy', app_private.pharmacy_json(p, app_private.point(null, null)),
    'freeUnits', app_private.free_units(p.id, m.id, s.qty))
  from public.medicines as m
  join public.pharmacies as p on p.id = p_r.pharmacy_id
  left join public.pharmacy_stock as s on s.pharmacy_id = p.id and s.medicine_id = m.id
  where m.id = p_r.medicine_id
$$;

create function app_private.reservation_notice(
  p_r public.reservations, p_event public.reservation_status, p_by_patient boolean default false
) returns void language plpgsql volatile set search_path = '' as $$
declare
  v_med text;
  v_pharmacy text;
  v_route text := '/patient/reservation/' || p_r.id;
begin
  select m.name || case when m.strength = '' then '' else ' ' || m.strength end, p.name
    into v_med, v_pharmacy from public.medicines as m
    join public.pharmacies as p on p.id = p_r.pharmacy_id where m.id = p_r.medicine_id;

  case p_event
    when 'pending' then
      perform app_private.notify(p_r.pharmacy_id, 'reservation', 'Rezervim i ri',
        p_r.patient_name || ' kërkon ' || v_med || '.', '/pharmacy/reservations', null, p_r.patient_id);
    when 'confirmed' then
      perform app_private.notify(p_r.patient_id, 'reservation', 'Rezervimi u konfirmua',
        v_med || ' është gati te ' || v_pharmacy || '. Kodi ' || p_r.code || ', merre deri në '
        || app_private.hhmm(p_r.expires_at) || '.', v_route);
    when 'rejected' then
      perform app_private.notify(p_r.patient_id, 'reservation', 'Rezervimi u refuzua',
        v_pharmacy || ' nuk mund ta japë ' || v_med || '. Provo një barnatore tjetër.', v_route);
    when 'cancelled' then
      if p_by_patient then
        perform app_private.notify(p_r.pharmacy_id, 'reservation', 'Rezervimi u anulua',
          p_r.patient_name || ' e anuloi ' || v_med || '.', '/pharmacy/reservations', null, p_r.patient_id);
      else
        perform app_private.notify(p_r.patient_id, 'reservation', 'Rezervimi u anulua',
          v_pharmacy || ' e anuloi rezervimin e ' || v_med || '.', v_route);
      end if;
    when 'picked' then
      perform app_private.notify(p_r.patient_id, 'reservation', 'Bari u dorëzua',
        v_med || ' u mor te ' || v_pharmacy || '.', v_route);
    when 'expired' then
      perform app_private.notify(p_r.patient_id, 'reservation', 'Rezervimi skadoi',
        v_med || ' nuk u mor brenda 2 orëve; copa u lirua.', v_route);
      perform app_private.notify(p_r.pharmacy_id, 'reservation', 'Rezervimi skadoi',
        p_r.patient_name || ' nuk e mori ' || v_med || '; copa është e lirë.',
        '/pharmacy/reservations', null, p_r.patient_id);
  end case;
end;
$$;

create function public.reserve(p_med_id uuid, p_pharmacy_id uuid, p_for_whom public.pickup_for) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_hour_start timestamptz := clock_timestamp() - interval '1 hour';
  v_r public.reservations;
  v_code_start integer := floor(random() * 9000)::integer;
  v_constraint text;
begin
  if v_actor.role <> 'patient' or p_for_whom is null then return null; end if;

  perform 1 from public.pharmacies as p where p.id = p_pharmacy_id
    and p.verification = 'verified' and p.retired_at is null for share;
  if not found then return null; end if;
  perform 1 from public.medicines as m where m.id = p_med_id for key share;
  if not found then return null; end if;

  select * into v_r from public.reservations as r where r.patient_id = v_actor.id
    and r.pharmacy_id = p_pharmacy_id and r.medicine_id = p_med_id and r.status in ('pending', 'confirmed');
  if found then return app_private.reservation_json(v_r); end if;

  if (select count(*) from public.reservations as r
      where r.patient_id = v_actor.id and r.status in ('pending', 'confirmed')) >= 5 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  if (select count(*) from public.reservations as r
      where r.patient_id = v_actor.id and r.created_at >= v_hour_start) >= 10 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  -- Ensure every reservation has a stock lock row, even before a stock report.
  perform app_private.lock_stock(p_pharmacy_id, p_med_id);
  -- Try each four-digit code at most once, starting at a random offset.
  for v_attempt in 0..8999 loop
    begin
      insert into public.reservations (code, medicine_id, pharmacy_id, patient_id, patient_name, for_whom, created_at)
      values ((1000 + (v_code_start + v_attempt) % 9000)::text, p_med_id, p_pharmacy_id, v_actor.id,
        app_private.short_name(v_actor.name), p_for_whom, clock_timestamp())
      returning * into v_r;
      perform app_private.reservation_notice(v_r, 'pending');
      return app_private.reservation_json(v_r);
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'reservations_patient_open_key' then
        select * into v_r from public.reservations as r where r.patient_id = v_actor.id
          and r.pharmacy_id = p_pharmacy_id and r.medicine_id = p_med_id and r.status in ('pending', 'confirmed');
        if found then return app_private.reservation_json(v_r); end if;
      elsif v_constraint <> 'reservations_open_code_key' then
        raise;
      end if;
    end;
  end loop;
  raise exception using errcode = 'P0001', message = 'pickup-codes-exhausted';
end;
$$;

create function public.confirm_reservation(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_r public.reservations;
  v_qty integer;
  v_now timestamptz;
begin
  if v_actor.role <> 'pharmacy' then return 'not-pending'; end if;
  select * into v_r from public.reservations as r where r.id = p_id;
  if not found or v_r.status <> 'pending' or not app_private.lock_owned_pharmacy(v_r.pharmacy_id, true) then
    return 'not-pending';
  end if;

  v_qty := app_private.lock_stock(v_r.pharmacy_id, v_r.medicine_id);
  select * into v_r from public.reservations as r where r.id = p_id for update;
  if not found or v_r.status <> 'pending' then return 'not-pending'; end if;
  v_now := clock_timestamp();
  if v_qty <= app_private.held(v_r.pharmacy_id, v_r.medicine_id, v_now) then return 'no-stock'; end if;

  update public.reservations as r set status = 'confirmed', confirmed_at = v_now, expires_at = v_now + interval '2 hours'
  where r.id = p_id returning r.* into v_r;
  perform app_private.reservation_notice(v_r, 'confirmed');
  return 'ok';
end;
$$;

create function app_private.finish_reservation(
  p_id uuid, p_status public.reservation_status, p_actor uuid, p_by_patient boolean, p_code text default null
) returns text language plpgsql volatile set search_path = '' as $$
declare
  v_r public.reservations;
  v_qty integer;
  v_now timestamptz;
begin
  select * into v_r from public.reservations as r where r.id = p_id;
  if not found then return 'not-allowed'; end if;
  v_qty := app_private.lock_stock(v_r.pharmacy_id, v_r.medicine_id);
  select * into v_r from public.reservations as r where r.id = p_id for update;
  if not found then return 'not-allowed'; end if;
  v_now := clock_timestamp();

  if (p_status = 'rejected' and v_r.status = 'pending')
    or (p_status = 'cancelled' and v_r.status in ('pending', 'confirmed'))
    -- A handover needs the pickup code: a NULL code never matches, whoever calls this.
    or (p_status = 'picked' and v_r.status = 'confirmed' and v_r.expires_at > v_now
        and v_qty > 0 and p_code is not null and p_code = v_r.code) then
    -- Closing a late hold records expiry at its original deadline and emits the
    -- same notices the cron job would have written.
    if v_r.status = 'confirmed' and v_r.expires_at <= v_now then
      p_status := 'expired';
      v_now := v_r.expires_at;
    end if;

    update public.reservations as r set status = p_status, closed_at = v_now
    where r.id = p_id returning r.* into v_r;
    if p_status = 'picked' then
      perform app_private.record_stock(v_r.pharmacy_id, v_r.medicine_id, v_qty, v_qty - 1,
        'handover', p_actor, 'Dorëzim, kodi ' || v_r.code, v_now);
    end if;
    perform app_private.reservation_notice(v_r, p_status, p_by_patient);
    return 'ok';
  end if;
  return 'not-allowed';
end;
$$;

create function public.reject_reservation(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_pharmacy uuid;
begin
  select r.pharmacy_id into v_pharmacy from public.reservations as r where r.id = p_id and r.status = 'pending';
  if not found or v_actor.role <> 'pharmacy' or not app_private.lock_owned_pharmacy(v_pharmacy) then
    return 'not-allowed';
  end if;
  return app_private.finish_reservation(p_id, 'rejected', v_actor.id, false);
end;
$$;

create function public.cancel_reservation(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_r public.reservations;
begin
  select * into v_r from public.reservations as r where r.id = p_id and r.status in ('pending', 'confirmed');
  if not found then return 'not-allowed'; end if;
  if v_actor.role = 'patient' and v_r.patient_id = v_actor.id then
    return app_private.finish_reservation(p_id, 'cancelled', v_actor.id, true);
  elsif v_actor.role = 'pharmacy' and app_private.lock_owned_pharmacy(v_r.pharmacy_id) then
    return app_private.finish_reservation(p_id, 'cancelled', v_actor.id, false);
  end if;
  return 'not-allowed';
end;
$$;

-- The pickup code is required. A missing, blank, malformed or wrong code changes nothing.
create function public.hand_over_reservation(p_id uuid, p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_pharmacy uuid;
  v_code text := btrim(p_code);
begin
  if v_actor.role <> 'pharmacy' or v_code is null or v_code !~ '^[0-9]{4}$' then return 'not-allowed'; end if;
  select r.pharmacy_id into v_pharmacy from public.reservations as r where r.id = p_id and r.status = 'confirmed';
  if not found or not app_private.lock_owned_pharmacy(v_pharmacy, true) then return 'not-allowed'; end if;
  return app_private.finish_reservation(p_id, 'picked', v_actor.id, false, v_code);
end;
$$;

create function public.get_reservation(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.reservation_detail(r) from public.reservations as r where r.id = p_id
    and ((r.patient_id = auth.uid() and app_private.has_role('patient'))
      or app_private.owns_pharmacy(r.pharmacy_id))
$$;

create function public.list_patient_reservations() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.reservation_detail(r) order by r.created_at desc, r.id), '[]'::jsonb)
  from public.reservations as r where r.patient_id = auth.uid() and app_private.has_role('patient')
$$;

create function public.list_pharmacy_reservations(p_pharmacy_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.reservation_detail(r) order by r.created_at desc, r.id), '[]'::jsonb)
  from public.reservations as r where r.pharmacy_id = p_pharmacy_id and app_private.owns_pharmacy(p_pharmacy_id)
$$;

create function public.find_reservation_by_code(p_pharmacy_id uuid, p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.reservation_detail(r) from public.reservations as r
  where r.pharmacy_id = p_pharmacy_id and r.code = substring(p_code from '^[[:space:]]*([0-9]{4})[[:space:]]*$')
    and r.status = 'confirmed' and r.expires_at > statement_timestamp()
    and app_private.owns_pharmacy(p_pharmacy_id, true)
$$;

-- Requests retain only distance to each target, never the origin.
create function app_private.request_json(p_r public.medicine_requests) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_build_object('id', p_r.id, 'medId', p_r.medicine_id, 'status', p_r.status,
    'patientId', case when p_r.patient_id = auth.uid() then p_r.patient_id::text else '' end,
    'patientName', p_r.patient_name, 'createdAt', app_private.ms(p_r.created_at),
    'km', coalesce(min(t.distance_km), 0),
    'answers', coalesce(jsonb_object_agg(t.pharmacy_id, t.answer) filter (where t.answer is not null), '{}'::jsonb))
  from public.request_targets as t where t.request_id = p_r.id
$$;

create function public.broadcast_request(p_med_id uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_hour_start timestamptz := clock_timestamp() - interval '1 hour';
  v_point extensions.geography;
  v_r public.medicine_requests;
  v_med text;
  v_target uuid;
begin
  if v_actor.role <> 'patient' then return null; end if;
  v_point := app_private.point(p_lat, p_lng);
  select * into v_r from public.medicine_requests as r
    where r.patient_id = v_actor.id and r.medicine_id = p_med_id and r.status = 'open';
  if found then return app_private.request_json(v_r); end if;

  select concat_ws(' ', m.name, nullif(m.strength, '')) into v_med
    from public.medicines as m where m.id = p_med_id for key share;
  if not found then return null; end if;
  if (select count(*) from public.medicine_requests as r where r.patient_id = v_actor.id and r.status = 'open') >= 5 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  if (select count(*) from public.medicine_requests as r
      where r.patient_id = v_actor.id and r.created_at >= v_hour_start) >= 10 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  insert into public.medicine_requests (medicine_id, patient_id, patient_name, created_at)
  values (p_med_id, v_actor.id, app_private.short_name(v_actor.name), clock_timestamp()) returning * into v_r;

  for v_target in
    insert into public.request_targets (request_id, pharmacy_id, distance_km)
    select v_r.id, p.id, app_private.km(v_point, app_private.provider_point(p.location, p.location_confirmed)) from public.pharmacies as p
    where p.verification = 'verified' and p.retired_at is null
      and ((p.location_confirmed and extensions.st_dwithin(p.location, v_point, 5000))
        or (not p.location_confirmed and extensions.st_dwithin(app_private.point(null, null), v_point, 5000)))
    order by p.id for share of p
    returning pharmacy_id
  loop
    perform app_private.notify(v_target, 'request', 'Kërkesë e re',
      v_r.patient_name || ' po kërkon ' || v_med || '.', '/pharmacy', null, v_actor.id);
  end loop;
  return app_private.request_json(v_r);
end;
$$;

create function public.answer_request(p_request_id uuid, p_pharmacy_id uuid, p_answer public.request_answer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_r public.medicine_requests;
  v_t public.request_targets;
  v_qty integer;
  v_now timestamptz;
  v_body text;
begin
  if v_actor.role <> 'pharmacy' or p_answer is null or not app_private.lock_owned_pharmacy(p_pharmacy_id, true)
    then return 'not-allowed'; end if;
  select r.* into v_r from public.medicine_requests as r
  join public.request_targets as t on t.request_id = r.id
  where r.id = p_request_id and t.pharmacy_id = p_pharmacy_id and r.status = 'open';
  if not found then return 'not-allowed'; end if;

  v_qty := app_private.lock_stock(p_pharmacy_id, v_r.medicine_id);
  select * into v_r from public.medicine_requests as r where r.id = p_request_id for update;
  if not found or v_r.status <> 'open' then return 'not-allowed'; end if;
  select * into v_t from public.request_targets as t
    where t.request_id = p_request_id and t.pharmacy_id = p_pharmacy_id for update;
  if not found then return 'not-allowed'; end if;

  v_now := clock_timestamp();
  update public.request_targets as t set answer = p_answer, answered_at = v_now,
    first_answered_at = coalesce(t.first_answered_at, v_now),
    first_has_at = coalesce(t.first_has_at, case when p_answer = 'has' then v_now end)
  where t.id = v_t.id;

  if p_answer = 'has' then
    if v_qty = 0 then
      perform app_private.record_stock(p_pharmacy_id, v_r.medicine_id, 0, 1, 'request',
        v_actor.id, 'Përgjigje "E kemi" te një kërkesë', v_now);
    end if;
    if v_t.first_has_at is null then
      select p.name || ' e ka ' || m.name || '. Rezervoje para se të mbarojë.' into v_body
      from public.pharmacies as p cross join public.medicines as m
      where p.id = p_pharmacy_id and m.id = v_r.medicine_id;
      perform app_private.notify(v_r.patient_id, 'request', 'E kemi!', v_body, '/patient/mine');
    end if;
  end if;
  return 'ok';
end;
$$;

create function public.close_request(p_request_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'patient' then return 'not-allowed'; end if;
  update public.medicine_requests as r set status = 'closed'
    where r.id = p_request_id and r.patient_id = v_actor.id and r.status = 'open';
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

create function public.list_patient_requests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.request_json(r) || jsonb_build_object(
    'medicine', app_private.medicine_json(m), 'haveIt', (
      select coalesce(jsonb_agg(app_private.pharmacy_json(p, null, t.distance_km) order by t.first_answered_at, p.id), '[]'::jsonb)
      from public.request_targets as t join public.pharmacies as p on p.id = t.pharmacy_id
      where t.request_id = r.id and t.answer = 'has' and p.verification = 'verified' and p.retired_at is null
    )) order by r.created_at desc, r.id), '[]'::jsonb)
  from public.medicine_requests as r join public.medicines as m on m.id = r.medicine_id
  where r.patient_id = auth.uid() and app_private.has_role('patient') and r.status = 'open'
$$;

create function public.list_pharmacy_requests(p_pharmacy_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'medicine', app_private.medicine_json(m), 'patientName', r.patient_name,
    'km', t.distance_km, 'createdAt', app_private.ms(r.created_at), 'myAnswer', t.answer,
    'inStock', coalesce(s.qty, 0), 'othersHave', (
      select count(*) from public.request_targets as replies where replies.request_id = r.id and replies.answer = 'has'
    )) order by r.created_at desc, r.id), '[]'::jsonb)
  from public.request_targets as t join public.medicine_requests as r on r.id = t.request_id
  join public.medicines as m on m.id = r.medicine_id
  left join public.pharmacy_stock as s on s.pharmacy_id = t.pharmacy_id and s.medicine_id = r.medicine_id
  where t.pharmacy_id = p_pharmacy_id and r.status = 'open' and app_private.owns_pharmacy(p_pharmacy_id, true)
$$;

create function public.get_patient_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'activeReservations', (select count(*) from public.reservations as r
      where r.patient_id = auth.uid() and r.status in ('pending', 'confirmed')),
    'readyReservations', (select count(*) from public.reservations as r
      where r.patient_id = auth.uid() and r.status = 'confirmed'),
    'replies', (select count(*) from public.medicine_requests as r
      join public.request_targets as t on t.request_id = r.id
      where r.patient_id = auth.uid() and r.status = 'open' and t.answer = 'has'))
  where app_private.has_role('patient')
$$;

create function public.get_pharmacy_summary(p_pharmacy_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'newRequests', (select count(*) from public.request_targets as t
      join public.medicine_requests as r on r.id = t.request_id
      where t.pharmacy_id = p_pharmacy_id and t.answer is null and r.status = 'open'
        and app_private.owns_pharmacy(p_pharmacy_id, true)),
    'toConfirm', (select count(*) from public.reservations as r
      where r.pharmacy_id = p_pharmacy_id and r.status = 'pending'),
    'outOfStock', (select count(*) from public.medicines as m
      left join public.pharmacy_stock as s on s.pharmacy_id = p_pharmacy_id and s.medicine_id = m.id
      where coalesce(s.qty, 0) = 0))
  where app_private.owns_pharmacy(p_pharmacy_id)
$$;

create function public.get_stock(p_pharmacy_id uuid, p_query text default '') returns jsonb
language sql stable security definer set search_path = '' as $$
  -- Demand is intentionally limited to requests targeted to this pharmacy.
  select coalesce(jsonb_agg(jsonb_build_object('medicine', app_private.medicine_json(m),
    'qty', coalesce(s.qty, 0), 'held', app_private.held(p_pharmacy_id, m.id, statement_timestamp()),
    'updatedAt', app_private.ms(s.updated_at), 'demand', (
      select count(*) from public.medicine_requests as r
      join public.request_targets as t on t.request_id = r.id
      where r.medicine_id = m.id and r.status = 'open' and t.pharmacy_id = p_pharmacy_id
    )) order by m.catalogue_order), '[]'::jsonb)
  from public.medicines as m
  left join public.pharmacy_stock as s on s.pharmacy_id = p_pharmacy_id and s.medicine_id = m.id
  cross join (select coalesce(app_private.fold(app_private.clean(left(p_query, 160), 160, false)), '') as query) as q
  where app_private.owns_pharmacy(p_pharmacy_id) and (q.query = '' or app_private.matches(m, q.query))
$$;

create function app_private.change_stock(p_pharmacy_id uuid, p_med_id uuid, p_value integer, p_relative boolean)
returns integer language plpgsql volatile set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_before integer;
  v_after bigint;
  v_now timestamptz;
begin
  if v_actor.role <> 'pharmacy' or p_value is null or not app_private.lock_owned_pharmacy(p_pharmacy_id)
    then return null; end if;
  v_before := app_private.lock_stock(p_pharmacy_id, p_med_id);
  if v_before is null then return null; end if;
  v_now := clock_timestamp();
  v_after := greatest(app_private.held(p_pharmacy_id, p_med_id, v_now),
    case when p_relative then v_before::bigint + p_value else p_value end);
  if v_after > 2147483647 then raise exception using errcode = '22023', message = 'invalid stock quantity'; end if;
  perform app_private.record_stock(p_pharmacy_id, p_med_id, v_before, v_after::integer,
    'manual', v_actor.id, v_actor.name, v_now);
  return v_after::integer;
end;
$$;

create function public.set_stock(p_pharmacy_id uuid, p_med_id uuid, p_qty integer) returns integer
language sql volatile security definer set search_path = '' as $$
  select app_private.change_stock(p_pharmacy_id, p_med_id, p_qty, false)
$$;

create function public.adjust_stock(p_pharmacy_id uuid, p_med_id uuid, p_delta integer) returns integer
language sql volatile security definer set search_path = '' as $$
  select app_private.change_stock(p_pharmacy_id, p_med_id, p_delta, true)
$$;

create function public.list_stock_history(p_pharmacy_id uuid, p_med_id uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', h.id, 'pharmacyId', h.pharmacy_id, 'medId', h.medicine_id, 'before', h.before_qty, 'after', h.after_qty,
    'reason', h.reason, 'by', h.by_label, 'at', app_private.ms(h.created_at), 'medicine', app_private.medicine_json(m)
  ) order by h.created_at desc, h.id), '[]'::jsonb)
  from (
    select * from public.inventory_movements as history
    where history.pharmacy_id = p_pharmacy_id and (p_med_id is null or history.medicine_id = p_med_id)
      and app_private.owns_pharmacy(p_pharmacy_id)
    order by history.created_at desc, history.id limit 500
  ) as h join public.medicines as m on m.id = h.medicine_id
$$;

create function public.set_on_duty(p_pharmacy_id uuid, p_on_duty boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'pharmacy' or p_on_duty is null then return 'not-allowed'; end if;
  update public.pharmacies as p set on_duty = p_on_duty
    where p.id = p_pharmacy_id and p.owner_id = v_actor.id and p.retired_at is null;
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

create function public.update_pharmacy_contact(p_pharmacy_id uuid, p_phone text, p_hours text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'pharmacy' or p_phone is null or p_hours is null then return 'not-allowed'; end if;
  update public.pharmacies as p set phone = app_private.clean(p_phone, 40, false),
    hours = app_private.clean(p_hours, 120, false)
  where p.id = p_pharmacy_id and p.owner_id = v_actor.id and p.retired_at is null;
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

-- Booking and schedule changes serialize on the doctor row; the exclusion
-- constraint also protects the live calendar against overlapping writes.
create function app_private.appointment_json(p_a public.appointments) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_build_object(
    'id', p_a.id, 'doctorId', p_a.doctor_id,
    'patientId', case when p_a.patient_id = auth.uid() then p_a.patient_id::text else '' end,
    'patientName', p_a.patient_name, 'start', app_private.ms(p_a.starts_at),
    'minutes', p_a.minutes, 'reason', p_a.reason, 'status', p_a.status)
$$;

create function public.book_appointment(p_doctor_id uuid, p_start bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_start timestamptz := app_private.from_ms(p_start);
  v_end timestamptz;
  v_doc public.doctors;
  v_appt public.appointments;
  v_now timestamptz;
  v_when text;
  v_reason text;
  v_taken constant jsonb := '{"ok":false,"reason":"slot-taken"}';
begin
  if v_actor.role <> 'patient' or v_start is null then return v_taken; end if;
  if p_reason is null then raise exception using errcode = '22023', message = 'invalid reason'; end if;
  v_reason := app_private.clean(p_reason, 120, false);

  select * into v_doc from public.doctors as d where d.id = p_doctor_id
    and d.verification = 'verified' and d.retired_at is null for no key update;
  if not found then return v_taken; end if;
  v_now := clock_timestamp();
  select s.slot_end into v_end
    from app_private.free_slots(p_doctor_id, (v_start at time zone 'Europe/Belgrade')::date, v_now) as s
    where s.slot_start = v_start;
  if not found then return v_taken; end if;

  if (select count(*) from public.appointments as a where a.patient_id = v_actor.id
      and a.status = 'booked' and a.starts_at > v_now) >= 5 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  begin
    insert into public.appointments (doctor_id, patient_id, patient_name, starts_at, ends_at, minutes, reason)
    values (p_doctor_id, v_actor.id, v_actor.name, v_start, v_end, v_doc.slot_minutes, v_reason)
    returning * into v_appt;
  exception when exclusion_violation then
    return v_taken;
  end;

  v_when := app_private.appointment_when(v_start);
  perform app_private.notify(p_doctor_id, 'appointment', 'Termin i ri',
    app_private.short_name(v_actor.name) || ', ' || v_when || '.', '/doctor/week', null, v_actor.id);
  perform app_private.notify(v_actor.id, 'appointment', 'Termini u caktua',
    v_doc.name || ', ' || v_when || '.', '/patient/mine');
  return jsonb_build_object('ok', true, 'appointment', app_private.appointment_json(v_appt));
end;
$$;

create function public.cancel_appointment(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_a public.appointments;
begin
  if v_actor.role <> 'patient' then return 'not-allowed'; end if;
  select * into v_a from public.appointments as a where a.id = p_id and a.patient_id = v_actor.id and a.status = 'booked';
  if not found then return 'not-allowed'; end if;

  perform 1 from public.doctors as d where d.id = v_a.doctor_id for no key update;
  update public.appointments as a set status = 'cancelled'
    where a.id = p_id and a.patient_id = v_actor.id and a.status = 'booked' returning a.* into v_a;
  if not found then return 'not-allowed'; end if;
  perform app_private.notify(v_a.doctor_id, 'appointment', 'Termini u anulua',
    app_private.short_name(v_a.patient_name) || ' e anuloi terminin e ' ||
    app_private.appointment_when(v_a.starts_at) || '.', '/doctor/week', null, v_actor.id);
  return 'ok';
end;
$$;

create function public.set_appointment_status(p_id uuid, p_status public.appointment_status) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_id uuid;
begin
  if v_actor.role <> 'doctor' then return 'not-allowed'; end if;
  select d.id into v_id from public.appointments as a join public.doctors as d on d.id = a.doctor_id
    where a.id = p_id and d.owner_id = v_actor.id and d.retired_at is null for no key update of d;
  if not found then return 'not-allowed'; end if;

  update public.appointments as a set status = p_status where a.id = p_id
    and ((a.status = 'booked' and p_status in ('arrived', 'noshow')) or (a.status = 'arrived' and p_status = 'done'));
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

create function public.set_working_hours(p_doctor_id uuid, p_hours jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_day integer;
  v_row jsonb;
  v_minutes numeric;
  v_from numeric;
  v_to numeric;
  v_outside integer;
  v_invalid constant jsonb := '{"ok":false,"reason":"invalid"}';
begin
  if v_actor.role <> 'doctor' or not app_private.owns_doctor(p_doctor_id) then
    return '{"ok":false,"reason":"not-found"}';
  end if;
  if jsonb_typeof(p_hours) is distinct from 'object'
    or jsonb_typeof(p_hours->'days') is distinct from 'array'
    or jsonb_typeof(p_hours->'slotMinutes') is distinct from 'number' then return v_invalid; end if;
  if jsonb_array_length(p_hours->'days') <> 7 then return v_invalid; end if;
  v_minutes := (p_hours->>'slotMinutes')::numeric;
  if v_minutes not in (15, 20, 30, 45, 60) then return v_invalid; end if;
  for v_day in 0..6 loop
    v_row := p_hours->'days'->v_day;
    if v_row = 'null'::jsonb then continue; end if;
    if jsonb_typeof(v_row) is distinct from 'object' or jsonb_typeof(v_row->'from') is distinct from 'number'
      or jsonb_typeof(v_row->'to') is distinct from 'number' then return v_invalid; end if;
    v_from := (v_row->>'from')::numeric;
    v_to := (v_row->>'to')::numeric;
    if v_from < 0 or v_from > 1440 or v_to < 0 or v_to > 1440
      or mod(v_from, 5) <> 0 or mod(v_to, 5) <> 0 or v_to - v_from < v_minutes then
      return v_invalid;
    end if;
  end loop;

  update public.doctors as d set slot_minutes = v_minutes::smallint
    where d.id = p_doctor_id and d.owner_id = v_actor.id and d.retired_at is null;
  if not found then return '{"ok":false,"reason":"not-found"}'; end if;
  delete from public.doctor_hours as h where h.doctor_id = p_doctor_id;
  insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select p_doctor_id, (days.ordinality - 1)::smallint,
    (days.hours->>'from')::numeric::smallint, (days.hours->>'to')::numeric::smallint
  from jsonb_array_elements(p_hours->'days') with ordinality as days(hours, ordinality)
  where days.hours <> 'null'::jsonb;

  select count(*)::integer into v_outside from public.appointments as a
  cross join lateral (select a.starts_at at time zone 'Europe/Belgrade' as local_start,
    a.ends_at at time zone 'Europe/Belgrade' as local_end) as wall
  where a.doctor_id = p_doctor_id and a.starts_at > clock_timestamp() and a.status in ('booked', 'arrived')
    and not exists (select 1 from public.doctor_hours as h
      where h.doctor_id = p_doctor_id and h.weekday = extract(dow from wall.local_start)
        and wall.local_start >= wall.local_start::date + h.from_minute * interval '1 minute'
        and wall.local_end <= wall.local_start::date + h.to_minute * interval '1 minute');
  return jsonb_build_object('ok', true, 'outsideHours', v_outside);
end;
$$;

create function public.list_doctor_appointments(p_doctor_id uuid, p_from bigint, p_to bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.appointment_json(a) order by a.starts_at, a.id), '[]'::jsonb)
  from public.appointments as a where a.doctor_id = p_doctor_id and app_private.owns_doctor(p_doctor_id)
    and a.status <> 'cancelled' and a.starts_at >= app_private.from_ms(p_from) and a.starts_at < app_private.from_ms(p_to)
$$;

create function public.list_patient_appointments() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.appointment_json(a) ||
    jsonb_build_object('doctor', app_private.doctor_json(d, app_private.point(null, null)))
    order by a.starts_at, a.id), '[]'::jsonb)
  from public.appointments as a join public.doctors as d on d.id = a.doctor_id
  where a.patient_id = auth.uid() and app_private.has_role('patient') and a.status <> 'cancelled'
$$;

create function public.add_time_off(p_doctor_id uuid, p_start bigint, p_end bigint, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_start timestamptz := app_private.from_ms(p_start);
  v_end timestamptz := app_private.from_ms(p_end);
  v_id uuid;
  v_note text := nullif(regexp_replace(p_note, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
begin
  if v_actor.role <> 'doctor' then return '{"ok":false,"reason":"not-allowed"}'; end if;
  perform 1 from public.doctors as d where d.id = p_doctor_id and d.owner_id = v_actor.id
    and d.retired_at is null for no key update;
  if not found then return '{"ok":false,"reason":"not-allowed"}'; end if;
  if v_start is null or v_end is null or v_end <= v_start or char_length(v_note) > 250 then
    return '{"ok":false,"reason":"invalid"}';
  end if;
  if exists (select 1 from public.appointments as a where a.doctor_id = p_doctor_id
      and a.status in ('booked', 'arrived') and tstzrange(a.starts_at, a.ends_at) && tstzrange(v_start, v_end)) then
    return '{"ok":false,"reason":"has-appointments"}';
  end if;
  insert into public.doctor_time_off (doctor_id, starts_at, ends_at, note)
    values (p_doctor_id, v_start, v_end, v_note) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create function public.remove_time_off(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_doc uuid;
begin
  if v_actor.role <> 'doctor' then return 'not-allowed'; end if;
  select d.id into v_doc from public.doctor_time_off as o join public.doctors as d on d.id = o.doctor_id
    where o.id = p_id and d.owner_id = v_actor.id and d.retired_at is null for no key update of d;
  if not found then return 'not-allowed'; end if;
  delete from public.doctor_time_off as o where o.id = p_id and o.doctor_id = v_doc;
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

-- Convert epochs in the invoker query without exposing any private helper.
create function public.list_time_off(p_doctor_id uuid, p_from bigint, p_to bigint) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', o.id, 'doctorId', o.doctor_id, 'start', floor(extract(epoch from o.starts_at) * 1000)::bigint,
    'end', floor(extract(epoch from o.ends_at) * 1000)::bigint, 'note', o.note
    )) order by o.starts_at, o.id), '[]'::jsonb)
  from public.doctor_time_off as o
  where o.doctor_id = p_doctor_id
    and o.starts_at < case when p_to between -62135596800000 and 253402300799999
      then to_timestamp(p_to::double precision / 1000) end
    and o.ends_at > case when p_from between -62135596800000 and 253402300799999
      then to_timestamp(p_from::double precision / 1000) end and p_from < p_to
$$;

-- Account and verification.
create function public.get_my_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p.id, 'role', p.role, 'name', p.name, 'email', coalesce(u.email, ''),
    'linkedId', coalesce(ph.id, d.id)))
  from public.profiles as p join auth.users as u on u.id = p.id
  left join public.pharmacies as ph on ph.owner_id = p.id and p.role = 'pharmacy' and ph.retired_at is null
  left join public.doctors as d on d.owner_id = p.id and p.role = 'doctor' and d.retired_at is null
  where p.id = auth.uid()
$$;

create function public.set_license_file(p_path text) returns text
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

create function public.delete_my_account() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_provider uuid;
  v_id uuid;
  v_now timestamptz;
begin
  if v_actor.role = 'admin' then return 'not-allowed'; end if;

  if v_actor.role = 'patient' then
    -- Keep the same stock-first order as all other reservation transitions.
    for v_id in select r.id from public.reservations as r where r.patient_id = v_actor.id
      and r.status in ('pending', 'confirmed') order by r.pharmacy_id, r.medicine_id, r.id
    loop
      perform app_private.finish_reservation(v_id, 'cancelled', v_actor.id, true);
    end loop;
    update public.reservations as r set patient_id = null, patient_name = 'Pacient'
      where r.patient_id = v_actor.id;
    update public.medicine_requests as r set status = 'closed', patient_id = null, patient_name = 'Pacient'
      where r.patient_id = v_actor.id;

    -- Calendar mutations take the doctor rows before the appointment rows.
    perform d.id from public.doctors as d where exists (
      select 1 from public.appointments as a where a.doctor_id = d.id and a.patient_id = v_actor.id
    ) order by d.id for no key update;
    v_now := clock_timestamp();
    update public.appointments as a set patient_id = null, patient_name = 'Pacient', reason = '',
      status = case when a.starts_at >= v_now and a.status in ('booked', 'arrived') then 'cancelled' else a.status end
    where a.patient_id = v_actor.id;

  elsif v_actor.role = 'pharmacy' then
    update public.pharmacies as p set retired_at = clock_timestamp(), on_duty = false
      where p.owner_id = v_actor.id and p.retired_at is null returning p.id into v_provider;
    if v_provider is not null then
      for v_id in select r.id from public.reservations as r where r.pharmacy_id = v_provider
        and r.status in ('pending', 'confirmed') order by r.pharmacy_id, r.medicine_id, r.id
      loop
        perform app_private.finish_reservation(v_id, 'cancelled', v_actor.id, false);
      end loop;
      delete from public.provider_licenses as l where l.pharmacy_id = v_provider;
      delete from public.favorites as f where f.pharmacy_id = v_provider;
    end if;

  elsif v_actor.role = 'doctor' then
    update public.doctors as d set retired_at = clock_timestamp()
      where d.owner_id = v_actor.id and d.retired_at is null returning d.id into v_provider;
    if v_provider is not null then
      v_now := clock_timestamp();
      for v_id in
        update public.appointments as a set status = 'cancelled'
        where a.doctor_id = v_provider and a.starts_at >= v_now and a.status in ('booked', 'arrived')
        returning a.patient_id
      loop
        perform app_private.notify(v_id, 'appointment', 'Termini u anulua',
          'Mjeku e anuloi terminin.', '/patient/mine');
      end loop;
      delete from public.provider_licenses as l where l.doctor_id = v_provider;
      delete from public.favorites as f where f.doctor_id = v_provider;
    end if;
  end if;

  delete from public.notifications as n
  where n.recipient_id in (v_actor.id, v_provider) or n.subject_patient_id = v_actor.id;
  insert into public.audit_logs (actor_id, action, entity_id)
    values (v_actor.id, 'delete-account', v_actor.id);

  -- Push tokens, favorites and searches cascade through profiles. Storage object
  -- bytes require the Storage API. Leave object metadata intact for operators to
  -- remove with that API rather than orphan the underlying blobs by deleting rows.
  delete from auth.users as u where u.id = v_actor.id;
  return 'ok';
end;
$$;

create function app_private.verification_items()
returns table (
  kind public.provider_kind, entity_id uuid, status public.verification_status,
  submitted_at timestamptz, decided_at timestamptz, item jsonb
) language sql stable set search_path = '' as $$
  select l.kind, p.id, p.verification, l.submitted_at, l.decided_at,
    jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'id', p.id, 'name', p.name,
      'subtitle', p.subtitle, 'status', p.verification, 'licenseNumber', l.number,
      'licenseFile', coalesce(l.object_path, l.file_name), 'responsible', l.responsible,
      'submittedAt', app_private.ms(l.submitted_at), 'decidedAt', app_private.ms(l.decided_at), 'note', l.note))
  from public.provider_licenses as l
  join lateral (
    select ph.id, ph.name, ph.address as subtitle, ph.verification from public.pharmacies as ph
      where ph.id = l.pharmacy_id and ph.retired_at is null
    union all
    select d.id, d.name, d.specialty || ' · ' || d.clinic, d.verification from public.doctors as d
      where d.id = l.doctor_id and d.retired_at is null
  ) as p on true
$$;

create function public.list_verifications(p_status public.verification_status default 'pending') returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(v.item order by case when p_status = 'pending' then v.submitted_at end,
    v.decided_at desc nulls last, v.kind, v.entity_id), '[]'::jsonb)
  from app_private.verification_items() as v where app_private.has_role('admin') and v.status = p_status
$$;

create function public.get_verification(p_kind public.provider_kind, p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select v.item from app_private.verification_items() as v
  where app_private.has_role('admin') and v.kind = p_kind and v.entity_id = p_id
$$;

create function app_private.decide_verification(
  p_kind public.provider_kind, p_id uuid, p_decision public.verification_status, p_reason text,
  p_registry boolean, p_address boolean
) returns text language plpgsql volatile set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_reason text := nullif(regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_provider uuid;
  v_route text := '/' || p_kind::text || '/profile';
begin
  if v_actor.role <> 'admin' or p_kind is null then return 'not-allowed'; end if;
  if p_decision = 'verified' then
    if not (p_registry is true and p_address is true) then return 'not-allowed'; end if;
  elsif v_reason is null or char_length(v_reason) > 500 then
    return 'not-allowed';
  end if;

  if p_kind = 'pharmacy' then
    update public.pharmacies as p set verification = p_decision
    where p.id = p_id and p.verification = 'pending' and p.retired_at is null
      and exists (select 1 from public.provider_licenses as l where l.pharmacy_id = p.id and l.decided_at is null)
    returning p.id into v_provider;
  else
    update public.doctors as d set verification = p_decision
    where d.id = p_id and d.verification = 'pending' and d.retired_at is null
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

create function public.approve_verification(p_kind public.provider_kind, p_id uuid, p_registry boolean, p_address boolean)
returns text language sql volatile security definer set search_path = '' as $$
  select app_private.decide_verification(p_kind, p_id, 'verified', null, p_registry, p_address)
$$;

create function public.reject_verification(p_kind public.provider_kind, p_id uuid, p_reason text)
returns text language sql volatile security definer set search_path = '' as $$
  select app_private.decide_verification(p_kind, p_id, 'rejected', p_reason, false, false)
$$;

create function public.set_profile_location(p_kind public.provider_kind, p_id uuid, p_lat double precision, p_lng double precision)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_point extensions.geography;
begin
  if v_actor.role <> 'admin' or p_kind is null or p_lat is null or p_lng is null then return 'not-allowed'; end if;
  v_point := app_private.point(p_lat, p_lng);
  if p_kind = 'pharmacy' then
    update public.pharmacies as p set location = v_point, location_confirmed = true
    where p.id = p_id and p.retired_at is null;
  else
    update public.doctors as d set location = v_point, location_confirmed = true
    where d.id = p_id and d.retired_at is null;
  end if;
  if not found then return 'not-allowed'; end if;
  insert into public.audit_logs (actor_id, action, entity_id, details)
    values (v_actor.id, 'set-profile-location', p_id, jsonb_build_object('kind', p_kind));
  return 'ok';
end;
$$;

create function public.get_admin_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pendingPharmacies', (select count(*) from public.pharmacies as p where p.verification = 'pending' and p.retired_at is null),
    'pendingDoctors', (select count(*) from public.doctors as d where d.verification = 'pending' and d.retired_at is null),
    'activePharmacies', (select count(*) from public.pharmacies as p where p.verification = 'verified' and p.retired_at is null),
    'activeDoctors', (select count(*) from public.doctors as d where d.verification = 'verified' and d.retired_at is null),
    'openRequests', (select count(*) from public.medicine_requests as r where r.status = 'open'),
    'medicines', (select count(*) from public.medicines))
  where app_private.has_role('admin')
$$;

create function app_private.write_medicine(
  p_create boolean, p_id uuid, p_name text, p_strength text, p_form text, p_rx boolean, p_aliases text[]
) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_name text;
  v_strength text;
  v_form text;
  v_aliases text[];
  v_med public.medicines;
  v_constraint text;
begin
  if v_actor.role <> 'admin' then return '{"ok":false,"reason":"not-found"}'; end if;
  if not p_create then
    perform 1 from public.medicines as m where m.id = p_id for no key update;
    if not found then return '{"ok":false,"reason":"not-found"}'; end if;
  end if;
  v_name := app_private.clean(p_name, 160, false);
  if coalesce(v_name, '') = '' then return '{"ok":false,"reason":"missing-name"}'; end if;
  if p_strength is null or p_form is null or p_rx is null or p_aliases is null or cardinality(p_aliases) > 30
    or array_ndims(p_aliases) > 1 then
    raise exception using errcode = '22023', message = 'invalid medicine';
  end if;
  v_strength := app_private.clean(p_strength, 80, false);
  v_form := app_private.clean(p_form, 100, false);
  if app_private.medicine_key(v_name, v_strength) = '' then
    return '{"ok":false,"reason":"missing-name"}';
  end if;
  select coalesce(array_agg(app_private.clean(words.alias, 100) order by words.pos), '{}'::text[])
    into v_aliases from unnest(p_aliases) with ordinality as words(alias, pos);

  begin
    if p_create then
      insert into public.medicines (name, strength, form, rx, aliases)
      values (v_name, v_strength, v_form, p_rx, v_aliases) returning * into v_med;
    else
      update public.medicines as m set name = v_name, strength = v_strength, form = v_form, rx = p_rx, aliases = v_aliases
        where m.id = p_id returning m.* into v_med;
    end if;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'medicines_normalized_key' then return '{"ok":false,"reason":"duplicate"}'; end if;
    raise;
  end;
  insert into public.audit_logs (actor_id, action, entity_id)
    values (v_actor.id, case when p_create then 'add-medicine' else 'update-medicine' end, v_med.id);
  return jsonb_build_object('ok', true, 'medicine', app_private.medicine_json(v_med));
end;
$$;

create function public.add_medicine(p_name text, p_strength text, p_form text, p_rx boolean, p_aliases text[])
returns jsonb language sql volatile security definer set search_path = '' as $$
  select app_private.write_medicine(true, null, p_name, p_strength, p_form, p_rx, p_aliases)
$$;

create function public.update_medicine(p_id uuid, p_name text, p_strength text, p_form text, p_rx boolean, p_aliases text[])
returns jsonb language sql volatile security definer set search_path = '' as $$
  select app_private.write_medicine(false, p_id, p_name, p_strength, p_form, p_rx, p_aliases)
$$;

create function public.remove_medicine(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'admin' then return 'not-found'; end if;
  perform 1 from public.medicines as m where m.id = p_id for update;
  if not found then return 'not-found'; end if;
  -- Movement history keeps the catalogue row readable even when the last stock is zero.
  if exists (select 1 from public.inventory_movements as h where h.medicine_id = p_id)
    or exists (select 1 from public.reservations as r where r.medicine_id = p_id)
    or exists (select 1 from public.medicine_requests as r where r.medicine_id = p_id)
    or exists (select 1 from public.pharmacy_stock as s where s.medicine_id = p_id and s.qty > 0) then
    return 'in-use';
  end if;
  delete from public.medicines as m where m.id = p_id;
  insert into public.audit_logs (actor_id, action, entity_id) values (v_actor.id, 'remove-medicine', p_id);
  return 'ok';
end;
$$;

create function public.add_medicine_barcode(p_medicine_id uuid, p_barcode text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_barcode text := btrim(p_barcode);
begin
  if v_actor.role <> 'admin' or v_barcode is null or v_barcode !~ '^[0-9]{8,14}$' then return 'not-allowed'; end if;
  perform 1 from public.medicines as m where m.id = p_medicine_id for key share;
  if not found then return 'not-allowed'; end if;
  insert into public.medicine_barcodes (medicine_id, barcode) values (p_medicine_id, v_barcode)
    on conflict (barcode) do nothing;
  if not found then
    return case when exists (select 1 from public.medicine_barcodes as b
      where b.barcode = v_barcode and b.medicine_id = p_medicine_id) then 'ok' else 'not-allowed' end;
  end if;
  insert into public.audit_logs (actor_id, action, entity_id) values (v_actor.id, 'add-barcode', p_medicine_id);
  return 'ok';
end;
$$;

-- Notifications are already scoped by RLS, including Realtime reads.
create function public.list_notifications(p_recipient_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', n.id, 'recipientId', n.recipient_id, 'kind', n.kind, 'title', n.title, 'body', n.body,
    'at', floor(extract(epoch from n.created_at) * 1000)::bigint, 'read', n.read_at is not null, 'route', n.route
  )) order by n.created_at desc, n.id), '[]'::jsonb)
  from (
    select notice.id, notice.recipient_id, notice.kind, notice.title, notice.body, notice.route, notice.created_at,
      notice.read_at from public.notifications as notice where notice.recipient_id = p_recipient_id
    order by notice.created_at desc, notice.id limit 200
  ) as n
$$;

create function public.get_unread_count(p_recipient_id uuid) returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from public.notifications as n
  where n.recipient_id = p_recipient_id and n.read_at is null
$$;

create function public.mark_notification_read(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  update public.notifications as n set read_at = coalesce(n.read_at, clock_timestamp())
    where n.id = p_id and app_private.receives(n.recipient_id);
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

create function public.mark_all_notifications_read(p_recipient_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if not coalesce(app_private.receives(p_recipient_id), false) then return; end if;
  update public.notifications as n set read_at = clock_timestamp()
    where n.recipient_id = p_recipient_id and n.read_at is null;
end;
$$;

create function public.set_favorite(p_kind public.favorite_kind, p_target_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if p_kind is null or p_target_id is null or p_on is null then return 'not-allowed'; end if;
  if p_on then
    case p_kind
      when 'medicine' then
        perform 1 from public.medicines as m where m.id = p_target_id for key share;
      when 'pharmacy' then
        perform 1 from public.pharmacies as p where p.id = p_target_id
          and p.retired_at is null and p.verification = 'verified' for share;
      when 'doctor' then
        perform 1 from public.doctors as d where d.id = p_target_id
          and d.retired_at is null and d.verification = 'verified' for share;
    end case;
    if not found then return 'not-allowed'; end if;
    insert into public.favorites (profile_id, kind, target_id, medicine_id, pharmacy_id, doctor_id)
    values (v_actor.id, p_kind, p_target_id,
      case when p_kind = 'medicine' then p_target_id end,
      case when p_kind = 'pharmacy' then p_target_id end,
      case when p_kind = 'doctor' then p_target_id end)
    on conflict (profile_id, kind, target_id) do nothing;
  else
    delete from public.favorites as f where f.profile_id = v_actor.id and f.kind = p_kind and f.target_id = p_target_id;
  end if;
  return 'ok';
end;
$$;

create function public.list_favorites() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', f.kind, 'targetId', f.target_id,
    'createdAt', floor(extract(epoch from f.created_at) * 1000)::bigint)
    order by f.created_at desc, f.id), '[]'::jsonb)
  from public.favorites as f
$$;

create function public.add_recent_search(p_query text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_query text := app_private.clean(p_query, 160, false);
begin
  if coalesce(v_query, '') = '' then return 'not-allowed'; end if;
  insert into public.recent_searches (profile_id, query, searched_at)
  values (v_actor.id, v_query, clock_timestamp())
  on conflict (profile_id, query_key) do update set query = excluded.query, searched_at = excluded.searched_at;
  delete from public.recent_searches as r where r.id in (
    select old.id from public.recent_searches as old where old.profile_id = v_actor.id
      order by old.searched_at desc, old.id offset 10
  );
  return 'ok';
end;
$$;

create function public.list_recent_searches() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(r.query order by r.searched_at desc, r.id), '[]'::jsonb)
  from public.recent_searches as r
$$;

create function public.clear_recent_searches() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
begin
  delete from public.recent_searches as r where r.profile_id = v_actor.id;
end;
$$;

create function public.register_push_token(p_token text, p_platform public.push_platform) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_token text := app_private.clean(p_token, 512, false);
begin
  if coalesce(v_token, '') = '' or p_platform is null then return 'not-allowed'; end if;
  insert into public.push_devices (profile_id, token, platform, updated_at)
  values (v_actor.id, v_token, p_platform, clock_timestamp())
  on conflict (token) do update
    set profile_id = excluded.profile_id, platform = excluded.platform, updated_at = excluded.updated_at;
  delete from public.push_devices as d where d.profile_id = v_actor.id and d.id in (
    select old.id from public.push_devices as old where old.profile_id = v_actor.id
      order by old.updated_at desc, old.id offset 10
  );
  return 'ok';
end;
$$;

create function public.unregister_push_token(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_token text := app_private.clean(p_token, 512, false);
begin
  if coalesce(v_token, '') = '' then return 'not-allowed'; end if;
  delete from public.push_devices as d where d.profile_id = v_actor.id and d.token = v_token;
  return 'ok';
end;
$$;

-- Audit read access is for admins only through the audit table's RLS policy.
create function public.list_audit_logs() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', log.id, 'actorId', log.actor_id,
    'action', log.action, 'entityId', log.entity_id, 'details', log.details,
    'createdAt', floor(extract(epoch from log.created_at) * 1000)::bigint)
    order by log.created_at desc, log.id), '[]'::jsonb)
  from (select id, actor_id, action, entity_id, details, created_at
    from public.audit_logs order by created_at desc, id limit 500) as log
$$;

revoke all on all functions in schema public from public, anon, authenticated;

grant select (id, slot_minutes) on public.doctors to anon, authenticated;
grant select (id, kind, target_id, created_at) on public.favorites to authenticated;
grant select (id, query, searched_at) on public.recent_searches to authenticated;

grant execute on function
  public.list_medicines(),
  public.get_medicine(uuid),
  public.search_medicines(text),
  public.find_medicine_by_barcode(text),
  public.nearby_pharmacies(double precision, double precision, uuid, double precision),
  public.pharmacies_with_medicine(uuid, double precision, double precision),
  public.list_on_duty_pharmacies(double precision, double precision),
  public.get_pharmacy(uuid, double precision, double precision),
  public.list_pharmacy_availability(uuid),
  public.list_doctors(double precision, double precision),
  public.get_doctor(uuid, double precision, double precision),
  public.get_working_hours(uuid),
  public.list_free_slots(uuid, bigint)
to anon, authenticated;

grant execute on function
  public.reserve(uuid, uuid, public.pickup_for),
  public.confirm_reservation(uuid),
  public.reject_reservation(uuid),
  public.cancel_reservation(uuid),
  public.hand_over_reservation(uuid, text),
  public.get_reservation(uuid),
  public.list_patient_reservations(),
  public.list_pharmacy_reservations(uuid),
  public.find_reservation_by_code(uuid, text),
  public.broadcast_request(uuid, double precision, double precision),
  public.answer_request(uuid, uuid, public.request_answer),
  public.close_request(uuid),
  public.list_patient_requests(),
  public.list_pharmacy_requests(uuid),
  public.get_patient_summary(),
  public.get_pharmacy_summary(uuid),
  public.get_admin_summary(),
  public.get_stock(uuid, text),
  public.set_stock(uuid, uuid, integer),
  public.adjust_stock(uuid, uuid, integer),
  public.list_stock_history(uuid, uuid),
  public.set_on_duty(uuid, boolean),
  public.update_pharmacy_contact(uuid, text, text),
  public.book_appointment(uuid, bigint, text),
  public.cancel_appointment(uuid),
  public.set_appointment_status(uuid, public.appointment_status),
  public.set_working_hours(uuid, jsonb),
  public.list_doctor_appointments(uuid, bigint, bigint),
  public.list_patient_appointments(),
  public.add_time_off(uuid, bigint, bigint, text),
  public.remove_time_off(uuid),
  public.list_time_off(uuid, bigint, bigint),
  public.get_my_profile(),
  public.set_license_file(text),
  public.delete_my_account(),
  public.list_verifications(public.verification_status),
  public.get_verification(public.provider_kind, uuid),
  public.approve_verification(public.provider_kind, uuid, boolean, boolean),
  public.reject_verification(public.provider_kind, uuid, text),
  public.set_profile_location(public.provider_kind, uuid, double precision, double precision),
  public.add_medicine(text, text, text, boolean, text[]),
  public.update_medicine(uuid, text, text, text, boolean, text[]),
  public.remove_medicine(uuid),
  public.add_medicine_barcode(uuid, text),
  public.list_notifications(uuid),
  public.get_unread_count(uuid),
  public.mark_notification_read(uuid),
  public.mark_all_notifications_read(uuid),
  public.set_favorite(public.favorite_kind, uuid, boolean),
  public.list_favorites(),
  public.add_recent_search(text),
  public.list_recent_searches(),
  public.clear_recent_searches(),
  public.register_push_token(text, public.push_platform),
  public.unregister_push_token(text),
  public.list_audit_logs()
to authenticated;
