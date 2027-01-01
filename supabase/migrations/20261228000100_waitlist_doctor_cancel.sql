-- A correction to 20261226000700_waitlist.sql, now that the doctor can cancel (20261226000500). The same function with
-- one rule more: a visit the doctor cancels is not announced as a free hour. add_time_off() refuses while the visit is
-- booked, so the doctor cannot close that hour before cancelling.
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

  -- Not the patient who gave the slot up or lost it.
  for v_patient in
    update public.waitlist as w set notified_at = now()
      from app_private.waiting(old.doctor_id) as v
      where w.doctor_id = v.doctor_id and w.patient_id = v.patient_id and w.patient_id is distinct from old.patient_id
      returning w.patient_id
  loop
    perform app_private.notify(v_patient, 'appointment', 'U lirua një orë',
      v_doctor || ', ' || app_private.appointment_when(v_slot) || '. E merr ai që e cakton i pari.',
      '/patient/doctor/' || old.doctor_id,
      -- Once per released slot. When somebody books it and cancels again, that is another appointment.
      'slot-released:' || old.id || ':' || app_private.ms(old.starts_at) || ':' || v_patient);
  end loop;
  return null;
end;
$$;
