-- Mjeku application data. timestamptz stores instants; schedules are Kosovo wall time.
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists btree_gist with schema extensions;
create schema app_private;
revoke all on schema app_private from public, anon, authenticated;
alter default privileges revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create type public.account_role as enum ('patient', 'pharmacy', 'doctor', 'admin');
create type public.provider_kind as enum ('pharmacy', 'doctor');
create type public.verification_status as enum ('pending', 'verified', 'rejected');
create type public.reservation_status as enum ('pending', 'confirmed', 'picked', 'rejected', 'cancelled', 'expired');
create type public.pickup_for as enum ('self', 'other');
create type public.request_status as enum ('open', 'closed');
create type public.request_answer as enum ('has', 'no');
create type public.appointment_status as enum ('booked', 'arrived', 'done', 'noshow', 'cancelled');
create type public.stock_reason as enum ('manual', 'handover', 'request');
create type public.notification_kind as enum ('reservation', 'request', 'appointment', 'verification', 'info');
create type public.favorite_kind as enum ('medicine', 'pharmacy', 'doctor');
create type public.push_platform as enum ('ios', 'android', 'web');

create function app_private.fold(p_value text) returns text
language sql immutable strict set search_path = '' as $$
  select regexp_replace(lower(pg_catalog.normalize(p_value, 'NFD')), U&'[\0300-\036F]', '', 'g')
$$;

-- Match the Unicode whitespace and dot removal in demo.ts's medicineKey.
create function app_private.medicine_key(p_name text, p_strength text) returns text
language sql immutable strict set search_path = '' as $$
  select translate(app_private.fold(p_name || p_strength),
    U&'.\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF', '')
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.account_role not null default 'patient',
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

create table public.pharmacies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid unique references public.profiles(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  address text not null check (char_length(btrim(address)) between 1 and 250),
  phone text not null default '' check (char_length(phone) <= 40),
  hours text not null default '08:00–20:00' check (char_length(hours) <= 120),
  location extensions.geography(Point,4326) not null
    default 'SRID=4326;POINT(20.866 42.8914)'::extensions.geography,
  location_confirmed boolean not null default false,
  verification public.verification_status not null default 'pending',
  on_duty boolean not null default false,
  retired_at timestamptz,
  created_at timestamptz not null default now()
);
create index pharmacies_location_idx on public.pharmacies using gist (location)
  where verification = 'verified' and retired_at is null;
create index pharmacies_verification_idx on public.pharmacies (verification) where retired_at is null;
create index pharmacies_on_duty_idx on public.pharmacies (id)
  where on_duty and verification = 'verified' and retired_at is null;

create table public.pharmacy_hours (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  from_minute smallint not null check (from_minute >= 0),
  to_minute smallint not null check (to_minute <= 1440 and to_minute > from_minute),
  unique (pharmacy_id, weekday)
);

create table public.doctors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid unique references public.profiles(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  specialty text not null check (char_length(btrim(specialty)) between 1 and 120),
  clinic text not null check (char_length(btrim(clinic)) between 1 and 160),
  address text not null check (char_length(address) <= 250),
  phone text not null default '' check (char_length(phone) <= 40),
  price numeric(8,2) not null default 20 check (price >= 0 and price <= 999999.99),
  rating numeric(2,1) not null default 0 check (rating between 0 and 5),
  location extensions.geography(Point,4326) not null
    default 'SRID=4326;POINT(20.866 42.8914)'::extensions.geography,
  location_confirmed boolean not null default false,
  verification public.verification_status not null default 'pending',
  slot_minutes smallint not null default 30 check (slot_minutes in (15,20,30,45,60)),
  retired_at timestamptz,
  created_at timestamptz not null default now()
);
create index doctors_location_idx on public.doctors using gist (location)
  where verification = 'verified' and retired_at is null;
create index doctors_verification_idx on public.doctors (verification) where retired_at is null;

create table public.doctor_hours (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  from_minute smallint not null check (from_minute >= 0 and from_minute % 5 = 0),
  to_minute smallint not null check (to_minute <= 1440 and to_minute % 5 = 0 and to_minute > from_minute),
  unique (doctor_id, weekday)
);

create table public.doctor_time_off (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  note text check (char_length(note) <= 250)
);
create index doctor_time_off_idx on public.doctor_time_off using gist (
  doctor_id extensions.gist_uuid_ops, tstzrange(starts_at, ends_at)
);
create index doctor_time_off_starts_idx on public.doctor_time_off (doctor_id, starts_at);

