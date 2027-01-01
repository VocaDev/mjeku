-- A name and a strength in any order, for patients and for the pharmacy's stock. Everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('79000000-0000-4000-8000-000000000001', 'kd-pharmacy@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist","pharmacyName":"Barnatorja Doza","address":"Rruga 1","phone":"1","licenseNumber":"KD-1","licenseFile":"a.pdf"}');
update public.pharmacies set verification = 'verified', location_confirmed = true
  where owner_id = '79000000-0000-4000-8000-000000000001';
select set_config('t.pharmacy', (select id::text from public.pharmacies where owner_id = '79000000-0000-4000-8000-000000000001'), true);
insert into public.medicines (name, strength, form, rx, substances, aliases) values
  ('Zqdoza', '50 mg', 'tableta', false, array['zqsubstancë'], '{}'),
  ('Zqdoza', '5 mg', 'tableta', false, array['zqsubstancë'], '{}'),
  ('Zqdoza', '2,5 mg', 'tableta', false, '{}', '{}'),
  ('Zqdoza', '100 mcg', 'inhalator', false, '{}', array['zqastma']),
  ('Zqdoza', '250 mg/5 ml', 'shurup', false, '{}', '{}'),
  ('Zq-Doza Plus', '500 µg', 'tableta', false, '{}', '{}'),
  ('Zqnjesi A', '1 g', 'tableta', false, '{}', '{}'), ('Zqnjesi B', '1000 mg', 'tableta', false, '{}', '{}'),
  ('Zqnjesi C', '1,000 mg', 'tableta', false, '{}', '{}'), ('Zqnjesi D', '1000 IU', 'tableta', false, '{}', '{}'),
  ('Zqnjesi E', '2000 ml', 'tretësirë', false, '{}', '{}'), ('Zqnjesi F', '0,1%', 'krem', false, '{}', '{}');

create function pg_temp.found(p_query text) returns text language sql volatile as $$
  select coalesce(string_agg(m.value->>'strength', ' | ' order by m.pos), '')
  from jsonb_array_elements(public.search_medicines(p_query)) with ordinality as m(value, pos)
$$;
create function pg_temp.in_stock_search(p_query text) returns text language sql volatile as $$
  select coalesce(string_agg(l.value->'medicine'->>'strength', ' | ' order by l.pos), '')
  from jsonb_array_elements(public.get_stock(current_setting('t.pharmacy')::uuid, p_query)) with ordinality as l(value, pos)
$$;
grant execute on function pg_temp.found(text), pg_temp.in_stock_search(text) to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare
  v_case text[];
begin
  foreach v_case slice 1 in array array[
    ['zqdoza 100', '100 mcg'], ['100 zqdoza', '100 mcg'], ['Zqdoza 100mcg', '100 mcg'], ['100 MCG  zqdoza', '100 mcg'],
    ['zqdoza 100µg', '100 mcg'], ['zqdoza 100 m', '100 mcg'], ['zqastma 100', '100 mcg'],
    ['zqdoza 2.5', '2,5 mg'], ['zqdoza 2,5mg', '2,5 mg'], ['250mg/5ml zqdoza', '250 mg/5 ml'],
    ['zqsubstance 50 mg', '50 mg'], ['doza zq 500mcg', '500 µg'],
    -- The whole strength, as on the pack, also with the words around the numbers.
    ['Zqdoza 250 mg/5 ml', '250 mg/5 ml'], ['zqdoza ml', '250 mg/5 ml'],
    -- g, mg and mcg are one unit, also with a comma; ml, IU and % are not weights and stay as they are.
    ['zqdoza 0.1 mg', '100 mcg'], ['zqdoza 0,1mg', '100 mcg'], ['zqdoza 0.05 g', '50 mg'], ['zqdoza 0,0025 g', '2,5 mg'],
    ['zqdoza 2500 mcg', '2,5 mg'], ['doza zq plus 0,5 mg', '500 µg'], ['zqdoza 0,25g/5ml', '250 mg/5 ml'],
    ['zqnjesi 1g', '1 g | 1000 mg | 1,000 mg'], ['zqnjesi 1000 mg', '1 g | 1000 mg | 1,000 mg'],
    ['zqnjesi 1.000mg', '1 g | 1000 mg | 1,000 mg'], ['zqnjesi 1000', '1 g | 1000 mg | 1,000 mg | 1000 IU'],
    ['zqnjesi 1000 iu', '1000 IU'], ['zqnjesi 1 mg', ''], ['zqnjesi 1 iu', ''], ['zqnjesi 2 l', ''], ['zqnjesi 2000 ml', '2000 ml'],
    ['zqnjesi 0,1%', '0,1%'], ['zqnjesi 100 mcg', ''],
    -- A word or a number that is repeated counts once, and only the first five count.
    ['zqdoza zqdoza 100 100 100', '100 mcg'], ['zqdoza 100 1 10 100m 100mc 999', '100 mcg'],
    -- The number as typed comes before the ones that only start with it.
    ['zqsubstance 5', '5 mg | 50 mg'],
    -- Another strength, another unit, or only a number is not the medicine.
    ['zqdoza 200', ''], ['zqdoza 100 mg', ''], ['zqdoza 1 mcg', ''], ['zqdoza 5 g', '']]
  loop
    if pg_temp.found(v_case[1]) is distinct from v_case[2] then
      raise exception '"%" found "%" and not "%"', v_case[1], pg_temp.found(v_case[1]), v_case[2];
    end if;
    if pg_temp.in_stock_search(v_case[1]) is distinct from v_case[2] then
      raise exception '"%" found "%" in the stock and not "%"', v_case[1], pg_temp.in_stock_search(v_case[1]), v_case[2];
    end if;
  end loop;
  if public.search_medicines('/')::text like '%Zqdoza%' or public.search_medicines('100 mcg')::text like '%Zqdoza%'
    or public.search_medicines('ml')::text like '%Zqdoza%' or public.search_medicines('%_')::text like '%Zqdoza%' then
    raise exception 'a sign, a unit or a number alone finds medicines';
  end if;
end;
$$;

reset role;
do $$
declare
  v record;
begin
  -- A guest's long text costs no more than a short one.
  select * into v from app_private.search_terms('a b c d e f g h' || repeat(' 1', 20) || ' 2 3 4 5 6 7 8');
  if cardinality(v.words) <> 5 or cardinality(v.doses) <> 5 then raise exception 'too many words or numbers count: %', v; end if;
  if has_function_privilege('authenticated', 'app_private.search_terms(text)', 'execute')
    or has_function_privilege('anon', 'app_private.find_medicines(text)', 'execute') then
    raise exception 'an API role can call the helpers of the search';
  end if;
end;
$$;

rollback;
