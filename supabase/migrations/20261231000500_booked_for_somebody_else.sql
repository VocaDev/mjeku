-- A visit booked for somebody else (a child, a parent), and the earlier visits of the same person for the doctor. The
-- two belong together: one account can book for several people, and their histories must not mix.

-- patient_name is whoever comes to the doctor. for_other: that is not the owner of the account in patient_id.
alter table public.appointments add column for_other boolean not null default false;

-- As in 20261130000300, with "bookedBy", the name of the account, when the visit is for somebody else. After the account
-- is deleted there is no name to give.
create or replace function app_private.appointment_json(p_a public.appointments) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_build_object(
    'id', p_a.id, 'doctorId', p_a.doctor_id,
    'patientId', case when p_a.patient_id = auth.uid() then p_a.patient_id::text else '' end,
    'patientName', p_a.patient_name, 'start', app_private.ms(p_a.starts_at),
    'minutes', p_a.minutes, 'reason', p_a.reason, 'status', p_a.status)
    || jsonb_strip_nulls(jsonb_build_object('bookedBy', case when p_a.for_other then
      (select p.name from public.profiles as p where p.id = p_a.patient_id) end))
$$;

-- One more parameter, so the old function goes: with both, a call without the name would fit either. The app that does
-- not send a name yet keeps working. Only the name is new, the rest is from 20261231000100_booking_and_licence_checks.sql.
drop function public.book_appointment(uuid, bigint, text);
create function public.book_appointment(p_doctor_id uuid, p_start bigint, p_reason text, p_for_name text default null)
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
    v_doc.name || ', ' || v_when || '.', '/patient/mine');
  return jsonb_build_object('ok', true, 'appointment', app_private.appointment_json(v_appt));
end;
$$;

-- What the doctor of a visit may know about the person who comes: that person's finished visits at the same doctor in the
-- year before it, newest first. It takes the visit and not a patient, and the account's id stays out of the answer.
-- Somebody the account booked for is matched by name: a name written another way shows less, never somebody else.
create function public.list_earlier_visits(p_appointment_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.appointment_json(a) order by a.starts_at desc, a.id), '[]'::jsonb)
  from public.appointments as v
  join public.appointments as a on a.doctor_id = v.doctor_id and a.patient_id = v.patient_id
    and a.for_other = v.for_other
    and (not v.for_other or lower(regexp_replace(a.patient_name, '[[:space:]]+', ' ', 'g'))
      = lower(regexp_replace(v.patient_name, '[[:space:]]+', ' ', 'g')))
  where v.id = p_appointment_id and app_private.owns_doctor(v.doctor_id)
    and a.status = 'done' and a.starts_at < v.starts_at and a.starts_at >= v.starts_at - interval '1 year'
$$;

revoke all on function public.book_appointment(uuid, bigint, text, text), public.list_earlier_visits(uuid)
  from public, anon, authenticated;
grant execute on function public.book_appointment(uuid, bigint, text, text), public.list_earlier_visits(uuid)
  to authenticated;
