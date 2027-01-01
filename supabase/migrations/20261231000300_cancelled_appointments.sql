-- A cancelled appointment stays in the patient's list, with who cancelled it and the doctor's reason. Until now it only
-- left a notification behind.

alter table public.appointments
  -- Null: not cancelled, or cancelled before this migration.
  add column cancelled_by_patient boolean,
  add column cancel_reason text not null default '' check (char_length(cancel_reason) <= 120);

-- As in 20261229000200; new is the patient. Neither of the two: the doctor's profile was suspended or deleted.
create or replace function app_private.mark_doctor_cancellation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.cancelled_by_doctor := app_private.owns_doctor(old.doctor_id);
  new.cancelled_by_patient := coalesce(old.patient_id = auth.uid(), false);
  return new;
end;
$$;

-- The doctor wrote the reason for this patient: it goes when the patient's account goes.
create function app_private.forget_cancel_reason() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.cancel_reason := '';
  return new;
end;
$$;
create trigger appointments_forget_reason before update of patient_id on public.appointments
  for each row when (new.patient_id is null) execute function app_private.forget_cancel_reason();

-- As in 20261226000500; new is that the reason is kept with the appointment.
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
    v_doc.name || ', ' || app_private.appointment_when(v_a.starts_at) || '. Arsyeja: ' || v_reason,
    '/patient/doctor/' || v_doc.id);
  return 'ok';
end;
$$;

-- As in 20261130000300; new is that cancelled ones are in the list, with `cancelledBy` and `cancelReason`.
create or replace function public.list_patient_appointments() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app_private.appointment_json(a) ||
    case when a.status = 'cancelled' then jsonb_strip_nulls(jsonb_build_object(
      'cancelledBy', case when a.cancelled_by_patient then 'patient' when a.cancelled_by_doctor then 'doctor'
        when not a.cancelled_by_patient then 'profile' end,
      'cancelReason', nullif(a.cancel_reason, ''))) else '{}'::jsonb end ||
    jsonb_build_object('doctor', app_private.doctor_json(d, app_private.point(null, null)))
    order by a.starts_at, a.id), '[]'::jsonb)
  from public.appointments as a join public.doctors as d on d.id = a.doctor_id
  where a.patient_id = auth.uid() and app_private.has_role('patient')
$$;

revoke all on function app_private.forget_cancel_reason() from public, anon, authenticated;
revoke all on function public.cancel_appointment_by_doctor(uuid, text), public.list_patient_appointments()
  from public, anon, authenticated;
grant execute on function public.cancel_appointment_by_doctor(uuid, text), public.list_patient_appointments()
  to authenticated;
