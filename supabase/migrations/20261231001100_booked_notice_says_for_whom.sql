-- "Termini u caktua" and "Mjeku e anuloi terminin" say who the visit is for, when it was booked for somebody else, as
-- the reminder does.

-- Only the name in the patient's notice is new, the rest is from 20261231000500_booked_for_somebody_else.sql.
create or replace function public.book_appointment(p_doctor_id uuid, p_start bigint, p_reason text, p_for_name text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
  v_start timestamptz := app_private.from_ms(p_start);
  v_end timestamptz;
  v_doc public.doctors;
  v_appt public.appointments;
  v_now timestamptz;
  v_when text;
  v_reason text;
  v_name text;
  v_taken constant jsonb := '{"ok":false,"reason":"slot-taken"}';
begin
  if v_actor.role <> 'patient' or v_start is null then return v_taken; end if;
  if p_reason is null then raise exception using errcode = '22023', message = 'invalid reason'; end if;
  v_reason := app_private.clean(p_reason, 120, false);
  -- An empty name is an error, not a visit for the owner of the account.
  v_name := case when p_for_name is null then v_actor.name else app_private.clean(p_for_name, 120) end;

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
    insert into public.appointments (doctor_id, patient_id, patient_name, for_other, starts_at, ends_at, minutes, reason)
    values (p_doctor_id, v_actor.id, v_name, p_for_name is not null, v_start, v_end, v_doc.slot_minutes, v_reason)
    returning * into v_appt;
  exception when exclusion_violation then
    return v_taken;
  end;

  v_when := app_private.appointment_when(v_start);
  perform app_private.notify(p_doctor_id, 'appointment', 'Termin i ri',
    app_private.short_name(v_name) || ', ' || v_when || '.', '/doctor/week', null, v_actor.id);
  perform app_private.notify(v_actor.id, 'appointment', 'Termini u caktua',
    v_doc.name || ', ' || case when v_appt.for_other then 'për ' || app_private.short_name(v_name) || ', ' else '' end
      || v_when || '.', '/patient/mine');
  return jsonb_build_object('ok', true, 'appointment', app_private.appointment_json(v_appt));
end;
$$;

-- The same for the cancellation, the rest is from 20261231000300_cancelled_appointments.sql.
create or replace function public.cancel_appointment_by_doctor(p_id uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_reason text;
  v_doc public.doctors;
  v_a public.appointments;
begin
  if v_actor.role <> 'doctor' then return 'not-allowed'; end if;
  v_reason := app_private.clean(p_reason, 120);

  -- The doctor row first, like every other calendar change.
  select d.* into v_doc from public.appointments as a join public.doctors as d on d.id = a.doctor_id
    where a.id = p_id and d.owner_id = v_actor.id and d.retired_at is null for no key update of d;
  if not found then return 'not-allowed'; end if;

  update public.appointments as a set status = 'cancelled',
      cancel_reason = case when a.patient_id is null then '' else v_reason end
    where a.id = p_id and a.status = 'booked' and a.starts_at > clock_timestamp() returning a.* into v_a;
  if not found then return 'not-allowed'; end if;

  -- A patient who has deleted the account has no id here, and notify() then writes nothing.
  perform app_private.notify(v_a.patient_id, 'appointment', 'Mjeku e anuloi terminin',
    v_doc.name || ', ' || case when v_a.for_other then 'për ' || app_private.short_name(v_a.patient_name) || ', ' else '' end
      || app_private.appointment_when(v_a.starts_at) || '. Arsyeja: ' || v_reason,
    '/patient/doctor/' || v_doc.id);
  return 'ok';
end;
$$;

revoke all on function public.book_appointment(uuid, bigint, text, text), public.cancel_appointment_by_doctor(uuid, text)
  from public, anon, authenticated;
grant execute on function public.book_appointment(uuid, bigint, text, text), public.cancel_appointment_by_doctor(uuid, text)
  to authenticated;
