-- A name and a strength find the medicine in any order, with or without a space before "mg": "aspirin 100", "100mg
-- aspirin". Before, the words had to stand in the name exactly as typed, and the strength was not searched at all.
-- The app's twin is src/data/medicine-search.ts.

-- Plain words with one space between them. "2,5" is written "2_5", and a number and its unit are held together by "~":
-- "100mg" and "100 MG" are both "100~mg". A unit that is still being typed ("100 m") counts too.
create function app_private.dose_text(p_value text) returns text
language sql immutable strict set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    replace(app_private.fold(p_value), '_', ' '),
    '([0-9])[.,](?=[0-9])', '\1_', 'g'),
    '[^a-z0-9%_µμ]+', ' ', 'g'),
    '(^|[0-9 ])([µμ]g|ug)(?= |$)', '\1mcg', 'g'),
    '(^| )([0-9_]+) ?(mcg|mg|ml|iu|ui|g|l|%|mc|m|i)(?= |$)', '\1\2~\3', 'g'))
$$;

-- phrase: as typed. words: what has to be in the name, a substance or another name. doses: the numbers, with their unit
-- when it was typed. name: what the order of the results goes by, the words without the numbers.
create function app_private.search_terms(p_query text, out phrase text, out words text[], out doses text[], out name text)
language plpgsql immutable set search_path = '' as $$
declare
  v_parts text[];
begin
  phrase := coalesce(app_private.fold(app_private.clean(left(p_query, 160), 160, false)), '');
  v_parts := string_to_array(app_private.dose_text(phrase), ' ');
  words := array(select part from unnest(v_parts) with ordinality as p(part, n) where part <> '' and part !~ '^[0-9]' order by n);
  doses := array(select part from unnest(v_parts) with ordinality as p(part, n) where part ~ '^[0-9]' order by n);
  name := case when cardinality(doses) > 0 and cardinality(words) > 0 then array_to_string(words, ' ') else phrase end;
end;
$$;

-- Used by the search and by the pharmacy's stock. A number is found from its start, so "10" already shows 100 mg while
-- somebody types; right_dose puts the real 10 first.
create function app_private.matches(p_med public.medicines, p_phrase text, p_words text[], p_doses text[]) returns boolean
language sql stable set search_path = '' as $$
  select p_phrase <> '' and (
    strpos(p_med.name_fold, p_phrase) > 0 or strpos(p_med.search_words, p_phrase) > 0
    or (cardinality(p_words) > 0
      and not exists (select 1 from unnest(p_words) as w(word)
        where strpos(p_med.name_fold, w.word) = 0 and strpos(p_med.search_words, w.word) = 0)
      and not exists (select 1 from unnest(p_doses) as d(dose)
        where strpos(' ' || app_private.dose_text(p_med.name || ' ' || p_med.strength), ' ' || d.dose) = 0)))
$$;

create function app_private.right_dose(p_med public.medicines, p_doses text[]) returns boolean
language sql stable set search_path = '' as $$
  select not exists (select 1 from unnest(p_doses) as d(dose)
    where strpos(' ' || replace(app_private.dose_text(p_med.name || ' ' || p_med.strength), '~', ' ') || ' ',
      ' ' || replace(d.dose, '~', ' ') || ' ') = 0)
$$;

-- As in 20261225000100_catalogue.sql, with the words above. The strength that was typed comes before the others.
create or replace function public.search_medicines(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with wanted as (
    select * from app_private.search_terms(p_query)
  ), best as (
    select m as med,
      case
        when starts_with(m.name_fold, w.name) then 0
        when strpos(m.search_words, E'\n' || w.name) > 0 then 1
        when strpos(m.name_fold, w.name) > 0 then 2
        else 3
      end as place,
      app_private.right_dose(m, w.doses) as exact,
      exists (select 1 from public.pharmacy_stock as s where s.medicine_id = m.id and s.qty > 0) as stocked,
      m.name_fold, m.catalogue_order, m.id
    from public.medicines as m cross join wanted as w
    where app_private.matches(m, w.phrase, w.words, w.doses)
    order by place, exact desc, stocked desc, name_fold, catalogue_order
    limit 50
  )
  select coalesce(jsonb_agg(app_private.medicine_json(b.med) ||
    jsonb_build_object('pharmacyCount', (
      select count(*) from public.pharmacy_stock as s
      join public.pharmacies as p on p.id = s.pharmacy_id
      where s.medicine_id = b.id and p.verification = 'verified' and p.retired_at is null
        and app_private.free_units(p.id, b.id, s.qty) > 0
    )) order by b.place, b.exact desc, b.stocked desc, b.name_fold, b.catalogue_order), '[]'::jsonb)
  from best as b
$$;

-- As in 20261226000400_pharmacy_stock_list.sql, with the same words.
create or replace function public.get_stock(p_pharmacy_id uuid, p_query text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_terms record;
  v_ids uuid[];
begin
  if not coalesce(app_private.owns_pharmacy(p_pharmacy_id), false) then return '[]'::jsonb; end if;

  select * into v_terms from app_private.search_terms(p_query);
  if v_terms.phrase = '' then
    select array_agg(l.medicine_id order by m.catalogue_order) into v_ids
      from app_private.stock_list(p_pharmacy_id) as l join public.medicines as m on m.id = l.medicine_id;
  else
    select array_agg(f.id order by f.pos) into v_ids from (
      select m.id, row_number() over (order by m.name_fold = v_terms.name desc, l.medicine_id is not null desc,
        starts_with(m.name_fold, v_terms.name) desc,
        app_private.right_dose(m, v_terms.doses) desc, m.catalogue_order) as pos
      from public.medicines as m
      left join app_private.stock_list(p_pharmacy_id) as l on l.medicine_id = m.id
      where app_private.matches(m, v_terms.phrase, v_terms.words, v_terms.doses)
      order by pos limit 50
    ) as f;
  end if;

  return (
    -- Demand is intentionally limited to requests targeted to this pharmacy.
    select coalesce(jsonb_agg(jsonb_build_object('medicine', app_private.medicine_json(m),
      'qty', coalesce(s.qty, 0), 'held', app_private.held(p_pharmacy_id, m.id, statement_timestamp()),
      'updatedAt', app_private.ms(s.updated_at), 'demand', (
        select count(*) from public.medicine_requests as r
        join public.request_targets as t on t.request_id = r.id
        where r.medicine_id = m.id and r.status = 'open' and t.pharmacy_id = p_pharmacy_id
      )) order by w.pos), '[]'::jsonb)
    from unnest(v_ids) with ordinality as w(id, pos)
    join public.medicines as m on m.id = w.id
    left join public.pharmacy_stock as s on s.pharmacy_id = p_pharmacy_id and s.medicine_id = m.id
  );
end;
$$;

drop function app_private.matches(public.medicines, text);
revoke all on function app_private.dose_text(text), app_private.search_terms(text),
  app_private.matches(public.medicines, text, text[], text[]), app_private.right_dose(public.medicines, text[])
  from public, anon, authenticated;
