-- "Nuk e kemi" takes back a box only when this same request had been answered "E kemi", and only while the pharmacy has
-- not told anybody else that it has the medicine: otherwise a no to one patient took the box promised to another. When
-- the box does go, whoever has reserved it meanwhile and waits is refused and told why: nobody can confirm it any more.
-- Only that is new, the rest is from 20261231000200_corrected_answer_and_licence.sql.
create or replace function public.answer_request(p_request_id uuid, p_pharmacy_id uuid, p_answer public.request_answer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_r public.medicine_requests;
  v_t public.request_targets;
  v_qty integer;
  v_now timestamptz;
  v_body text;
  v_waiting public.reservations;
begin
  if v_actor.role <> 'pharmacy' or p_answer is null or not app_private.lock_owned_pharmacy(p_pharmacy_id, true)
    then return 'not-allowed'; end if;
  select r.* into v_r from public.medicine_requests as r
  join public.request_targets as t on t.request_id = r.id
  where r.id = p_request_id and t.pharmacy_id = p_pharmacy_id and r.status = 'open';
  if not found then return 'not-allowed'; end if;

  v_qty := app_private.lock_stock(p_pharmacy_id, v_r.medicine_id);
  select * into v_r from public.medicine_requests as r where r.id = p_request_id for update;
  if not found or v_r.status <> 'open' then return 'not-allowed'; end if;
  select * into v_t from public.request_targets as t
    where t.request_id = p_request_id and t.pharmacy_id = p_pharmacy_id for update;
  if not found then return 'not-allowed'; end if;

  v_now := clock_timestamp();
  -- Do not depend on the minute the cron job runs.
  if v_r.created_at <= v_now - interval '24 hours' then return 'not-allowed'; end if;
  update public.request_targets as t set answer = p_answer, answered_at = v_now,
    first_answered_at = coalesce(t.first_answered_at, v_now),
    first_has_at = coalesce(t.first_has_at, case when p_answer = 'has' then v_now end)
  where t.id = v_t.id;

  -- The count is still the one an "E kemi" wrote: nobody has counted, received or handed over a box since.
  -- v_t still has the answer from before.
  if p_answer = 'no' and v_t.answer = 'has' and v_qty = 1 and app_private.held(p_pharmacy_id, v_r.medicine_id, v_now) = 0 and exists (
    select 1 from public.pharmacy_stock as s join public.inventory_movements as h
      on h.pharmacy_id = s.pharmacy_id and h.medicine_id = s.medicine_id and h.created_at = s.updated_at
    where s.pharmacy_id = p_pharmacy_id and s.medicine_id = v_r.medicine_id and h.reason = 'request' and h.after_qty = 1
  ) and not exists (
    select 1 from public.request_targets as t join public.medicine_requests as r on r.id = t.request_id
    where t.pharmacy_id = p_pharmacy_id and t.answer = 'has' and r.id <> p_request_id and r.medicine_id = v_r.medicine_id
      and r.status = 'open' and r.created_at > v_now - interval '24 hours'
  ) then
    perform app_private.record_stock(p_pharmacy_id, v_r.medicine_id, 1, 0, 'request',
      v_actor.id, 'Përgjigje "Nuk e kemi" te një kërkesë', v_now);
    -- The stock row is locked, so no reservation comes or changes meanwhile. An older one is closed by the cron job.
    for v_waiting in
      update public.reservations as r set status = 'rejected', closed_at = v_now
        where r.pharmacy_id = p_pharmacy_id and r.medicine_id = v_r.medicine_id and r.status = 'pending'
          and r.created_at > v_now - interval '60 minutes'
        returning r.*
    loop
      perform app_private.notify(v_waiting.patient_id, 'reservation', 'Rezervimi u refuzua',
        p.name || ' nuk e ka më ' || m.name || case when m.strength = '' then '' else ' ' || m.strength end
        || '. Provo një barnatore tjetër.', '/patient/reservation/' || v_waiting.id)
        from public.pharmacies as p cross join public.medicines as m
        where p.id = p_pharmacy_id and m.id = v_r.medicine_id;
    end loop;
  end if;

  if p_answer = 'has' then
    if v_qty = 0 then
      perform app_private.record_stock(p_pharmacy_id, v_r.medicine_id, 0, 1, 'request',
        v_actor.id, 'Përgjigje "E kemi" te një kërkesë', v_now);
    end if;
    if v_t.first_has_at is null then
      select p.name || ' e ka ' || m.name || '. Rezervoje para se të mbarojë.' into v_body
      from public.pharmacies as p cross join public.medicines as m
      where p.id = p_pharmacy_id and m.id = v_r.medicine_id;
      perform app_private.notify(v_r.patient_id, 'request', 'E kemi!', v_body, '/patient/mine');
    end if;
  elsif v_r.none_notified_at is null and not exists (
    -- A pharmacy that closed its account or is not verified any more will not answer.
    select 1 from public.request_targets as t join public.pharmacies as p on p.id = t.pharmacy_id
    where t.request_id = v_r.id and t.answer is distinct from 'no'
      and p.verification = 'verified' and p.retired_at is null
  ) then
    update public.medicine_requests as r set none_notified_at = v_now where r.id = v_r.id;
    select 'Barnatoret afër nuk e kanë ' || m.name || '. Kërkesa mbetet e hapur deri në '
      || app_private.hhmm(v_r.created_at + interval '24 hours') || '. Të njoftojmë nëse e gjen ndonjëra.' into v_body
    from public.medicines as m where m.id = v_r.medicine_id;
    perform app_private.notify(v_r.patient_id, 'request', 'Asnjëra s''e ka', v_body, '/patient/mine');
  end if;
  return 'ok';
end;
$$;

revoke all on function public.answer_request(uuid, uuid, public.request_answer) from public, anon, authenticated;
grant execute on function public.answer_request(uuid, uuid, public.request_answer) to authenticated;