create table public.provider_licenses (
  id uuid primary key default gen_random_uuid(),
  kind public.provider_kind not null,
  pharmacy_id uuid unique references public.pharmacies(id) on delete cascade,
  doctor_id uuid unique references public.doctors(id) on delete cascade,
  number text not null check (char_length(btrim(number)) between 1 and 100),
  file_name text not null check (char_length(btrim(file_name)) between 1 and 255),
  object_path text check (char_length(object_path) between 1 and 512),
  responsible text not null check (char_length(btrim(responsible)) between 1 and 120),
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles(id) on delete restrict,
  note text check (char_length(btrim(note)) between 1 and 500),
  registry_checked boolean not null default false,
  address_checked boolean not null default false,
  check ((kind = 'pharmacy' and pharmacy_id is not null and doctor_id is null)
      or (kind = 'doctor' and doctor_id is not null and pharmacy_id is null)),
  check ((decided_at is null and decided_by is null and note is null and not registry_checked and not address_checked)
      or (decided_at is not null and decided_at >= submitted_at and decided_by is not null
          and ((note is null and registry_checked and address_checked)
               or (note is not null and not registry_checked and not address_checked))))
);
create index provider_licenses_queue_idx on public.provider_licenses (submitted_at) where decided_at is null;
create index provider_licenses_decided_idx on public.provider_licenses (decided_at desc) where decided_at is not null;
create index provider_licenses_decider_idx on public.provider_licenses (decided_by) where decided_by is not null;

create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  strength text not null check (char_length(strength) <= 80),
  form text not null check (char_length(form) <= 100),
  rx boolean not null,
  aliases text[] not null default '{}' check (cardinality(aliases) <= 30),
  catalogue_order bigint generated by default as identity unique,
  medicine_key text generated always as (app_private.medicine_key(name, strength)) stored,
  constraint medicines_normalized_key unique (medicine_key),
  check (medicine_key <> '')
);

create table public.medicine_barcodes (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  barcode text not null unique check (barcode ~ '^[0-9]{8,14}$')
);
create index medicine_barcodes_medicine_idx on public.medicine_barcodes (medicine_id);

create table public.pharmacy_stock (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id) on delete restrict,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  qty integer not null default 0 check (qty >= 0),
  -- Null means the upsert created a lock row before the first stock report.
  updated_at timestamptz,
  updated_by uuid references public.profiles(id) on delete set null,
  unique (pharmacy_id, medicine_id)
);
create index pharmacy_stock_medicine_idx on public.pharmacy_stock (medicine_id, pharmacy_id);
create index pharmacy_stock_updater_idx on public.pharmacy_stock (updated_by) where updated_by is not null;

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id) on delete restrict,
  medicine_id uuid not null references public.medicines(id) on delete restrict,
  before_qty integer not null check (before_qty >= 0),
  after_qty integer not null check (after_qty >= 0 and after_qty <> before_qty),
  reason public.stock_reason not null,
  actor_id uuid,
  by_label text not null check (char_length(btrim(by_label)) between 1 and 160),
  created_at timestamptz not null default now()
);
create index inventory_movements_pharmacy_idx on public.inventory_movements (pharmacy_id, created_at desc);
create index inventory_movements_medicine_idx on public.inventory_movements (medicine_id, pharmacy_id, created_at desc);

create function app_private.prevent_inventory_edit() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '55000', message = 'inventory history is append-only';
end;
$$;
create trigger inventory_movements_append_only before update or delete on public.inventory_movements
  for each row execute function app_private.prevent_inventory_edit();
create trigger inventory_movements_no_truncate before truncate on public.inventory_movements
  for each statement execute function app_private.prevent_inventory_edit();

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[0-9]{4}$'),
  medicine_id uuid not null references public.medicines(id) on delete restrict,
  pharmacy_id uuid not null references public.pharmacies(id) on delete restrict,
  patient_id uuid references public.profiles(id) on delete set null,
  patient_name text not null check (char_length(btrim(patient_name)) between 1 and 120),
  for_whom public.pickup_for not null,
  status public.reservation_status not null default 'pending',
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  expires_at timestamptz,
  closed_at timestamptz,
  check ((confirmed_at is null and expires_at is null)
      or (confirmed_at is not null and expires_at is not null and confirmed_at >= created_at
          and expires_at = confirmed_at + interval '2 hours')),
  check ((status in ('pending', 'confirmed')) = (closed_at is null)),
  check (status not in ('confirmed', 'picked', 'expired') or confirmed_at is not null),
  check (status not in ('pending', 'rejected') or confirmed_at is null),
  check (closed_at is null or closed_at >= coalesce(confirmed_at, created_at)),
  check (status <> 'expired' or closed_at = expires_at),
  check (status <> 'picked' or closed_at < expires_at)
);
create unique index reservations_open_code_key on public.reservations (pharmacy_id, code)
  where status in ('pending', 'confirmed');
create unique index reservations_patient_open_key on public.reservations (patient_id, pharmacy_id, medicine_id)
  where patient_id is not null and status in ('pending', 'confirmed');
