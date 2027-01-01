-- Reservation rules agreed in PR #16 (issue #22):
-- - a pending reservation without an answer closes as 'unanswered' after 60 minutes, counted without a pause;
-- - no new reservation while the pharmacy is closed. A pharmacy on duty counts as open at any hour (PR #20).

alter table public.reservations add constraint reservations_unanswered_check
  check (status <> 'unanswered' or (confirmed_at is null and closed_at = created_at + interval '60 minutes'));
create index reservations_pending_idx on public.reservations (created_at) where status = 'pending';

-- The same reading of the label as openStatus in src/components/hours.ts, in Kosovo time. The label is what the
-- pharmacy edits and the patient sees; pharmacy_hours has no way to be edited yet.
-- A label in another format does not say when the pharmacy is closed, so it blocks nothing.
create function app_private.pharmacy_open(p_hours text, p_at timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select case
    when m.parts is null then true
    when m.parts[2]::time < m.parts[1]::time then l.at >= m.parts[1]::time or l.at < m.parts[2]::time
    else l.at >= m.parts[1]::time and l.at < m.parts[2]::time
  end
  from (select regexp_match(p_hours, '^((?:[01][0-9]|2[0-3]):[0-5][0-9])–((?:[01][0-9]|2[0-3]):[0-5][0-9])$') as parts) as m
  cross join (select (p_at at time zone 'Europe/Belgrade')::time as at) as l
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
        v_med || ' nuk u mor brenda 2 orëve; copa u lirua.', v_route);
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

-- The caller holds the row lock and has checked the 60 minutes.
create function app_private.close_unanswered(p_r public.reservations) returns void
language plpgsql volatile set search_path = '' as $$
begin
  update public.reservations as r set status = 'unanswered', closed_at = r.created_at + interval '60 minutes'
    where r.id = p_r.id and r.status = 'pending' returning r.* into p_r;
  if found then perform app_private.reservation_notice(p_r, 'unanswered'); end if;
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

  update public.reservations as r set status = 'confirmed', confirmed_at = v_now, expires_at = v_now + interval '2 hours'
  where r.id = p_id returning r.* into v_r;
  perform app_private.reservation_notice(v_r, 'confirmed');
  return 'ok';
end;
$$;

create or replace function app_private.finish_reservation(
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
    elsif v_r.status = 'pending' and v_r.created_at <= v_now - interval '60 minutes' then
      perform app_private.close_unanswered(v_r);
      return 'ok';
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

create or replace function app_private.expire_due_reservations() returns integer
language plpgsql volatile set search_path = '' as $$
declare
  v_cutoff timestamptz := clock_timestamp();
  v_candidate record;
  v_r public.reservations;
  v_count integer := 0;
begin
  for v_candidate in
    select r.id, r.pharmacy_id, r.medicine_id from public.reservations as r
    where r.status = 'confirmed' and r.expires_at <= v_cutoff
    order by r.pharmacy_id, r.medicine_id, r.id
  loop
    -- Confirmation always creates this stock row before taking the reservation lock.
    -- Skip busy keys at either step so concurrent workers never wait on one another.
    perform 1 from public.pharmacy_stock as s where s.pharmacy_id = v_candidate.pharmacy_id
      and s.medicine_id = v_candidate.medicine_id for update skip locked;
    if not found then continue; end if;
    select * into v_r from public.reservations as r where r.id = v_candidate.id
      and r.status = 'confirmed' and r.expires_at <= v_cutoff for update skip locked;
    if not found then continue; end if;

    update public.reservations as r set status = 'expired', closed_at = r.expires_at
      where r.id = v_r.id returning r.* into v_r;
    perform app_private.reservation_notice(v_r, 'expired');
    v_count := v_count + 1;
  end loop;

  -- A pending reservation holds no box, so its stock row is not needed.
  for v_r in
    select r.* from public.reservations as r
    where r.status = 'pending' and r.created_at <= v_cutoff - interval '60 minutes'
    order by r.created_at, r.id for update skip locked
  loop
    perform app_private.close_unanswered(v_r);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function app_private.pharmacy_open(text, timestamptz), app_private.close_unanswered(public.reservations)
  from public, anon, authenticated;
