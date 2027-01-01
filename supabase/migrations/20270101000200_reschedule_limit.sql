-- At most 10 moves of visits in an hour per patient, like bookings. Every move tells the doctor, and the waiting list hears
-- about the hour that was given up.

-- Only moves that happened, and only of the last hour: the next move of the same patient removes the older ones.
create table app_private.appointment_moves (
  id bigint generated always as identity primary key,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  moved_at timestamptz not null
);
create index appointment_moves_patient_idx on app_private.appointment_moves (patient_id, moved_at);
alter table app_private.appointment_moves enable row level security;
revoke all on app_private.appointment_moves from public, anon, authenticated;

-- As in 20261226000600_reschedule_appointment.sql and later; only the limit is new. A try that doesn't move the visit doesn't count.
create or replace function public.reschedule_appointment(p_id uuid, p_start bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- Locks the account, so two moves at once can't pass the limit together.
  v_actor public.profiles := app_private.actor(true);
  v_start timestamptz := app_private.from_ms(p_start);
  v_end timestamptz;
  v_now timestamptz;
  v_doc public.doctors;
  v_old public.appointments;
  v_new public.appointments;
  v_refused constant jsonb := '{"ok":false,"reason":"not-allowed"}';
  v_taken constant jsonb := '{"ok":false,"reason":"slot-taken"}';
begin
  if v_actor.role <> 'patient' then return v_refused; end if;

  -- The doctor row first, like every other calendar change; the appointment is read again under that lock.
  select d.* into v_doc from public.appointments as a join public.doctors as d on d.id = a.doctor_id
    where a.id = p_id and a.patient_id = v_actor.id and d.verification = 'verified' and d.retired_at is null
    for no key update of d;
  if not found then return v_refused; end if;
  v_now := clock_timestamp();
  -- Up to two hours before the start; later the patient can only cancel.
  select * into v_old from public.appointments as a
    where a.id = p_id and a.patient_id = v_actor.id and a.status = 'booked' and a.starts_at >= v_now + interval '2 hours'
    for update;
  if not found then return v_refused; end if;

  if v_start is null then return v_taken; end if;
  select s.slot_end into v_end
    from app_private.free_slots(v_doc.id, (v_start at time zone 'Europe/Belgrade')::date, v_now) as s
    where s.slot_start = v_start;
  if not found then return v_taken; end if;

  delete from app_private.appointment_moves as m where m.patient_id = v_actor.id and m.moved_at < v_now - interval '1 hour';
  if (select count(*) from app_private.appointment_moves as m where m.patient_id = v_actor.id) >= 10 then
    raise exception using errcode = 'P0001', message = 'limit-reached';
  end if;

  begin
    update public.appointments as a set starts_at = v_start, ends_at = v_end, minutes = v_doc.slot_minutes
      where a.id = p_id returning a.* into v_new;
  exception when exclusion_violation then
    return v_taken;
  end;
  insert into app_private.appointment_moves (patient_id, moved_at) values (v_actor.id, v_now);

  -- A reminder already sent was for the old time. Without its key, send_reminders() sends one for the new time.
  update public.notifications as n set dedupe_key = null where n.dedupe_key = 'appointment-reminder:' || p_id;

  perform app_private.notify(v_doc.id, 'appointment', 'Termini u zhvendos',
    app_private.short_name(v_new.patient_name) || ': nga ' || app_private.appointment_when(v_old.starts_at) ||
    ', tani ' || app_private.appointment_when(v_new.starts_at) || '.', '/doctor/week', null, v_actor.id);
  return jsonb_build_object('ok', true, 'appointment', app_private.appointment_json(v_new));
end;
$$;

revoke all on function public.reschedule_appointment(uuid, bigint) from public, anon, authenticated;
grant execute on function public.reschedule_appointment(uuid, bigint) to authenticated;