create index reservations_patient_idx on public.reservations (patient_id, created_at desc);
create index reservations_pharmacy_idx on public.reservations (pharmacy_id, created_at desc);
create index reservations_medicine_idx on public.reservations (medicine_id);
create index reservations_held_idx on public.reservations (pharmacy_id, medicine_id, expires_at) where status = 'confirmed';
create index reservations_expiry_idx on public.reservations (expires_at) where status = 'confirmed';

create table public.medicine_requests (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete restrict,
  patient_id uuid references public.profiles(id) on delete set null,
  patient_name text not null check (char_length(btrim(patient_name)) between 1 and 120),
  status public.request_status not null default 'open',
  created_at timestamptz not null default now()
);
create unique index medicine_requests_open_key on public.medicine_requests (patient_id, medicine_id)
  where patient_id is not null and status = 'open';
create index medicine_requests_patient_idx on public.medicine_requests (patient_id, created_at desc);
create index medicine_requests_medicine_idx on public.medicine_requests (medicine_id, status);

create table public.request_targets (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.medicine_requests(id) on delete cascade,
  pharmacy_id uuid not null references public.pharmacies(id) on delete restrict,
  distance_km numeric(5,2) not null check (distance_km between 0 and 5),
  answer public.request_answer,
  answered_at timestamptz,
  first_answered_at timestamptz,
  -- A rewrite from "has" to "no" must not reset the notification latch.
  first_has_at timestamptz,
  unique (request_id, pharmacy_id),
  check ((answer is null) = (answered_at is null)),
  check ((answer is null) = (first_answered_at is null)),
  check (first_answered_at is null or first_answered_at <= answered_at),
  check (answer is distinct from 'has' or first_has_at is not null),
  check (first_has_at is null or (first_answered_at is not null and first_has_at between first_answered_at and answered_at))
);
create index request_targets_pharmacy_idx on public.request_targets (pharmacy_id, request_id);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors(id) on delete restrict,
  patient_id uuid references public.profiles(id) on delete set null,
  patient_name text not null check (char_length(btrim(patient_name)) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  minutes smallint not null check (minutes in (15,20,30,45,60)),
  reason text not null default '' check (char_length(reason) <= 120),
  status public.appointment_status not null default 'booked',
  created_at timestamptz not null default now(),
  check (ends_at = starts_at + minutes * interval '1 minute'),
  exclude using gist (doctor_id extensions.gist_uuid_ops with =, tstzrange(starts_at, ends_at) with &&)
    where (status <> 'cancelled')
);
create index appointments_patient_idx on public.appointments (patient_id, starts_at);
create index appointments_doctor_idx on public.appointments (doctor_id, starts_at);
create index appointments_reminder_idx on public.appointments (starts_at) where status = 'booked';

-- A recipient is an account for a patient/admin and a provider UUID for staff.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null,
  kind public.notification_kind not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  route text check (char_length(route) between 1 and 250 and left(route, 1) = '/'),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz,
  dedupe_key text unique check (char_length(dedupe_key) between 1 and 160),
  -- Used only by account deletion to scrub notices that contain patient details.
  subject_patient_id uuid
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_subject_idx on public.notifications (subject_patient_id) where subject_patient_id is not null;
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;
create index notifications_unpushed_idx on public.notifications (created_at) where pushed_at is null;

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique check (char_length(btrim(token)) between 1 and 512),
  platform public.push_platform not null,
  updated_at timestamptz not null default now()
);
create index push_devices_profile_idx on public.push_devices (profile_id);

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind public.favorite_kind not null,
  target_id uuid not null,
  medicine_id uuid references public.medicines(id) on delete cascade,
  pharmacy_id uuid references public.pharmacies(id) on delete cascade,
  doctor_id uuid references public.doctors(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (profile_id, kind, target_id),
  check (medicine_id is not distinct from (case when kind = 'medicine' then target_id end)),
  check (pharmacy_id is not distinct from (case when kind = 'pharmacy' then target_id end)),
  check (doctor_id is not distinct from (case when kind = 'doctor' then target_id end))
);
create index favorites_medicine_idx on public.favorites (medicine_id) where medicine_id is not null;
create index favorites_pharmacy_idx on public.favorites (pharmacy_id) where pharmacy_id is not null;
create index favorites_doctor_idx on public.favorites (doctor_id) where doctor_id is not null;

create table public.recent_searches (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  query text not null check (char_length(btrim(query)) between 1 and 160),
  query_key text generated always as (app_private.fold(query)) stored,
  searched_at timestamptz not null default now(),
  unique (profile_id, query_key)
);
create index recent_searches_newest_idx on public.recent_searches (profile_id, searched_at desc, id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  action text not null check (action in (
    'approve-verification', 'reject-verification', 'set-profile-location',
    'add-medicine', 'update-medicine', 'remove-medicine', 'add-barcode', 'delete-account'
  )),
  entity_id uuid not null,
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);
create index audit_logs_latest_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_id, created_at desc);
