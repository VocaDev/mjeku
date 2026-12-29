-- Two rules the app relied on but the database did not check: how often a patient can book, and that an approval has a
-- licence to look at.

-- At most 10 bookings in an hour, like reservations and requests. Only the second limit is new, the rest is from
-- 20261130000300_functions.sql.
create or replace function public.book_appointment(p_doctor_id uuid, p_start bigint, p_reason text) returns jsonb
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

  -- Cancelled ones count too: every booking tells the doctor, and every cancellation the whole waiting list.
  if (select count(*) from public.appointments as a where a.patient_id = v_actor.id
      and a.created_at >= v_now - interval '1 hour') >= 10 then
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

-- An approval needs the licence file: `needs-license` until it is uploaded. Refusing does not. Only the two checks of
-- object_path are new, the rest is from 20261217000100_review_fixes.sql.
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
    -- Nothing to compare with the official register: a registration with an email to confirm has no file until its owner
    -- signs in and uploads it.
    if exists (select 1 from public.provider_licenses as l where l.decided_at is null and l.object_path is null
        and ((p_kind = 'pharmacy' and l.pharmacy_id = p_id) or (p_kind = 'doctor' and l.doctor_id = p_id))) then
      return 'needs-license';
    end if;
  elsif v_reason is null or char_length(v_reason) > 500 then
    return 'not-allowed';
  end if;

  if p_kind = 'pharmacy' then
    update public.pharmacies as p set verification = p_decision
    where p.id = p_id and p.verification = 'pending' and p.retired_at is null
      and (p_decision <> 'verified' or p.location_confirmed)
      and exists (select 1 from public.provider_licenses as l where l.pharmacy_id = p.id and l.decided_at is null
        and (p_decision <> 'verified' or l.object_path is not null))
    returning p.id into v_provider;
  else
    update public.doctors as d set verification = p_decision
    where d.id = p_id and d.verification = 'pending' and d.retired_at is null
      and (p_decision <> 'verified' or d.location_confirmed)
      and exists (select 1 from public.provider_licenses as l where l.doctor_id = d.id and l.decided_at is null
        and (p_decision <> 'verified' or l.object_path is not null))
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

revoke all on function public.book_appointment(uuid, bigint, text),
  app_private.decide_verification(public.provider_kind, uuid, public.verification_status, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.book_appointment(uuid, bigint, text) to authenticated;
