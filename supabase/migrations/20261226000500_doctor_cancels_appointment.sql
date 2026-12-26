-- The doctor cancels a booked appointment that has not started yet, with a short reason the patient receives (#27).
-- A separate function, so cancel_appointment stays the patient's own and an older app keeps working.
create function public.cancel_appointment_by_doctor(p_id uuid, p_reason text) returns text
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

  update public.appointments as a set status = 'cancelled'
    where a.id = p_id and a.status = 'booked' and a.starts_at > clock_timestamp() returning a.* into v_a;
  if not found then return 'not-allowed'; end if;

  -- A patient who has deleted the account has no id here, and notify() then writes nothing.
  perform app_private.notify(v_a.patient_id, 'appointment', 'Mjeku e anuloi terminin',
    v_doc.name || ', ' || app_private.appointment_when(v_a.starts_at) || '. Arsyeja: ' || v_reason,
    '/patient/doctor/' || v_doc.id);
  return 'ok';
end;
$$;

revoke all on function public.cancel_appointment_by_doctor(uuid, text) from public, anon, authenticated;
grant execute on function public.cancel_appointment_by_doctor(uuid, text) to authenticated;
