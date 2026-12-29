-- The waiting list also hears when the doctor opens hours: new working hours, a closed period that is removed, or a new
-- day that comes within the 7 days the app shows. Released appointments are still announced at once by their trigger.
-- A job looks at the calendar, so hours that are changed and taken back within minutes tell nobody.

-- Whose cancellation it was: an hour the doctor cancelled is not offered (20261228000100).
alter table public.appointments add column cancelled_by_doctor boolean not null default false;
create function app_private.mark_doctor_cancellation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.cancelled_by_doctor := app_private.owns_doctor(old.doctor_id);
  return new;
end;
$$;
create trigger appointments_cancelled_by before update of status on public.appointments
  for each row when (old.status <> 'cancelled' and new.status = 'cancelled')
  execute function app_private.mark_doctor_cancellation();

-- When the doctor was last seen without a free hour. The patient is told once for each time that ends:
-- when full_at is later than the last notice. Patients join when there is no free hour.
alter table public.waitlist add column full_at timestamptz not null default now();

-- The first free hour in the 7 days the app shows, without the hours the doctor cancelled.
create function app_private.first_open_slot(p_doctor_id uuid, p_now timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select min(s.slot_start) from generate_series(0, 6) as day(n)
  cross join lateral app_private.free_slots(p_doctor_id, (p_now at time zone 'Europe/Belgrade')::date + day.n, p_now) as s
  where not exists (select 1 from public.appointments as a
    where a.doctor_id = p_doctor_id and a.status = 'cancelled' and a.cancelled_by_doctor
      and tstzrange(a.starts_at, a.ends_at) && tstzrange(s.slot_start, s.slot_end))
$$;

create function app_private.announce_openings(p_now timestamptz default now()) returns void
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
              and (f.notified_at is null or f.full_at > f.notified_at)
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

select cron.schedule('mjeku-announce-openings', '*/5 * * * *', 'select app_private.announce_openings()');

revoke all on function app_private.mark_doctor_cancellation(), app_private.first_open_slot(uuid, timestamptz),
  app_private.announce_openings(timestamptz) from public, anon, authenticated;
