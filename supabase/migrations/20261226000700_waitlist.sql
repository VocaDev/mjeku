-- A patient waits for a slot when the doctor has none (#25). Everybody on the list is told when an upcoming slot is
-- released, and the first to book gets it: book_appointment() and its exclusion constraint already decide who that is.
create table public.waitlist (
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  primary key (doctor_id, patient_id)
);
create index waitlist_patient_idx on public.waitlist (patient_id);
create index waitlist_created_idx on public.waitlist (created_at);

-- Who waits for which doctor is private: there is no policy and no grant, only the functions below.
alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;

-- An entry is valid for 30 days. The job deletes the old ones; until it runs they already count as gone.
create function app_private.waiting(p_doctor_id uuid) returns setof public.waitlist
language sql stable set search_path = '' as $$
  select w.* from public.waitlist as w
  where w.doctor_id = p_doctor_id and w.created_at > now() - interval '30 days'
$$;

create function public.join_waitlist(p_doctor_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'patient' then return 'not-allowed'; end if;
  perform 1 from public.doctors as d
    where d.id = p_doctor_id and d.verification = 'verified' and d.retired_at is null for key share;
  if not found then return 'not-allowed'; end if;
  -- Joining again keeps the one entry and starts its 30 days over.
  insert into public.waitlist (doctor_id, patient_id) values (p_doctor_id, v_actor.id)
    on conflict (doctor_id, patient_id) do update set created_at = now();
  return 'ok';
end;
$$;

create function public.leave_waitlist(p_doctor_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if v_actor.role <> 'patient' then return 'not-allowed'; end if;
  delete from public.waitlist as w where w.doctor_id = p_doctor_id and w.patient_id = v_actor.id;
  return 'ok';
end;
$$;

-- Whether the signed-in patient is on the list.
create function public.is_on_waitlist(p_doctor_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app_private.waiting(p_doctor_id) as w where w.patient_id = auth.uid())
$$;

-- The doctor sees how many wait, never who. Anybody else gets null.
create function public.waitlist_count(p_doctor_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when app_private.owns_doctor(p_doctor_id)
    then (select count(*)::integer from app_private.waiting(p_doctor_id)) end
$$;

-- A trigger, so that every way to release a slot counts: a cancellation by either side, a move to another time, and
-- the deletion of the patient's account.
create function app_private.on_appointment_waitlist() returns trigger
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

create trigger appointments_waitlist after insert or update of status, starts_at on public.appointments
  for each row execute function app_private.on_appointment_waitlist();

select cron.schedule('mjeku-expire-waitlist', '17 3 * * *',
  $$delete from public.waitlist where created_at <= now() - interval '30 days'$$);

revoke all on function app_private.waiting(uuid), app_private.on_appointment_waitlist(), public.join_waitlist(uuid),
  public.leave_waitlist(uuid), public.is_on_waitlist(uuid), public.waitlist_count(uuid)
  from public, anon, authenticated;
grant execute on function public.join_waitlist(uuid), public.leave_waitlist(uuid), public.is_on_waitlist(uuid),
  public.waitlist_count(uuid) to authenticated;
