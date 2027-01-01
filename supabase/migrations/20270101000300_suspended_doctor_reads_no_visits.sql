-- A suspended doctor no longer reads who came and why. The visits stay as they are, and the doctor sees them again when
-- the admin restores the profile. What is the doctor's own stays readable: the profile, the hours and the reason of the
-- suspension.
create function app_private.treats(p_doctor_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select app_private.owns_doctor(p_doctor_id)
    and exists (select 1 from public.doctors as d where d.id = p_doctor_id and d.verification = 'verified')
$$;

-- As in 20261130000300_functions.sql, with the check above.
create or replace function public.list_doctor_appointments(p_doctor_id uuid, p_from bigint, p_to bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.appointment_json(a) order by a.starts_at, a.id), '[]'::jsonb)
  from public.appointments as a where a.doctor_id = p_doctor_id and app_private.treats(p_doctor_id)
    and a.status <> 'cancelled' and a.starts_at >= app_private.from_ms(p_from) and a.starts_at < app_private.from_ms(p_to)
$$;

-- As in 20261231000500_booked_for_somebody_else.sql, with the check above.
create or replace function public.list_earlier_visits(p_appointment_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.appointment_json(a) order by a.starts_at desc, a.id), '[]'::jsonb)
  from public.appointments as v
  join public.appointments as a on a.doctor_id = v.doctor_id and a.patient_id = v.patient_id
    and a.for_other = v.for_other
    and (not v.for_other or lower(regexp_replace(a.patient_name, '[[:space:]]+', ' ', 'g'))
      = lower(regexp_replace(v.patient_name, '[[:space:]]+', ' ', 'g')))
  where v.id = p_appointment_id and app_private.treats(v.doctor_id)
    and a.status = 'done' and a.starts_at < v.starts_at and a.starts_at >= v.starts_at - interval '1 year'
$$;

revoke all on function app_private.treats(uuid), public.list_doctor_appointments(uuid, bigint, bigint),
  public.list_earlier_visits(uuid) from public, anon, authenticated;
grant execute on function public.list_doctor_appointments(uuid, bigint, bigint), public.list_earlier_visits(uuid) to authenticated;
