-- The catalogue import, the unknown prescription status and the search order.
begin;

create temp table check_ids (name text, id uuid) on commit drop;
insert into auth.users (id, email, raw_user_meta_data) values
  ('72000000-0000-4000-8000-000000000001', 'kat-admin@example.invalid', '{"name":"Admin Prove"}');
update public.profiles set role = 'admin' where id = '72000000-0000-4000-8000-000000000001';

-- A medicine made by hand, in stock at a demo pharmacy: the import must keep it as it is.
insert into public.medicines (name, strength, form, rx, aliases)
values ('Zzdora', '100 mg', '20 tableta', false, array['fjale dore']);
insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty)
select '00000000-0000-4000-8000-000000000201', m.id, 3 from public.medicines as m where m.name = 'Zzdora';
insert into check_ids select m.name, m.id from public.medicines as m where m.name = 'Zzdora';

create temp table check_list (rows jsonb) on commit drop;
insert into check_list values ('[
  ["Zzdora","100 mg","tableta",null,["zzsubstanca"],"Prodhuesi A","Kosovë",["zzsubstanca"],false],
  ["Zzprova","500 mg","tableta",true,["zzlenda"],"Prodhuesi A","Kosovë",["zzlenda"],false],
  ["Zzprova","500 mg","shurup",null,["zzlenda"],null,null,["zzlenda"],true],
  ["Zzlirë","5 mg","krem",false,["zzkremi"],null,null,["zzkremi"],false],
  ["Zzvetem","1 g","shurup",null,["zzlenda"],null,null,["zzlenda"],false]
]');

do $$
declare
  v_url constant text := 'https://msh.rks-gov.net/wp-content/uploads/2026/12/Lista.xlsx';
  v_got jsonb;
  v_count integer;
  v_id uuid;
