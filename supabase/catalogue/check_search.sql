-- Run after medicines.sql: every medicine is found by its own name and strength, as a patient would type them from the
-- pack, and among the first 50, which is all that a search shows; also when its strength is typed in the other unit,
-- "1000 mg" for "1 g" and "0,1 mg" for "100 mcg". Changes nothing.
do $$
declare
  v_count integer;
  v_lost text;
  v_other integer;
begin
  select count(*), string_agg(format('"%s %s"', m.name, m.strength), ', ') filter (where not own.found)
    into v_count, v_lost
  from public.medicines as m
  cross join lateral (
    select exists (select 1 from (
      select f.id from app_private.find_medicines(m.name || ' ' || m.strength) as f
      join public.medicines as x on x.id = f.id
      order by f.whole desc, f.place, f.exact desc, x.name_fold, x.catalogue_order limit 50
    ) as shown where shown.id = m.id) as found
  ) as own;
  if v_count < 3000 then raise exception 'the catalogue is not loaded: % medicines', v_count; end if;
  if v_lost is not null then raise exception 'not found by their own name and strength: %', left(v_lost, 1000); end if;

  select count(*), string_agg(format('"%s %s"', t.name, t.strength), ', ') filter (where not exists (
      select 1 from (
        select f.id from app_private.find_medicines(t.name || ' ' || t.strength) as f
        join public.medicines as x on x.id = f.id
        order by f.whole desc, f.place, f.exact desc, x.name_fold, x.catalogue_order limit 50
      ) as shown where shown.id = t.id))
    into v_other, v_lost
  from (
    select m.id, m.name, replace(trim_scale(replace(n.part[1], ',', '.')::numeric
        * case n.part[2] when 'g' then 1000 else 0.001 end)::text, '.', ',')
      || case n.part[2] when 'g' then ' mg' when 'mg' then ' g' else ' mg' end || n.part[3] as strength
    from public.medicines as m
    cross join lateral (select regexp_match(m.strength, '^([0-9]+(?:,[0-9]+)?) (g|mg|mcg)((?![a-z]).*)$') as part) as n
    where n.part is not null and n.part[1] !~ ',000$'
  ) as t;
  if v_other < 2500 then raise exception 'only % strengths were checked in the other unit', v_other; end if;
  if v_lost is not null then raise exception 'not found with the strength in the other unit: %', left(v_lost, 1000); end if;

  -- The same question in two units has one answer.
  if public.search_medicines('metformin 1g') <> public.search_medicines('metformin 1000mg')
    or public.search_medicines('metformin 0.5 g') <> public.search_medicines('metformin 500 mg')
    or jsonb_array_length(public.search_medicines('metformin 0,5 g')) = 0 then
    raise exception 'metformin in g and in mg are two different answers';
  end if;
  raise notice 'all % medicines are found by their own name and strength, % also in the other unit', v_count, v_other;
end;
$$;
