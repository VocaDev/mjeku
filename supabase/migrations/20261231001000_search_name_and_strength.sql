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

-- The same text with every g and mcg written in mg, because the official list writes both "1 g" and "1000 mg": "1~g" is
-- "1000~mg", "0_5~g" is "500~mg", "100~mcg" is "0_1~mg". "1,000 mg" is a thousand: nobody writes three zeros after a comma
-- for one. ml, IU, % and a number without a unit stay as they are.
create function app_private.dose_in_mg(p_text text) returns text
language plpgsql immutable strict set search_path = '' as $$
begin
  return coalesce((
    select string_agg(case when d.part is null then w.word else
        replace(trim_scale((case when d.part[2] = '000' and d.part[1] ~ '[1-9]' then d.part[1] || '000'
          else d.part[1] || '.' || coalesce(d.part[2], '0') end)::numeric
          * case d.part[3] when 'g' then 1000 when 'mcg' then 0.001 else 1 end)::text, '.', '_') || '~mg' end, ' ' order by w.n)
    from unnest(string_to_array(p_text, ' ')) with ordinality as w(word, n)
    cross join lateral (select regexp_match(w.word, '^([0-9]+)(?:_([0-9]+))?~(mcg|mg|g)$') as part) as d), '');
end;
$$;

-- The name and the strength of each medicine in both forms, stored once: a search never works them out again.
alter table public.medicines
  add column dose_words text generated always as (app_private.dose_text(name || ' ' || strength)) stored,
  add column dose_mg text generated always as (app_private.dose_in_mg(app_private.dose_text(name || ' ' || strength))) stored;

create function app_private.is_unit(p_word text) returns boolean
language sql immutable set search_path = '' as $$
  select p_word in ('mcg', 'mg', 'g', 'ml', 'l', 'iu', 'ui', '%')
$$;

-- phrase: as typed. whole: the same in the form above, in mg. words: what has to be in the name, a substance, another name or
-- the strength. doses: the numbers, with their unit when it was typed. name: what the order of the results goes by, the
-- words without the numbers and the units. Everybody can search, also without an account: a repeated word counts once,
-- and only the first 5 words and 5 numbers count, so that a long text costs no more than a short one.
create function app_private.search_terms(p_query text,
  out phrase text, out whole text, out words text[], out doses text[], out name text)
language plpgsql immutable set search_path = '' as $$
declare
  v_parts text[];
begin
  phrase := coalesce(app_private.fold(app_private.clean(left(p_query, 160), 160, false)), '');
  whole := app_private.dose_in_mg(app_private.dose_text(phrase));
  v_parts := string_to_array(whole, ' ');
  words := array(select part from unnest(v_parts) with ordinality as p(part, n)
    where part <> '' and part !~ '^[0-9]' group by part order by min(n) limit 5);
  doses := array(select part from unnest(v_parts) with ordinality as p(part, n)
    where part ~ '^[0-9]' group by part order by min(n) limit 5);
  name := case when cardinality(doses) > 0 then
    array_to_string(array(select w.word from unnest(words) with ordinality as w(word, n)
      where not app_private.is_unit(w.word) order by w.n), ' ') end;
  if coalesce(name, '') = '' then name := phrase; end if;
end;
$$;

-- What patients and pharmacies find, with what the two orders need. A strength with its unit is looked for in mg, and a
-- number without one, or with half a unit, also as the pack has it. A number is found from its start, so "10" already
-- shows 100 mg while somebody types; exact puts the real 10 first. A strength alone finds nothing: at least one word
-- that is not a unit has to be in the name, a substance or another name. The whole name and strength always find their
-- medicine.
create function app_private.find_medicines(p_query text)
returns table (id uuid, whole boolean, place smallint, same_name boolean, exact boolean)
language plpgsql stable set search_path = '' as $$
declare
  v record;
  v_words text[];
  v_named text[];
  v_doses text[];
  v_exact text[];
