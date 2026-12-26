-- A pickup code has only 9000 values, so guessing is limited (issue #21):
-- - per pharmacy: 10 wrong codes within 15 minutes stop typed codes for 15 minutes;
-- - per reservation: 5 wrong codes stop handing that reservation over with a typed code.
-- The QR carries a long random token instead of the code. A client could simply claim that a typed code was
-- scanned, so only a value that cannot be guessed is exempt from the limits.

alter table public.reservations add column pickup_token text not null
  default replace(gen_random_uuid()::text, '-', '') check (pickup_token ~ '^[0-9a-f]{32}$');

-- Wrong codes only. The functions return a value instead of raising, because an error would undo the insert.
create table app_private.pickup_code_attempts (
  id bigint generated always as identity primary key,
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  -- Empty when the code was looked up among all of the pharmacy's reservations.
  reservation_id uuid references public.reservations(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
create index pickup_code_attempts_pharmacy_idx on app_private.pickup_code_attempts (pharmacy_id, created_at desc);
create index pickup_code_attempts_reservation_idx on app_private.pickup_code_attempts (reservation_id)
  where reservation_id is not null;
create index pickup_code_attempts_actor_idx on app_private.pickup_code_attempts (actor_id);
create index pickup_code_attempts_created_idx on app_private.pickup_code_attempts (created_at);
alter table app_private.pickup_code_attempts enable row level security;
revoke all on app_private.pickup_code_attempts from public, anon, authenticated;

-- One typed code at a time per pharmacy, so parallel calls cannot pass the limit together.
-- Taken after the account and pharmacy rows and before the stock and reservation rows.
create function app_private.lock_pickup_codes(p_pharmacy_id uuid) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('pickup-code:' || p_pharmacy_id, 0))
$$;

-- Attempts are not recorded while blocked, so the newest one is the attempt that started the 15 minutes.
create function app_private.pickup_codes_blocked(p_pharmacy_id uuid) returns boolean
language sql volatile set search_path = '' as $$
  select latest.at > clock_timestamp() - interval '15 minutes' and (
    select count(*) from app_private.pickup_code_attempts as a
    where a.pharmacy_id = p_pharmacy_id and a.created_at > latest.at - interval '15 minutes') >= 10
  from (select coalesce(max(a.created_at), '-infinity') as at from app_private.pickup_code_attempts as a
    where a.pharmacy_id = p_pharmacy_id) as latest
$$;

-- `p_code` is the typed 4-digit code or the token from the QR. Returns ok, not-allowed, too-many-attempts
-- (the pharmacy waits) or code-blocked (this reservation no longer accepts a typed code).
create or replace function public.hand_over_reservation(p_id uuid, p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_r public.reservations;
  v_code text := btrim(p_code);
  v_wrong integer;
begin
  if v_actor.role <> 'pharmacy' or v_code is null or v_code !~ '^([0-9]{4}|[0-9a-f]{32})$' then return 'not-allowed'; end if;
  select * into v_r from public.reservations as r where r.id = p_id and r.status = 'confirmed';
  if not found or not app_private.lock_owned_pharmacy(v_r.pharmacy_id, true) then return 'not-allowed'; end if;

  if char_length(v_code) = 32 then
    if v_code <> v_r.pickup_token then return 'not-allowed'; end if;
    return app_private.finish_reservation(p_id, 'picked', v_actor.id, false, v_r.code);
  end if;

  perform app_private.lock_pickup_codes(v_r.pharmacy_id);
  select count(*) into v_wrong from app_private.pickup_code_attempts as a where a.reservation_id = p_id;
  if v_wrong >= 5 then return 'code-blocked'; end if;
  if app_private.pickup_codes_blocked(v_r.pharmacy_id) then return 'too-many-attempts'; end if;

  if v_code <> v_r.code and v_r.expires_at > clock_timestamp() then
    insert into app_private.pickup_code_attempts (pharmacy_id, actor_id, reservation_id)
    values (v_r.pharmacy_id, v_actor.id, p_id);
    if v_wrong = 4 then
      perform app_private.notify(v_r.patient_id, 'reservation', 'Kodi u bllokua',
        'Dikush provoi kodin tënd 5 herë gabim. Mund ta anulosh rezervimin dhe ta bësh përsëri.',
        '/patient/reservation/' || p_id, 'pickup-code-blocked:' || p_id);
    end if;
    return 'not-allowed';
  end if;
  return app_private.finish_reservation(p_id, 'picked', v_actor.id, false, v_code);
end;
$$;

-- Returns the reservation, null for a code that matches none, or {"reason":"too-many-attempts"}.
create or replace function public.find_reservation_by_code(p_pharmacy_id uuid, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_code text := substring(p_code from '^[[:space:]]*([0-9]{4})[[:space:]]*$');
  v_r public.reservations;
begin
  if v_actor.role <> 'pharmacy' or v_code is null or not app_private.lock_owned_pharmacy(p_pharmacy_id, true) then
    return null;
  end if;
  perform app_private.lock_pickup_codes(p_pharmacy_id);
  if app_private.pickup_codes_blocked(p_pharmacy_id) then
    return jsonb_build_object('reason', 'too-many-attempts');
  end if;

  select * into v_r from public.reservations as r where r.pharmacy_id = p_pharmacy_id and r.code = v_code
    and r.status = 'confirmed' and r.expires_at > clock_timestamp();
  if found then return app_private.reservation_detail(v_r); end if;
  insert into app_private.pickup_code_attempts (pharmacy_id, actor_id) values (p_pharmacy_id, v_actor.id);
  return null;
end;
$$;

-- The token follows the same rule as the code: only the patient gets it, and only once confirmed.
create or replace function app_private.reservation_json(p_r public.reservations) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_r.id,
    'code', case when p_r.patient_id = auth.uid() and p_r.confirmed_at is not null then p_r.code else '' end,
    'pickupToken', case when p_r.patient_id = auth.uid() and p_r.confirmed_at is not null then p_r.pickup_token end,
    'medId', p_r.medicine_id, 'pharmacyId', p_r.pharmacy_id,
    'patientId', case when p_r.patient_id = auth.uid() then p_r.patient_id::text else '' end,
    'patientName', p_r.patient_name, 'forWhom', p_r.for_whom, 'status', p_r.status,
    'createdAt', app_private.ms(p_r.created_at), 'confirmedAt', app_private.ms(p_r.confirmed_at),
    'expiresAt', app_private.ms(p_r.expires_at), 'closedAt', app_private.ms(p_r.closed_at)))
$$;

revoke all on function app_private.lock_pickup_codes(uuid), app_private.pickup_codes_blocked(uuid)
  from public, anon, authenticated;

-- A reservation is open for pickup for 2 hours, so a day-old attempt no longer counts anywhere.
select cron.schedule('mjeku-clean-pickup-attempts', '17 * * * *',
  $$delete from app_private.pickup_code_attempts where created_at < now() - interval '1 day'$$);
