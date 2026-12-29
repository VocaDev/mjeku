-- Two corrections to the waiting list, from the review of 20261229000200_waitlist_openings.sql.

-- 1. A patient on the list who cancels or moves the own visit was told by the job about the hour they had just given up.
-- The same function as in 20261228000100, but that patient counts as told.
create or replace function app_private.on_appointment_waitlist() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_slot timestamptz;
  v_doctor text;
  v_patient uuid;
begin
  if tg_op = 'INSERT' then
    delete from public.waitlist as w where w.doctor_id = new.doctor_id and w.patient_id = new.patient_id;
    return null;
  end if;

  if old.status = 'cancelled' or (new.status <> 'cancelled' and new.starts_at = old.starts_at) then return null; end if;
  -- The doctor cancelled: nobody is there at that hour, so it is not offered to anybody.
  if new.status = 'cancelled' and app_private.owns_doctor(old.doctor_id) then return null; end if;
  if not exists (select 1 from app_private.waiting(old.doctor_id)) then return null; end if;

  -- Only a time a patient can really book: not past, not in time off, not outside the hours, not of a closed account.
  select d.name, s.slot_start into v_doctor, v_slot from public.doctors as d
    cross join lateral app_private.free_slots(d.id, (old.starts_at at time zone 'Europe/Belgrade')::date, clock_timestamp()) as s
    where d.id = old.doctor_id and d.verification = 'verified'
      and tstzrange(s.slot_start, s.slot_end) && tstzrange(old.starts_at, old.ends_at)
    order by s.slot_start limit 1;
  if not found then return null; end if;

  -- The patient who gave the slot up knows about it: not told, but marked, so that announce_openings() does not tell either.
  for v_patient in
    update public.waitlist as w set notified_at = now()
      from app_private.waiting(old.doctor_id) as v
      where w.doctor_id = v.doctor_id and w.patient_id = v.patient_id
      returning w.patient_id
  loop
    continue when v_patient = old.patient_id;
    perform app_private.notify(v_patient, 'appointment', 'U lirua një orë',
      v_doctor || ', ' || app_private.appointment_when(v_slot) || '. E merr ai që e cakton i pari.',
      '/patient/doctor/' || old.doctor_id,
      -- Once per released slot. When somebody books it and cancels again, that is another appointment.
      'slot-released:' || old.id || ':' || app_private.ms(old.starts_at) || ':' || v_patient);
  end loop;
  return null;
end;
$$;

-- 2. At least 6 hours between "Ka orë të lira" and the last notice for the same doctor, however often the doctor closes
-- and opens hours. It is only put off: when there is still a free hour after that time, the next run tells it. A released
-- hour ("U lirua një orë") is still told at once, because each one is another hour.
create or replace function app_private.announce_openings(p_now timestamptz default now()) returns void
language plpgsql set search_path = '' as $$
declare
  v_doc record;
  v_slot timestamptz;
  v_patient uuid;
begin
  for v_doc in select d.id, d.name from public.doctors as d
    where d.verification = 'verified' and d.retired_at is null and exists (select 1 from app_private.waiting(d.id))
  loop
    v_slot := app_private.first_open_slot(v_doc.id, p_now);
    if v_slot is null then
      update public.waitlist as w set full_at = p_now where w.doctor_id = v_doc.id and w.notified_at >= w.full_at;
      continue;
    end if;
    -- A new day opens at midnight, but nobody is woken for it.
    if extract(hour from p_now at time zone 'Europe/Belgrade') not between 8 and 20 then continue; end if;
    -- Never waits for a row that a cancellation or a booking is using: the next run takes it.
    for v_patient in
      update public.waitlist as w set notified_at = p_now
        where w.doctor_id = v_doc.id and w.patient_id in (
          select f.patient_id from public.waitlist as f
            where f.doctor_id = v_doc.id and f.created_at > now() - interval '30 days'
              and (f.notified_at is null or (f.full_at > f.notified_at and f.notified_at <= p_now - interval '6 hours'))
            for update skip locked)
        returning w.patient_id
    loop
      -- "slot-released:" gives it the short push lifetime of a released hour.
      perform app_private.notify(v_patient, 'appointment', 'Ka orë të lira',
        v_doc.name || ', ora e parë: ' || app_private.appointment_when(v_slot) || '. E merr ai që e cakton i pari.',
        '/patient/doctor/' || v_doc.id,
        'slot-released:open:' || v_doc.id || ':' || app_private.ms(p_now) || ':' || v_patient);
    end loop;
  end loop;
end;
$$;
