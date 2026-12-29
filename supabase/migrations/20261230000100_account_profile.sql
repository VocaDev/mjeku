-- Not run yet: neither this migration nor supabase/tests/account_profile.sql has run against a database.
-- The profile: name and phone can be edited, and the uploaded licence file can be found again.
-- Who may change what (public.update_my_profile):
--   patient, admin  their own name and phone, kept on public.profiles (readable only by themselves).
--   doctor          only the phone patients call (public.doctors.phone). The name was checked against the licence.
--   pharmacy        nothing here: the pharmacy's phone has public.update_pharmacy_contact.

alter table public.profiles add column phone text not null default '' check (char_length(phone) <= 40);

create or replace function public.get_my_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p.id, 'role', p.role, 'name', p.name, 'email', coalesce(u.email, ''),
    'linkedId', coalesce(ph.id, d.id),
    'phone', nullif(case when p.role = 'doctor' then d.phone when p.role = 'pharmacy' then ph.phone else p.phone end, '')))
  from public.profiles as p join auth.users as u on u.id = p.id
  left join public.pharmacies as ph on ph.owner_id = p.id and p.role = 'pharmacy' and ph.retired_at is null
  left join public.doctors as d on d.owner_id = p.id and p.role = 'doctor' and d.retired_at is null
  where p.id = auth.uid()
$$;

create function public.update_my_profile(p_name text, p_phone text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
  v_name text := regexp_replace(coalesce(p_name, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_phone text := regexp_replace(coalesce(p_phone, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if v_actor.role = 'pharmacy' then return 'not-allowed'; end if;
  if char_length(v_name) not between 1 and 120 then return 'missing-name'; end if;
  -- Empty takes the number away. Anything else needs at least six digits (the app checks the same).
  if v_phone <> '' and (char_length(v_phone) > 40 or v_phone !~ '^[+]?[0-9 ()/.-]+$'
      or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 6) then
    return 'invalid-phone';
  end if;
  if v_actor.role = 'doctor' then
    if v_name is distinct from v_actor.name then return 'not-allowed'; end if;
    update public.doctors as d set phone = v_phone where d.owner_id = v_actor.id and d.retired_at is null;
    return case when found then 'ok' else 'not-allowed' end;
  end if;
  update public.profiles as p set name = v_name, phone = v_phone where p.id = v_actor.id;
  return 'ok';
end;
$$;

-- Where the uploaded licence is in the private bucket, for the admin who checks it and for its owner.
-- Null: nothing was uploaded, or the caller is neither of the two. Reading the file still goes through storage's policies.
create function public.license_file(p_kind public.provider_kind, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select l.object_path from public.provider_licenses as l
  where (p_kind = 'pharmacy' and l.pharmacy_id = p_id
          and (app_private.has_role('admin') or app_private.owns_pharmacy(p_id)))
     or (p_kind = 'doctor' and l.doctor_id = p_id
          and (app_private.has_role('admin') or app_private.owns_doctor(p_id)))
$$;

revoke all on function public.update_my_profile(text, text), public.license_file(public.provider_kind, uuid)
  from public, anon, authenticated;
grant execute on function public.update_my_profile(text, text), public.license_file(public.provider_kind, uuid)
  to authenticated;
