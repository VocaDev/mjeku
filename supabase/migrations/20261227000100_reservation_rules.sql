-- Rules agreed in PR #20 (docs/PROPOZIMI-003.md, section 4):
-- 2: a reservation within 60 minutes of the pharmacy's "E kemi" is confirmed at once, when a box is free;
-- 3: a confirmed box is held until closing time, when that comes before the 2 hours;
-- 5: a request closes when the patient reserves or after 24 hours, and the patient hears when every pharmacy said no;
-- 8: "Nuk erdhi" can become "Erdhi" on the day of the visit.

-- The first check of the table: expires_at was always confirmed_at + 2 hours.
alter table public.reservations drop constraint reservations_check;
alter table public.reservations add constraint reservations_hold_check check (
  (confirmed_at is null and expires_at is null)
  or (confirmed_at is not null and expires_at is not null and confirmed_at >= created_at
    and expires_at > confirmed_at and expires_at <= confirmed_at + interval '2 hours'));

alter table public.medicine_requests add column none_notified_at timestamptz;
create index medicine_requests_open_idx on public.medicine_requests (created_at) where status = 'open';

-- 2 hours, or the closing time when it comes first. A pharmacy on duty, open all day, with hours in another format,
-- or confirming after it closed has no closing time to wait for: 2 hours.
create function app_private.hold_until(p_hours text, p_on_duty boolean, p_at timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select least(p_at + interval '2 hours', case
    when p_on_duty or m.parts is null or not app_private.pharmacy_open(p_hours, p_at) then null
    -- Hours that pass midnight close tomorrow, unless it is already past midnight.
    else (l.at::date + case when l.at::time >= m.parts[2]::time then 1 else 0 end + m.parts[2]::time)
      at time zone 'Europe/Belgrade'
  end)
  from (select regexp_match(p_hours, '^((?:[01][0-9]|2[0-3]):[0-5][0-9])–((?:[01][0-9]|2[0-3]):[0-5][0-9])$') as parts) as m
  cross join (select p_at at time zone 'Europe/Belgrade' as at) as l
$$;

create or replace function app_private.reservation_notice(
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
        v_med || ' nuk u mor deri në ' || app_private.hhmm(p_r.expires_at) || '; copa u lirua.', v_route);
      perform app_private.notify(p_r.pharmacy_id, 'reservation', 'Rezervimi skadoi',
        p_r.patient_name || ' nuk e mori ' || v_med || '; copa është e lirë.',
        '/pharmacy/reservations', null, p_r.patient_id);
    when 'unanswered' then
      perform app_private.notify(p_r.patient_id, 'reservation', 'Barnatorja nuk u përgjigj',
        v_pharmacy || ' nuk u përgjigj brenda 60 minutave për ' || v_med || '. Shiko barnatoret e tjera që e kanë.',
        '/patient/medicine/' || p_r.medicine_id);
      perform app_private.notify(p_r.pharmacy_id, 'reservation', 'Rezervimi skadoi pa përgjigje',
        p_r.patient_name || ' kërkoi ' || v_med || ', por rezervimi nuk u konfirmua brenda 60 minutave.',
        '/pharmacy/reservations', null, p_r.patient_id);
  end case;
end;
$$;

create or replace function public.reserve(p_med_id uuid, p_pharmacy_id uuid, p_for_whom public.pickup_for) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_hour_start timestamptz := clock_timestamp() - interval '1 hour';
  v_r public.reservations;
  v_code_start integer := floor(random() * 9000)::integer;
  v_constraint text;
  v_hours text;
  v_on_duty boolean;
  v_qty integer;
  v_request uuid;
begin
  if v_actor.role <> 'patient' or p_for_whom is null then return null; end if;

  select p.hours, p.on_duty into v_hours, v_on_duty from public.pharmacies as p where p.id = p_pharmacy_id
    and p.verification = 'verified' and p.retired_at is null for share;
  if not found then return null; end if;
  perform 1 from public.medicines as m where m.id = p_med_id for key share;
  if not found then return null; end if;

  select * into v_r from public.reservations as r where r.patient_id = v_actor.id
    and r.pharmacy_id = p_pharmacy_id and r.medicine_id = p_med_id and r.status in ('pending', 'confirmed');
  if found then return app_private.reservation_json(v_r); end if;

  if not v_on_duty and not app_private.pharmacy_open(v_hours, clock_timestamp()) then
    raise exception using errcode = 'P0001', message = 'pharmacy-closed';
  end if;

  if (select count(*) from public.reservations as r
      where r.patient_id = v_actor.id and r.status in ('pending', 'confirmed')) >= 5 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  if (select count(*) from public.reservations as r
      where r.patient_id = v_actor.id and r.created_at >= v_hour_start) >= 10 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  -- Ensure every reservation has a stock lock row, even before a stock report.
  v_qty := app_private.lock_stock(p_pharmacy_id, p_med_id);
  -- The patient's open request for this medicine ends with the reservation, at whichever pharmacy it is.
  select r.id into v_request from public.medicine_requests as r
    where r.patient_id = v_actor.id and r.medicine_id = p_med_id and r.status = 'open' for update;
  -- Try each four-digit code at most once, starting at a random offset.
  for v_attempt in 0..8999 loop
    begin
      insert into public.reservations (code, medicine_id, pharmacy_id, patient_id, patient_name, for_whom, created_at)
      values ((1000 + (v_code_start + v_attempt) % 9000)::text, p_med_id, p_pharmacy_id, v_actor.id,
        app_private.short_name(v_actor.name), p_for_whom, clock_timestamp())
      returning * into v_r;
      update public.medicine_requests as r set status = 'closed' where r.id = v_request;
      -- "E kemi" in the last 60 minutes is already the pharmacy's answer: a free box is held at once.
      if v_qty > app_private.held(p_pharmacy_id, p_med_id, v_r.created_at)
        and exists (select 1 from public.request_targets as t where t.request_id = v_request
          and t.pharmacy_id = p_pharmacy_id and t.answer = 'has'
          and t.answered_at > v_r.created_at - interval '60 minutes') then
        update public.reservations as r set status = 'confirmed', confirmed_at = r.created_at,
          expires_at = app_private.hold_until(v_hours, v_on_duty, r.created_at)
          where r.id = v_r.id returning r.* into v_r;
        perform app_private.reservation_notice(v_r, 'confirmed');
        perform app_private.notify(v_r.pharmacy_id, 'reservation', 'Rezervim i konfirmuar',
          v_r.patient_name || ' rezervoi ' || m.name || case when m.strength = '' then '' else ' ' || m.strength end
          || ' pas përgjigjes "E kemi". Mbaje deri në ' || app_private.hhmm(v_r.expires_at) || '.',
          '/pharmacy/reservations', null, v_r.patient_id)
          from public.medicines as m where m.id = v_r.medicine_id;
      else
        perform app_private.reservation_notice(v_r, 'pending');
      end if;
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

create or replace function public.confirm_reservation(p_id uuid) returns text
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
  -- Do not depend on the minute the cron job runs.
  if v_r.created_at <= v_now - interval '60 minutes' then
    perform app_private.close_unanswered(v_r);
    return 'not-pending';
  end if;
  if v_qty <= app_private.held(v_r.pharmacy_id, v_r.medicine_id, v_now) then return 'no-stock'; end if;

  update public.reservations as r set status = 'confirmed', confirmed_at = v_now, expires_at = (
    select app_private.hold_until(p.hours, p.on_duty, v_now) from public.pharmacies as p where p.id = r.pharmacy_id)
  where r.id = p_id returning r.* into v_r;
  perform app_private.reservation_notice(v_r, 'confirmed');
  return 'ok';
end;
$$;

create or replace function public.answer_request(p_request_id uuid, p_pharmacy_id uuid, p_answer public.request_answer)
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
  -- Do not depend on the minute the cron job runs.
  if v_r.created_at <= v_now - interval '24 hours' then return 'not-allowed'; end if;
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
  elsif v_r.none_notified_at is null and not exists (
    -- A pharmacy that closed its account or is not verified any more will not answer.
    select 1 from public.request_targets as t join public.pharmacies as p on p.id = t.pharmacy_id
    where t.request_id = v_r.id and t.answer is distinct from 'no'
      and p.verification = 'verified' and p.retired_at is null
  ) then
    update public.medicine_requests as r set none_notified_at = v_now where r.id = v_r.id;
    select 'Barnatoret afër nuk e kanë ' || m.name || '. Kërkesa mbetet e hapur deri në '
      || app_private.hhmm(v_r.created_at + interval '24 hours') || '. Të njoftojmë nëse e gjen ndonjëra.' into v_body
    from public.medicines as m where m.id = v_r.medicine_id;
    perform app_private.notify(v_r.patient_id, 'request', 'Asnjëra s''e ka', v_body, '/patient/mine');
  end if;
  return 'ok';
end;
$$;

create function app_private.close_old_requests() returns integer
language plpgsql volatile set search_path = '' as $$
declare
  v_r public.medicine_requests;
  v_count integer := 0;
begin
  for v_r in
    select r.* from public.medicine_requests as r
    where r.status = 'open' and r.created_at <= clock_timestamp() - interval '24 hours'
    order by r.created_at, r.id for update skip locked
  loop
    update public.medicine_requests as r set status = 'closed' where r.id = v_r.id;
    perform app_private.notify(v_r.patient_id, 'request', 'Kërkesa u mbyll',
      'Kaluan 24 orë nga kërkesa për ' || m.name || '. Dërgoje përsëri nëse ende të duhet.',
      '/patient/medicine/' || v_r.medicine_id)
      from public.medicines as m where m.id = v_r.medicine_id and v_r.patient_id is not null;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.set_appointment_status(p_id uuid, p_status public.appointment_status) returns text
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
    and ((a.status = 'booked' and p_status in ('arrived', 'noshow')) or (a.status = 'arrived' and p_status = 'done')
      -- A late patient: only on the day of the visit, in Kosovo time.
      or (a.status = 'noshow' and p_status = 'arrived' and (a.starts_at at time zone 'Europe/Belgrade')::date
        = (clock_timestamp() at time zone 'Europe/Belgrade')::date));
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

revoke all on function app_private.hold_until(text, boolean, timestamptz), app_private.close_old_requests()
  from public, anon, authenticated;
select cron.schedule('mjeku-close-requests', '* * * * *', 'select app_private.close_old_requests()');
