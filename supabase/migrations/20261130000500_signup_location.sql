-- The mjeku_auth_signup trigger creates the provider first. PostgreSQL runs
-- same-event triggers in name order, within the same signup transaction.
create function app_private.on_auth_signup_location() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role public.account_role;
  v_lat numeric;
  v_lng numeric;
  v_location extensions.geography;
begin
  if coalesce(v_meta->'latitude', 'null'::jsonb) = 'null'::jsonb and
     coalesce(v_meta->'longitude', 'null'::jsonb) = 'null'::jsonb then
    return new;
  end if;

  select p.role into v_role from public.profiles as p where p.id = new.id;
  if v_role is null or v_role not in ('pharmacy', 'doctor') then return new; end if;

  if jsonb_typeof(v_meta->'latitude') is distinct from 'number' or
     jsonb_typeof(v_meta->'longitude') is distinct from 'number' then
    raise exception using errcode = '22023', message = 'invalid signup coordinates';
  end if;
  v_lat := (v_meta->>'latitude')::numeric;
  v_lng := (v_meta->>'longitude')::numeric;
  if not (v_lat between -90 and 90 and v_lng between -180 and 180) then
    raise exception using errcode = '22023', message = 'invalid signup coordinates';
  end if;

  v_location := extensions.st_setsrid(
    extensions.st_makepoint(v_lng::double precision, v_lat::double precision), 4326
  )::extensions.geography;
  if v_role = 'pharmacy' then
    update public.pharmacies as p set location = v_location
    where p.owner_id = new.id and not p.location_confirmed;
  else
    update public.doctors as d set location = v_location
    where d.owner_id = new.id and not d.location_confirmed;
  end if;
  return new;
end;
$$;

revoke all on function app_private.on_auth_signup_location() from public, anon, authenticated;

create trigger mjeku_auth_signup_location after insert on auth.users
  for each row execute function app_private.on_auth_signup_location();
