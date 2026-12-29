-- "Mos deshe …?" after a typo. Everything is rolled back.
begin;

insert into public.medicines (name, strength, form, rx, substances, aliases) values
  ('Zqvorimol', '500 mg', 'tableta', false, array['zqvorimolum'], array['pika zqv']),
  ('Zqvorimol', '1000 mg', 'tableta', false, '{}', '{}'),
  ('Zqvorimol Forte', '1 mg', 'tableta', false, '{}', '{}'),
  ('Kkjëndrin', '1 mg', 'krem', false, array['xxbetasol'], '{}');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
declare
  v_case text[];
begin
  -- The longer names that "Zqvorimol" finds anyway are left out.
  foreach v_case slice 1 in array array[
    ['zqvormol', 'Zqvorimol'], ['ZQVORIMLO', 'Zqvorimol'], ['zqvormol 500 mg', 'Zqvorimol'],
    ['kkjendrn', 'Kkjëndrin'], ['xxbetasl', 'Xxbetasol']]
  loop
    if public.suggest_medicines(v_case[1]) is distinct from jsonb_build_array(v_case[2]) then
      raise exception '% suggested %', v_case[1], public.suggest_medicines(v_case[1]);
    end if;
    if public.search_medicines(v_case[2]) = '[]'::jsonb then raise exception '% finds nothing', v_case[2]; end if;
  end loop;

  -- The words the tester typed, with the medicines of the seed.
  foreach v_case slice 1 in array array[
    ['paracetmol', 'Paracetamol'], ['parecetamol', 'Paracetamol'], ['ibuprofn', 'Ibuprofen'], ['asprin', 'Aspirin']]
  loop
    if public.suggest_medicines(v_case[1])->>0 is distinct from v_case[2] then
      raise exception '% suggested %', v_case[1], public.suggest_medicines(v_case[1]);
    end if;
  end loop;

  foreach v_case slice 1 in array array[['wwyyhh'], ['zqv'], ['  '], [''], ['%%%%'], [null]]
  loop
    if public.suggest_medicines(v_case[1]) is distinct from '[]'::jsonb then
      raise exception '% suggested %', v_case[1], public.suggest_medicines(v_case[1]);
    end if;
  end loop;
end;
$$;

rollback;
