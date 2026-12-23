-- Medicine info sheet: facts about a medicine, each filled only from an official source (source_url).
-- Every column is optional. The admin screens do not edit them yet: load them with SQL (see seed.sql) or add a form later.
alter table public.medicines
  add column substances text[] not null default '{}' check (cardinality(substances) <= 10),
  add column manufacturer text check (char_length(manufacturer) <= 200),
  add column country text check (char_length(country) <= 100),
  add column purpose text check (char_length(purpose) <= 700),
  add column storage text check (char_length(storage) <= 500),
  add column leaflet_url text check (char_length(leaflet_url) <= 500 and leaflet_url ~ '^https://'),
  add column source_url text check (char_length(source_url) <= 500 and source_url ~ '^https://'),
  -- A real photo of the pack, set later by a pharmacy or the admin. Without it the app draws the pack.
  add column image_url text check (char_length(image_url) <= 500 and image_url ~ '^https://');

-- Same JSON the app already reads; the new keys appear only when they have a value.
create or replace function app_private.medicine_json(p_med public.medicines) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_build_object('id', p_med.id, 'name', p_med.name, 'strength', p_med.strength,
    'form', p_med.form, 'rx', p_med.rx, 'aliases', p_med.aliases)
    || jsonb_strip_nulls(jsonb_build_object(
      'substances', nullif(p_med.substances, '{}'::text[]),
      'manufacturer', p_med.manufacturer, 'country', p_med.country, 'purpose', p_med.purpose,
      'storage', p_med.storage, 'leafletUrl', p_med.leaflet_url, 'sourceUrl', p_med.source_url,
      'imageUrl', p_med.image_url))
$$;
