-- The wrong code that closes the lock already says so: the fifth for a reservation, the tenth for the pharmacy. Before,
-- it looked like any wrong code, and only the try after it told the pharmacy to use the QR. Only that is new, the rest is
-- from 20261226000100_pickup_code_limits.sql.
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
      return 'code-blocked';
    end if;
    return case when app_private.pickup_codes_blocked(v_r.pharmacy_id) then 'too-many-attempts' else 'not-allowed' end;
  end if;
  return app_private.finish_reservation(p_id, 'picked', v_actor.id, false, v_code);
end;
$$;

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
  return case when app_private.pickup_codes_blocked(p_pharmacy_id) then jsonb_build_object('reason', 'too-many-attempts') end;
end;
$$;

revoke all on function public.hand_over_reservation(uuid, text), public.find_reservation_by_code(uuid, text)
  from public, anon, authenticated;
grant execute on function public.hand_over_reservation(uuid, text), public.find_reservation_by_code(uuid, text)
  to authenticated;
