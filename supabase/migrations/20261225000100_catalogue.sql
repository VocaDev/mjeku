-- The official medicine catalogue (scripts/catalogue, docs/KATALOGU.md):
-- an unknown prescription status, search over thousands of medicines, and the import itself.

-- ---------- unknown prescription status ----------

-- Unknown is stored as rx = true and rx_known = false. The check makes sure that nothing which reads only rx
-- (an older app, a report) can ever show an unknown medicine as sold without a prescription.
alter table public.medicines
  add column rx_known boolean not null default true,
  add constraint medicines_unknown_rx check (rx_known or rx);

-- Switching "Me recetë" off (the admin screen) states the status.
create function app_private.state_rx() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.rx_known := true;
  return new;
end;
$$;
create trigger medicines_state_rx before update of rx on public.medicines
  for each row when (old.rx and not new.rx) execute function app_private.state_rx();

-- Saving a medicine must not confirm an unknown "Me recetë" by accident (the admin may only be fixing the name), so the
-- admin says it on purpose: p_rx_known. An app that does not send it works as before.
drop function public.update_medicine(uuid, text, text, text, boolean, text[]);
create function public.update_medicine(
  p_id uuid, p_name text, p_strength text, p_form text, p_rx boolean, p_aliases text[], p_rx_known boolean default false
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  -- Checks that this is the admin.
  v_result jsonb := app_private.write_medicine(false, p_id, p_name, p_strength, p_form, p_rx, p_aliases);
  v_med public.medicines;
begin
  if p_rx_known and (v_result->>'ok')::boolean then
    update public.medicines as m set rx_known = true where m.id = p_id returning m.* into v_med;
    v_result := v_result || jsonb_build_object('medicine', app_private.medicine_json(v_med));
  end if;
  return v_result;
end;
$$;
revoke all on function public.update_medicine(uuid, text, text, text, boolean, text[], boolean) from public, anon;
grant execute on function public.update_medicine(uuid, text, text, text, boolean, text[], boolean) to authenticated;

-- The same JSON as before; "rxKnown": false appears only when the status is unknown.
create or replace function app_private.medicine_json(p_med public.medicines) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_build_object('id', p_med.id, 'name', p_med.name, 'strength', p_med.strength,
    'form', p_med.form, 'rx', p_med.rx, 'aliases', p_med.aliases)
    || case when p_med.rx_known then '{}'::jsonb else '{"rxKnown": false}'::jsonb end
    || jsonb_strip_nulls(jsonb_build_object(
      'substances', nullif(p_med.substances, '{}'::text[]),
      'manufacturer', p_med.manufacturer, 'country', p_med.country, 'purpose', p_med.purpose,
      'storage', p_med.storage, 'leafletUrl', p_med.leaflet_url, 'sourceUrl', p_med.source_url,
      'imageUrl', p_med.image_url))
$$;

-- ---------- search ----------

-- The folded words are stored, so a search does not fold thousands of rows on every keystroke.
-- plpgsql, so that it is not inlined: a generated column accepts it as immutable.
create function app_private.search_words(p_substances text[], p_aliases text[]) returns text
language plpgsql immutable set search_path = '' as $$
begin
  -- Each word starts after a line break, so "starts a substance" is one strpos.
  return E'\n' || app_private.fold(array_to_string(p_substances || p_aliases, E'\n'));
end;
$$;

alter table public.medicines
  add column name_fold text generated always as (app_private.fold(name)) stored,
  add column search_words text generated always as (app_private.search_words(substances, aliases)) stored;

-- Used by the search and by the pharmacy's stock: the name, the substances and the other names.
create or replace function app_private.matches(p_med public.medicines, p_query text) returns boolean
language sql stable strict set search_path = '' as $$
  select p_query <> '' and (strpos(p_med.name_fold, p_query) > 0 or strpos(p_med.search_words, p_query) > 0)
$$;

-- At most 50: first the names that start with the words, then the substances or other names that do,
-- then the rest. Within each, medicines a pharmacy has in stock come first.
create or replace function public.search_medicines(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with wanted as (
    select app_private.fold(app_private.clean(left(p_query, 160), 160, false)) as words
  ), best as (
    select m as med,
      case
        when starts_with(m.name_fold, w.words) then 0
        when strpos(m.search_words, E'\n' || w.words) > 0 then 1
        when strpos(m.name_fold, w.words) > 0 then 2
        else 3
      end as place,
      exists (select 1 from public.pharmacy_stock as s where s.medicine_id = m.id and s.qty > 0) as stocked,
      m.name_fold, m.catalogue_order, m.id
    from public.medicines as m cross join wanted as w
    where app_private.matches(m, w.words)
    order by place, stocked desc, name_fold, catalogue_order
    limit 50
  )
  select coalesce(jsonb_agg(app_private.medicine_json(b.med) ||
    jsonb_build_object('pharmacyCount', (
      select count(*) from public.pharmacy_stock as s
      join public.pharmacies as p on p.id = s.pharmacy_id
      where s.medicine_id = b.id and p.verification = 'verified' and p.retired_at is null
        and app_private.free_units(p.id, b.id, s.qty) > 0
    )) order by b.place, b.stocked desc, b.name_fold, b.catalogue_order), '[]'::jsonb)
  from best as b
$$;

-- ---------- import ----------

-- Loads supabase/catalogue/medicines.sql. Run it as the database owner; no app role may call it.
-- It adds and updates, and never deletes: stock, reservations and saved medicines keep their medicine.
-- Row: [name, strength, form, rx or null, substances, manufacturer, country, aliases, form in name]
create function app_private.import_catalogue(p_rows jsonb, p_source_url text) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  c_official constant text := 'https://msh.rks-gov.net/%';
  v_row jsonb;
  v_base text;
  v_name text;
  v_suffixed text;
  v_strength text;
  v_form text;
  v_rx boolean;
  v_substances text[];
  v_aliases text[];
  v_maker text;
  v_country text;
  v_old public.medicines;
  v_new public.medicines;
  v_added integer := 0;
  v_updated integer := 0;
  v_unchanged integer := 0;
begin
  if p_source_url is null or p_source_url not like c_official then
    raise exception using errcode = '22023', message = 'the source must be the official list';
  end if;
  for v_row in select r.value from jsonb_array_elements(p_rows) as r loop
    v_base := v_row->>0;
    v_strength := v_row->>1;
    v_form := v_row->>2;
    v_rx := (v_row->>3)::boolean;
    v_substances := array(select jsonb_array_elements_text(v_row->4));
    v_maker := v_row->>5;
    v_country := v_row->>6;
    v_aliases := array(select jsonb_array_elements_text(v_row->7));
    v_suffixed := v_base || ' (' || v_form || ')';
    v_name := case when (v_row->>8)::boolean then v_suffixed else v_base end;

    -- The same medicine under the name it already has: a later list may put the form in the name, or take it out.
    select m.* into v_old from public.medicines as m
      where m.medicine_key in (app_private.medicine_key(v_base, v_strength),
          app_private.medicine_key(v_suffixed, v_strength))
        and m.form = v_form and m.source_url like c_official
      order by m.catalogue_order limit 1;
    if v_old.id is null then
      select m.* into v_old from public.medicines as m
        where m.medicine_key = app_private.medicine_key(v_name, v_strength);
      -- The name belongs to another form now: never turn that medicine's stock into this one.
      if v_old.id is not null and v_old.form <> v_form and v_old.source_url like c_official then
        v_name := v_suffixed;
        select m.* into v_old from public.medicines as m
          where m.medicine_key = app_private.medicine_key(v_name, v_strength);
      end if;
    end if;

    if v_old.id is null then
      insert into public.medicines
        (name, strength, form, rx, rx_known, aliases, substances, manufacturer, country, source_url)
      values (v_name, v_strength, v_form, coalesce(v_rx, true), v_rx is not null, v_aliases, v_substances,
        v_maker, v_country, p_source_url);
      v_added := v_added + 1;
      continue;
    end if;

    v_new := v_old;
    -- "A prescription is needed" always wins. "Not needed" fills an unknown, or updates an imported row.
    -- An unknown status never replaces a known one.
    if v_rx or (not v_rx and (not v_old.rx_known or v_old.source_url like c_official)) then
      v_new.rx := v_rx;
      v_new.rx_known := true;
    end if;
    if v_old.source_url like c_official then
      v_new.substances := v_substances;
      v_new.manufacturer := v_maker;
      v_new.country := v_country;
      v_new.source_url := p_source_url;
      v_new.aliases := array(
        select a.alias from unnest(v_old.aliases || v_aliases) with ordinality as a(alias, pos)
        group by a.alias order by min(a.pos) limit 30);
    elsif v_old.substances = '{}' then
      -- A row someone made by hand: keep it, and only fill the empty substances.
      v_new.substances := v_substances;
    end if;

    if (v_new.rx, v_new.rx_known, v_new.substances, v_new.manufacturer, v_new.country, v_new.source_url, v_new.aliases)
      is distinct from
       (v_old.rx, v_old.rx_known, v_old.substances, v_old.manufacturer, v_old.country, v_old.source_url, v_old.aliases)
    then
      update public.medicines as m set rx = v_new.rx, rx_known = v_new.rx_known, substances = v_new.substances,
        manufacturer = v_new.manufacturer, country = v_new.country, source_url = v_new.source_url,
        aliases = v_new.aliases
      where m.id = v_old.id;
      v_updated := v_updated + 1;
    else
      v_unchanged := v_unchanged + 1;
    end if;
  end loop;
  return jsonb_build_object('added', v_added, 'updated', v_updated, 'unchanged', v_unchanged);
end;
$$;