begin
  select app_private.import_catalogue(l.rows, v_url) into v_got from check_list as l;
  if v_got <> '{"added": 4, "updated": 1, "unchanged": 0}' then
    raise exception 'first import: %', v_got;
  end if;
  insert into check_ids select m.name, m.id from public.medicines as m where m.name like 'Zz%' and m.name <> 'Zzdora';
  select count(*) into v_count from public.medicines;

  select app_private.import_catalogue(l.rows, v_url) into v_got from check_list as l;
  if v_got <> '{"added": 0, "updated": 0, "unchanged": 5}' then
    raise exception 'second import is not a no-op: %', v_got;
  end if;
  if (select count(*) from public.medicines) <> v_count
    or (select count(*) from check_ids as c join public.medicines as m on m.id = c.id and m.name = c.name) <> 5 then
    raise exception 'the second import changed ids or rows';
  end if;

  -- The hand-made row keeps its form, its "pa recetë" and its stock; only the empty substances are filled.
  if not exists (select 1 from public.medicines as m join public.pharmacy_stock as s on s.medicine_id = m.id
    where m.name = 'Zzdora' and m.form = '20 tableta' and not m.rx and m.rx_known and m.source_url is null
      and m.substances = array['zzsubstanca'] and m.manufacturer is null and s.qty = 3) then
    raise exception 'the import changed a hand-made medicine';
  end if;

  -- Unknown: stored as a prescription, marked unknown, and says so in the app's JSON.
  if not exists (select 1 from public.medicines as m where m.name = 'Zzprova (shurup)' and m.rx and not m.rx_known
      and app_private.medicine_json(m) @> '{"rx": true, "rxKnown": false}')
    or not exists (select 1 from public.medicines as m where m.name = 'Zzprova' and m.rx and m.rx_known
      and not app_private.medicine_json(m) ? 'rxKnown') then
    raise exception 'unknown prescription status is wrong';
  end if;
  begin
    update public.medicines set rx_known = false where name = 'Zzlirë';
    raise exception 'an unknown medicine was stored as "pa recete"';
  exception when check_violation then null;
  end;

  -- A later list where the syrup is the only form left keeps the syrup row, and new tablets never take its place.
  select app_private.import_catalogue('[
      ["Zzprova","500 mg","shurup",true,["zzlenda"],null,null,["zzlenda"],false],
      ["Zzvetem","1 g","tableta",null,["zzlenda"],null,null,["zzlenda"],false]
    ]', v_url) into v_got;
  if v_got <> '{"added": 1, "updated": 1, "unchanged": 0}' then
    raise exception 'new list version: %', v_got;
  end if;
  if not exists (select 1 from public.medicines as m join check_ids as c on c.id = m.id
      where c.name = 'Zzprova (shurup)' and m.name = c.name and m.form = 'shurup' and m.rx and m.rx_known)
    or not exists (select 1 from public.medicines as m join check_ids as c on c.id = m.id
      where c.name = 'Zzvetem' and m.name = 'Zzvetem' and m.form = 'shurup')
    or not exists (select 1 from public.medicines where name = 'Zzvetem (tableta)' and form = 'tableta')
    or not exists (select 1 from public.medicines where name = 'Zzprova' and form = 'tableta') then
    raise exception 'a new list version moved or removed a medicine';
  end if;

  -- The admin switching "Me recetë" off states the status.
  update public.medicines set rx = false where name = 'Zzvetem';
  if not exists (select 1 from public.medicines where name = 'Zzvetem' and not rx and rx_known) then
    raise exception 'switching the prescription off did not state the status';
  end if;

  -- The admin fixing a name leaves an unknown status unknown, and can confirm "me recetë" without a detour.
  perform set_config('request.jwt.claims', '{"sub":"72000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  select m.id into v_id from public.medicines as m where m.name = 'Zzvetem (tableta)';
  v_got := public.update_medicine(v_id, 'Zzvetem T', '1 g', 'tableta', true, '{}');
  if v_got->'medicine'->>'rxKnown' is distinct from 'false' then
    raise exception 'saving an unknown medicine stated its status: %', v_got;
  end if;
  v_got := public.update_medicine(v_id, 'Zzvetem T', '1 g', 'tableta', true, '{}', true);
  if v_got->>'ok' <> 'true' or v_got->'medicine' ? 'rxKnown' or v_got->'medicine'->>'rx' <> 'true'
    or not exists (select 1 from public.medicines as m where m.id = v_id and m.rx and m.rx_known) then
    raise exception 'the admin could not confirm the prescription: %', v_got;
  end if;
  perform set_config('request.jwt.claims', '', true);

  begin
    perform app_private.import_catalogue('[]', 'https://example.com/list.xlsx');
    raise exception 'an unofficial source was accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

-- Search order. Name start, then substance start, then inside the name, then inside another word.
insert into public.medicines (name, strength, form, rx, aliases, substances) values
  ('Qqë fillim', '1 mg', 'tableta', false, '{}', '{}'),
  ('Beta', '1 mg', 'tableta', false, '{}', array['qqelenda']),
  ('Alfa qqe brenda', '1 mg', 'tableta', false, '{}', '{}'),
  ('Aaa', '1 mg', 'tableta', false, array['para qqe'], '{}');
insert into public.medicines (name, strength, form, rx)
select 'Wwshume ' || lpad(i::text, 3, '0'), '1 mg', 'tableta', false from generate_series(1, 60) as i;
insert into public.pharmacy_stock (pharmacy_id, medicine_id, qty)
select '00000000-0000-4000-8000-000000000201', m.id, 1 from public.medicines as m where m.name = 'Wwshume 060';

do $$
declare
  v_names text[];
  v_got jsonb;
begin
  -- "ë" and "e" are the same letter to the search.
  select array_agg(hit.value->>'name' order by hit.pos) into v_names
    from jsonb_array_elements(public.search_medicines('QQE')) with ordinality as hit(value, pos);
  if v_names is distinct from array['Qqë fillim', 'Beta', 'Alfa qqe brenda', 'Aaa'] then
    raise exception 'search order: %', v_names;
  end if;

  v_got := public.search_medicines('wwshume');
  if jsonb_array_length(v_got) <> 50 then
    raise exception 'search is not limited to 50: %', jsonb_array_length(v_got);
  end if;
  if v_got->0->>'name' <> 'Wwshume 060' or v_got->0->>'pharmacyCount' <> '1' then
    raise exception 'a medicine in stock does not come first: %', v_got->0;
  end if;
end;
$$;

rollback;
