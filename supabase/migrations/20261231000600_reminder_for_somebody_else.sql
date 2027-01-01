-- The reminder before a visit says who it is for, when the account booked it for somebody else (20261231000500): a parent
-- can have visits for two children on the same day. Only that name is new, the rest is from
-- 20261130000400_jobs_realtime_storage.sql.
create or replace function app_private.send_reminders() returns void
language plpgsql volatile set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_pickup record;
  v_visit record;
begin
  for v_pickup in
    select r.id, r.patient_id, r.code, r.expires_at, p.name from public.reservations as r
    join public.pharmacies as p on p.id = r.pharmacy_id
    where r.status = 'confirmed' and r.patient_id is not null and r.expires_at > v_now
      and r.expires_at <= v_now + interval '30 minutes'
      and not exists (select 1 from public.notifications as n where n.dedupe_key = 'pickup-reminder:' || r.id)
    order by r.expires_at, r.id for update of r skip locked
  loop
    perform app_private.notify(v_pickup.patient_id, 'info', 'Kujtesë për rezervimin',
      'Merre barin te ' || v_pickup.name || ' deri në ' || app_private.hhmm(v_pickup.expires_at) ||
      '. Kodi ' || v_pickup.code || '.', '/patient/reservation/' || v_pickup.id, 'pickup-reminder:' || v_pickup.id);
  end loop;

  for v_visit in
    select a.id, a.patient_id, a.starts_at, d.name, case when a.for_other then a.patient_name end as visitor
    from public.appointments as a
    join public.doctors as d on d.id = a.doctor_id
    where a.status = 'booked' and a.patient_id is not null and a.starts_at > v_now
      and a.starts_at <= v_now + interval '24 hours'
      and not exists (select 1 from public.notifications as n where n.dedupe_key = 'appointment-reminder:' || a.id)
    order by a.starts_at, a.id for update of a skip locked
  loop
    perform app_private.notify(v_visit.patient_id, 'info', 'Kujtesë për terminin',
      v_visit.name || ', ' || coalesce('për ' || app_private.short_name(v_visit.visitor) || ', ', '') ||
        app_private.appointment_when(v_visit.starts_at) || '.',
      '/patient/mine', 'appointment-reminder:' || v_visit.id);
  end loop;
end;
$$;