begin
  select * into v from app_private.search_terms(p_query);
  if v.phrase = '' then return; end if;
  -- "_" and "%" are ordinary signs here.
  v_words := array(select '%' || regexp_replace(w.word, '([%_])', '\\\1', 'g') || '%' from unnest(v.words) as w(word));
  v_named := array(select '%' || regexp_replace(w.word, '([%_])', '\\\1', 'g') || '%' from unnest(v.words) as w(word)
    where not app_private.is_unit(w.word));
  v_doses := array(select '% ' || regexp_replace(d.dose, '([%_])', '\\\1', 'g') || '%' from unnest(v.doses) as d(dose));
  v_exact := array(select '% ' || regexp_replace(replace(d.dose, '~', ' '), '([%_])', '\\\1', 'g') || ' %' from unnest(v.doses) as d(dose));
  return query
    select m.id, m.dose_mg = v.whole,
      (case
        when starts_with(m.name_fold, v.name) then 0
        when strpos(m.search_words, E'\n' || v.name) > 0 then 1
        when strpos(m.name_fold, v.name) > 0 then 2
        else 3
      end)::smallint,
      m.name_fold = v.name,
      ' ' || replace(m.dose_mg || ' ' || m.dose_words, '~', ' ') || ' ' like all (v_exact)
    from public.medicines as m
    where strpos(m.name_fold, v.phrase) > 0 or strpos(m.search_words, v.phrase) > 0 or m.dose_mg = v.whole
      or (m.name_fold || m.search_words like any (v_named)
        and m.name_fold || m.search_words || E'\n' || m.dose_words like all (v_words)
        and ' ' || m.dose_mg || ' ' || m.dose_words like all (v_doses));
end;
$$;

-- As in 20261225000100_catalogue.sql, with the words above. The whole name and strength come first, then the strength
-- that was typed before the others.
create or replace function public.search_medicines(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with best as (
    select m as med, f.whole, f.place, f.exact,
      exists (select 1 from public.pharmacy_stock as s where s.medicine_id = m.id and s.qty > 0) as stocked,
      m.name_fold, m.catalogue_order, m.id
    from app_private.find_medicines(p_query) as f join public.medicines as m on m.id = f.id
    order by whole desc, place, exact desc, stocked desc, name_fold, catalogue_order
    limit 50
  )
  select coalesce(jsonb_agg(app_private.medicine_json(b.med) ||
    jsonb_build_object('pharmacyCount', (
      select count(*) from public.pharmacy_stock as s
      join public.pharmacies as p on p.id = s.pharmacy_id
      where s.medicine_id = b.id and p.verification = 'verified' and p.retired_at is null
        and app_private.free_units(p.id, b.id, s.qty) > 0
    )) order by b.whole desc, b.place, b.exact desc, b.stocked desc, b.name_fold, b.catalogue_order), '[]'::jsonb)
  from best as b
$$;

-- As in 20261226000400_pharmacy_stock_list.sql, with the same words.
create or replace function public.get_stock(p_pharmacy_id uuid, p_query text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ids uuid[];
begin
  if not coalesce(app_private.owns_pharmacy(p_pharmacy_id), false) then return '[]'::jsonb; end if;

  if (select t.phrase from app_private.search_terms(p_query) as t) = '' then
    select array_agg(l.medicine_id order by m.catalogue_order) into v_ids
      from app_private.stock_list(p_pharmacy_id) as l join public.medicines as m on m.id = l.medicine_id;
  else
    select array_agg(f.id order by f.pos) into v_ids from (
      select m.id, row_number() over (order by w.whole desc, w.same_name desc, l.medicine_id is not null desc,
        w.place = 0 desc, w.exact desc, m.catalogue_order) as pos
      from app_private.find_medicines(p_query) as w
      join public.medicines as m on m.id = w.id
      left join app_private.stock_list(p_pharmacy_id) as l on l.medicine_id = m.id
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
revoke all on function app_private.dose_text(text), app_private.dose_in_mg(text), app_private.is_unit(text), app_private.search_terms(text), app_private.find_medicines(text)
  from public, anon, authenticated;
