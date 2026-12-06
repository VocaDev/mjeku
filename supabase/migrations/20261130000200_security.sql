revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema app_private from public, anon, authenticated;
alter default privileges revoke execute on functions from public, anon, authenticated;

create function app_private.has_role(p_role public.account_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles as p where p.id = auth.uid() and p.role = p_role)
$$;

create function app_private.owns_pharmacy(p_id uuid, p_verified boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.has_role('pharmacy') and exists (
    select 1 from public.pharmacies as p where p.id = p_id and p.owner_id = auth.uid()
      and p.retired_at is null and (not p_verified or p.verification = 'verified')
  )
$$;

create function app_private.owns_doctor(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.has_role('doctor') and exists (
    select 1 from public.doctors as d where d.id = p_id and d.owner_id = auth.uid() and d.retired_at is null
  )
$$;

create function app_private.can_see_doctor(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.doctors as d where d.id = p_id and
    ((d.verification = 'verified' and d.retired_at is null)
      or app_private.owns_doctor(d.id) or app_private.has_role('admin')))
$$;

create function app_private.owns_request(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.has_role('patient') and exists (
    select 1 from public.medicine_requests as r where r.id = p_id and r.patient_id = auth.uid()
  )
$$;

create function app_private.can_see_target(p_id uuid, p_pharmacy_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.owns_pharmacy(p_pharmacy_id, true) and exists (
    select 1 from public.medicine_requests as r
    join public.request_targets as t on t.request_id = r.id
    where r.id = p_id and r.status = 'open' and t.pharmacy_id = p_pharmacy_id
  )
$$;

create function app_private.targets_own_request(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.request_targets as t where t.request_id = p_id
      and app_private.owns_pharmacy(t.pharmacy_id, true)
  )
$$;

create function app_private.receives(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_id = auth.uid() and (app_private.has_role('patient') or app_private.has_role('admin')))
    or app_private.owns_pharmacy(p_id) or app_private.owns_doctor(p_id)
$$;

create function app_private.owns_license_folder(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_path, '/', 1) = auth.uid()::text and length(p_path) <= 512
    and p_path like auth.uid()::text || '/_%'
    and p_path !~ '(^|/)\.{1,2}(/|$)' and strpos(p_path, chr(92)) = 0
    and (app_private.has_role('pharmacy') or app_private.has_role('doctor'))
$$;

grant usage on schema app_private to anon, authenticated;
grant execute on function app_private.has_role(public.account_role),
  app_private.owns_pharmacy(uuid, boolean), app_private.owns_doctor(uuid),
  app_private.owns_request(uuid), app_private.can_see_target(uuid, uuid), app_private.targets_own_request(uuid),
  app_private.receives(uuid),
  app_private.owns_license_folder(text) to authenticated;
grant execute on function app_private.can_see_doctor(uuid) to anon, authenticated;

-- Use this for input with checked length, including metadata from the signup form.
create function app_private.clean(p_value text, p_max integer, p_required boolean default true) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_value text := regexp_replace(p_value, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if (p_required and coalesce(v_value, '') = '') or char_length(v_value) > p_max then
    raise exception using errcode = '22023', message = 'invalid text';
  end if;
  return v_value;
end;
$$;

create function app_private.notify(
  p_recipient uuid, p_kind public.notification_kind, p_title text, p_body text,
  p_route text default null, p_dedupe text default null, p_subject_patient uuid default null
) returns void
language sql volatile set search_path = '' as $$
  insert into public.notifications (recipient_id, kind, title, body, route, dedupe_key, subject_patient_id)
  select p_recipient, p_kind, p_title, p_body, p_route, p_dedupe, p_subject_patient
  where p_recipient is not null
  on conflict (dedupe_key) do nothing
$$;

create function app_private.notify_admins(p_body text) returns void
language sql volatile set search_path = '' as $$
  insert into public.notifications (recipient_id, kind, title, body, route)
  select p.id, 'verification', 'Verifikim i ri', p_body, '/admin/verify'
  from public.profiles as p where p.role = 'admin'
$$;

create function app_private.on_auth_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role text := case when v_meta ? 'account_type' then v_meta->>'account_type' else 'patient' end;
  v_field text;
  v_name text;
  v_provider_name text;
  v_id uuid;
  v_price numeric := 20;
begin
  if jsonb_typeof(v_meta) <> 'object' or v_role is null or v_role not in ('patient', 'pharmacy', 'doctor') then
    raise exception using errcode = '22023', message = 'invalid account_type';
  end if;
  foreach v_field in array case v_role
    when 'pharmacy' then array['responsible', 'pharmacyName', 'address', 'phone', 'licenseNumber', 'licenseFile']
    when 'doctor' then array['name', 'specialty', 'clinic', 'address', 'phone', 'licenseNumber', 'licenseFile']
    else array['name']
  end loop
    if v_meta ? v_field and jsonb_typeof(v_meta->v_field) not in ('string', 'null') then
      raise exception using errcode = '22023', message = 'invalid signup field: ' || v_field;
    end if;
  end loop;

  if v_role = 'patient' then
    v_name := coalesce(nullif(app_private.clean(v_meta->>'name', 120, false), ''),
      nullif(left(regexp_replace(split_part(new.email, '@', 1), '^[[:space:]]+|[[:space:]]+$', '', 'g'), 120), ''),
      'Përdorues');
  else
    v_name := app_private.clean(case when v_role = 'pharmacy' then v_meta->>'responsible'
                                    else v_meta->>'name' end, 120);
  end if;
  insert into public.profiles (id, role, name) values (new.id, v_role::public.account_role, v_name);

  if v_role = 'pharmacy' then
    v_provider_name := app_private.clean(v_meta->>'pharmacyName', 160);
    insert into public.pharmacies (owner_id, name, address, phone)
    values (new.id, v_provider_name, app_private.clean(v_meta->>'address', 250),
            coalesce(app_private.clean(v_meta->>'phone', 40, false), ''))
    returning id into v_id;
    insert into public.provider_licenses (kind, pharmacy_id, number, file_name, responsible)
    values ('pharmacy', v_id, app_private.clean(v_meta->>'licenseNumber', 100),
            app_private.clean(v_meta->>'licenseFile', 255), v_name);
  elsif v_role = 'doctor' then
    v_provider_name := v_name;
    if v_meta ? 'price' and v_meta->'price' <> 'null'::jsonb then
      if jsonb_typeof(v_meta->'price') <> 'number' then
        raise exception using errcode = '22023', message = 'invalid price';
      end if;
      if (v_meta->>'price')::numeric > 0 then
        v_price := round((v_meta->>'price')::numeric);
        if v_price > 999999.99 then
          raise exception using errcode = '22023', message = 'invalid price';
        end if;
      end if;
    end if;
    insert into public.doctors (owner_id, name, specialty, clinic, address, phone, price)
    values (new.id, v_name, app_private.clean(v_meta->>'specialty', 120), app_private.clean(v_meta->>'clinic', 160),
            coalesce(app_private.clean(v_meta->>'address', 250, false), ''),
            coalesce(app_private.clean(v_meta->>'phone', 40, false), ''), v_price)
    returning id into v_id;
    insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
    select v_id, day, 540, 960 from generate_series(1, 6) as days(day);
    insert into public.provider_licenses (kind, doctor_id, number, file_name, responsible)
    values ('doctor', v_id, app_private.clean(v_meta->>'licenseNumber', 100),
            app_private.clean(v_meta->>'licenseFile', 255), v_name);
  end if;

  if v_id is not null then
    perform app_private.notify_admins(v_provider_name || ' pret verifikim.');
  end if;
  return new;
end;
$$;

-- Provision admins through trusted SQL after a normal patient signup:
-- update public.profiles set role = 'admin' where id = '<reviewed-auth-user-uuid>';
create trigger mjeku_auth_signup after insert on auth.users
  for each row execute function app_private.on_auth_signup();

alter table public.profiles enable row level security;
alter table public.pharmacies enable row level security;
alter table public.pharmacy_hours enable row level security;
alter table public.doctors enable row level security;
alter table public.doctor_hours enable row level security;
alter table public.doctor_time_off enable row level security;
alter table public.provider_licenses enable row level security;
alter table public.medicines enable row level security;
alter table public.medicine_barcodes enable row level security;
alter table public.pharmacy_stock enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.reservations enable row level security;
alter table public.medicine_requests enable row level security;
alter table public.request_targets enable row level security;
alter table public.appointments enable row level security;
alter table public.notifications enable row level security;
alter table public.push_devices enable row level security;
alter table public.favorites enable row level security;
alter table public.recent_searches enable row level security;
alter table public.audit_logs enable row level security;

-- Public writes go through security definer functions, so an accidental GRANT alone cannot allow direct writes.
create policy profiles_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy pharmacies_verified on public.pharmacies for select to anon, authenticated
  using (verification = 'verified' and retired_at is null);
create policy pharmacies_manage on public.pharmacies for select to authenticated
  using (app_private.owns_pharmacy(id) or (select app_private.has_role('admin')));
create policy pharmacy_hours_visible on public.pharmacy_hours for select to anon, authenticated
  using (exists (select 1 from public.pharmacies as p where p.id = pharmacy_hours.pharmacy_id));
create policy doctors_verified on public.doctors for select to anon, authenticated
  using (verification = 'verified' and retired_at is null);
create policy doctors_manage on public.doctors for select to authenticated
  using (app_private.owns_doctor(id) or (select app_private.has_role('admin')));
create policy doctor_hours_visible on public.doctor_hours for select to anon, authenticated
  using (app_private.can_see_doctor(doctor_id));
create policy doctor_time_off_manage on public.doctor_time_off for select to authenticated
  using (app_private.owns_doctor(doctor_id));
create policy licenses_parties on public.provider_licenses for select to authenticated
  using ((select app_private.has_role('admin')) or app_private.owns_pharmacy(pharmacy_id)
    or app_private.owns_doctor(doctor_id));
create policy medicines_browse on public.medicines for select to anon, authenticated using (true);
create policy barcodes_browse on public.medicine_barcodes for select to anon, authenticated using (true);
create policy stock_own on public.pharmacy_stock for select to authenticated
  using (app_private.owns_pharmacy(pharmacy_id));
create policy movements_own on public.inventory_movements for select to authenticated
  using (app_private.owns_pharmacy(pharmacy_id));

create policy reservations_parties on public.reservations for select to authenticated
  using ((patient_id = (select auth.uid()) and (select app_private.has_role('patient')))
    or app_private.owns_pharmacy(pharmacy_id));

-- A target pharmacy can receive the request's status signal, including closure.
-- Its other answers are on separately protected rows and are never directly visible.
create policy requests_own on public.medicine_requests for select to authenticated
  using (patient_id = (select auth.uid()) and (select app_private.has_role('patient')));
create policy requests_targeted on public.medicine_requests for select to authenticated
  using (app_private.targets_own_request(id));
create policy targets_parties on public.request_targets for select to authenticated
  using (app_private.owns_request(request_id)
    or app_private.can_see_target(request_id, pharmacy_id));
create policy appointments_parties on public.appointments for select to authenticated
  using ((patient_id = (select auth.uid()) and (select app_private.has_role('patient'))) or app_private.owns_doctor(doctor_id));
create policy notifications_own on public.notifications for select to authenticated
  using (app_private.receives(recipient_id));
create policy push_devices_own on public.push_devices for select to authenticated
  using (profile_id = (select auth.uid()));
create policy favorites_own on public.favorites for select to authenticated
  using (profile_id = (select auth.uid()));
create policy recent_searches_own on public.recent_searches for select to authenticated
  using (profile_id = (select auth.uid()));
create policy audit_admin on public.audit_logs for select to authenticated
  using ((select app_private.has_role('admin')));

grant usage on schema public to anon, authenticated;
-- Realtime uses these columns as change signals. Patient IDs, names, reasons, codes and
-- target distances stay out of the directly readable payloads.
grant select (id, pharmacy_id, status) on public.reservations to authenticated;
grant select (id, status) on public.medicine_requests to authenticated;
grant select (id, request_id, pharmacy_id, answer) on public.request_targets to authenticated;
grant select (id, doctor_id, status) on public.appointments to authenticated;
grant select (id, recipient_id, kind, title, body, route, created_at, read_at) on public.notifications to authenticated;
grant select (doctor_id, weekday, from_minute, to_minute) on public.doctor_hours to anon, authenticated;
grant select (id, doctor_id, starts_at, ends_at, note) on public.doctor_time_off to authenticated;
grant select on public.audit_logs to authenticated;
