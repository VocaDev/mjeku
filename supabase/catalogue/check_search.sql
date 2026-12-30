-- Run after medicines.sql: every medicine is found by its own name and strength, as a patient would type them from the
-- pack, and among the first 50, which is all that a search shows. Changes nothing.
do $$
declare
  v_count integer;
  v_lost text;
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
  raise notice 'all % medicines are found by their own name and strength', v_count;
end;
$$;
