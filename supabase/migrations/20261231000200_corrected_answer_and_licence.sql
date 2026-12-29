-- Two corrections that had no way back: "E kemi" said by mistake, and a licence the admin refused.

-- "Nuk e kemi" takes back the box that "E kemi" put in stock, so that patients stop seeing it. It takes nothing else: a
-- box held for somebody stays theirs, and a count entered by hand since is newer than the answer. Only that block is
-- new, the rest is from 20261227000100_reservation_rules.sql.
create or replace function public.answer_request(p_request_id uuid, p_pharmacy_id uuid, p_answer public.request_answer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_r public.medicine_requests;
  v_t public.request_targets;
  v_qty integer;
  v_now timestamptz;
  v_body text;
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
  if p_answer = 'no' and v_qty = 1 and app_private.held(p_pharmacy_id, v_r.medicine_id, v_now) = 0 and exists (
    select 1 from public.pharmacy_stock as s join public.inventory_movements as h
      on h.pharmacy_id = s.pharmacy_id and h.medicine_id = s.medicine_id and h.created_at = s.updated_at
    where s.pharmacy_id = p_pharmacy_id and s.medicine_id = v_r.medicine_id and h.reason = 'request' and h.after_qty = 1
  ) then
    perform app_private.record_stock(p_pharmacy_id, v_r.medicine_id, 1, 0, 'request',
      v_actor.id, 'Përgjigje "Nuk e kemi" te një kërkesë', v_now);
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

-- After a refusal the owner can send another file: the profile waits for the admin again, as after registration. A
-- suspended one can't, only the admin restores it. New: the 'rejected' status and what happens with it, the rest is from
-- 20261130000300_functions.sql.
create or replace function public.set_license_file(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_path text := btrim(p_path);
  v_id uuid;
  v_name text;
  v_status public.verification_status;
  v_reason text;
begin
  if v_actor.role not in ('pharmacy', 'doctor') or not coalesce(app_private.owns_license_folder(v_path), false)
    then return 'not-allowed'; end if;
  if v_actor.role = 'pharmacy' then
    select p.id, p.name, p.verification into v_id, v_name, v_status from public.pharmacies as p
      where p.owner_id = v_actor.id and p.verification in ('pending', 'rejected') and p.retired_at is null for no key update;
  else
    select d.id, d.name, d.verification into v_id, v_name, v_status from public.doctors as d
      where d.owner_id = v_actor.id and d.verification in ('pending', 'rejected') and d.retired_at is null for no key update;
  end if;
  if v_id is null or not exists (select 1 from storage.objects as o where o.bucket_id = 'licenses' and o.name = v_path)
    then return 'not-allowed'; end if;

  if v_status = 'rejected' then
    -- The file that was refused is not a new one.
    select l.note into v_reason from public.provider_licenses as l
      where (l.pharmacy_id = v_id or l.doctor_id = v_id) and l.object_path is distinct from v_path;
    if not found then return 'not-allowed'; end if;
    update public.provider_licenses as l set object_path = v_path, submitted_at = clock_timestamp(),
      decided_at = null, decided_by = null, note = null, registry_checked = false, address_checked = false
      where l.pharmacy_id = v_id or l.doctor_id = v_id;
    update public.pharmacies as p set verification = 'pending' where p.id = v_id;
    update public.doctors as d set verification = 'pending' where d.id = v_id;
    -- The reason leaves the licence with the new file, so the admin gets it here.
    perform app_private.notify_admins(v_name || ' dërgoi licencë të re. U refuzua më parë: ' || v_reason);
    return 'ok';
  end if;

  update public.provider_licenses as l set object_path = v_path where l.decided_at is null
    and ((v_actor.role = 'pharmacy' and l.pharmacy_id = v_id) or (v_actor.role = 'doctor' and l.doctor_id = v_id));
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

revoke all on function public.answer_request(uuid, uuid, public.request_answer), public.set_license_file(text)
  from public, anon, authenticated;
grant execute on function public.answer_request(uuid, uuid, public.request_answer), public.set_license_file(text)
  to authenticated;
