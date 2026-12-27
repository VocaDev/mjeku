-- The pharmacy's stock list: only its own medicines, and a search over the whole catalogue.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('30000000-0000-4000-8000-000000000001', 'stok-a@example.invalid', '{"account_type":"pharmacy","responsible":"F A","pharmacyName":"Stoku A","address":"Rruga 1","phone":"1","licenseNumber":"T-A","licenseFile":"a.pdf"}'),
  ('30000000-0000-4000-8000-000000000002', 'stok-b@example.invalid', '{"account_type":"pharmacy","responsible":"F B","pharmacyName":"Stoku B","address":"Rruga 2","phone":"2","licenseNumber":"T-B","licenseFile":"b.pdf"}'),
  ('30000000-0000-4000-8000-000000000003', 'stok-p@example.invalid', '{"name":"Pacient Prove"}');
update public.pharmacies set verification = 'verified', location_confirmed = true, hours = '24 orë'
  where name in ('Stoku A', 'Stoku B');

insert into public.medicines (name, strength, form, rx)
  select 'Zzstok bar ' || lpad(i::text, 3, '0'), '1 mg', 'tableta', false from generate_series(1, 60) as i;
-- Added last, so that only the order of the search can bring them forward.
insert into public.medicines (name, strength, form, rx) values
  ('Zzstok', '1 mg', 'tableta', false), ('Zzstok i yni', '1 mg', 'tableta', false),
  ('Zzkerkuar', '1 mg', 'tableta', false), ('Zzrezervuar', '1 mg', 'tableta', false);

create temp table ids (key text primary key, id uuid) on commit drop;
insert into ids select 'a', id from public.pharmacies where name = 'Stoku A';
insert into ids select 'b', id from public.pharmacies where name = 'Stoku B';
insert into ids select m.name, m.id from public.medicines as m where m.name like 'Zz%';
grant select on ids to authenticated;

create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.names(p_stock jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(l.value->'medicine'->>'name' order by l.pos), '{}')
  from jsonb_array_elements(p_stock) with ordinality as l(value, pos)
$$;
grant execute on function pg_temp.id_of(text), pg_temp.names(jsonb) to authenticated;

set local role authenticated;

-- A new pharmacy has an empty list and nothing out of stock.
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.get_stock(pg_temp.id_of('a')) <> '[]' or public.get_stock(pg_temp.id_of('a'), '   ') <> '[]'
    or public.get_pharmacy_summary(pg_temp.id_of('a'))->>'outOfStock' <> '0' then
    raise exception 'a new pharmacy does not start with an empty stock list';
  end if;
end;
$$;

-- A patient's reservation makes a lock row; it must not add the medicine to the pharmacy's list.
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated"}';
do $$
begin
  if public.reserve(pg_temp.id_of('Zzrezervuar'), pg_temp.id_of('a'), 'self') is null then
    raise exception 'fixture: the reservation was not made';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare
  v_got jsonb;
begin
  if public.get_stock(pg_temp.id_of('a')) <> '[]' then
    raise exception 'a reservation added a medicine to the stock list';
  end if;

  -- The search finds a medicine the pharmacy never had, with zero boxes.
  v_got := public.get_stock(pg_temp.id_of('a'), 'zzstok i yni');
  if pg_temp.names(v_got) <> array['Zzstok i yni'] or v_got->0->>'qty' <> '0' or v_got->0->>'held' <> '0' then
    raise exception 'the search did not find a new medicine: %', v_got;
  end if;
  perform public.set_stock(pg_temp.id_of('a'), pg_temp.id_of('Zzstok i yni'), 4);
end;
$$;

do $$
declare
  v_got jsonb := public.get_stock(pg_temp.id_of('a'));
  v_names text[];
begin
  if pg_temp.names(v_got) <> array['Zzstok i yni'] or v_got->0->>'qty' <> '4' or v_got->0->>'updatedAt' is null
    or public.get_pharmacy_summary(pg_temp.id_of('a'))->>'outOfStock' <> '0' then
    raise exception 'an added medicine is not the only line: %', v_got;
  end if;

  -- 62 match: 50 come back, the exact name first, then the pharmacy's own, then the rest.
  v_names := pg_temp.names(public.get_stock(pg_temp.id_of('a'), 'ZZSTOK'));
  if cardinality(v_names) <> 50 or v_names[1:3] <> array['Zzstok', 'Zzstok i yni', 'Zzstok bar 001'] then
    raise exception 'search order or limit: % %', cardinality(v_names), v_names[1:3];
  end if;
  perform public.set_stock(pg_temp.id_of('a'), pg_temp.id_of('Zzstok i yni'), 0);
end;
$$;

-- A medicine that ran out stays in the list and is counted.
do $$
declare
  v_got jsonb := public.get_stock(pg_temp.id_of('a'));
begin
  if pg_temp.names(v_got) <> array['Zzstok i yni'] or v_got->0->>'qty' <> '0'
    or public.get_pharmacy_summary(pg_temp.id_of('a'))->>'outOfStock' <> '1' then
    raise exception 'a medicine that ran out left the list: %', v_got;
  end if;
end;
$$;

-- An open request aimed at pharmacy A shows there while it is open, and never at pharmacy B.
reset role;
insert into public.medicine_requests (id, medicine_id, patient_id, patient_name, status)
  values ('30000000-0000-4000-8000-0000000000aa', pg_temp.id_of('Zzkerkuar'),
    '30000000-0000-4000-8000-000000000003', 'Pacient P.', 'open');
insert into public.request_targets (request_id, pharmacy_id, distance_km)
  values ('30000000-0000-4000-8000-0000000000aa', pg_temp.id_of('a'), 1);
set local role authenticated;

do $$
declare
  v_got jsonb := public.get_stock(pg_temp.id_of('a'));
begin
  if pg_temp.names(v_got) <> array['Zzstok i yni', 'Zzkerkuar'] or v_got->1->>'demand' <> '1'
    or public.get_pharmacy_summary(pg_temp.id_of('a'))->>'outOfStock' <> '2' then
    raise exception 'a requested medicine is missing from the list: %', v_got;
  end if;
  -- Another pharmacy's stock stays closed, with and without words.
  if public.get_stock(pg_temp.id_of('b')) <> '[]' or public.get_stock(pg_temp.id_of('b'), 'zzstok') <> '[]'
    or public.get_pharmacy_summary(pg_temp.id_of('b')) is not null then
    raise exception 'a pharmacy read another pharmacy''s stock';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
begin
  if public.get_stock(pg_temp.id_of('b')) <> '[]' then raise exception 'pharmacy B sees pharmacy A''s list'; end if;
end;
$$;

reset role;
update public.medicine_requests set status = 'closed' where id = '30000000-0000-4000-8000-0000000000aa';
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if pg_temp.names(public.get_stock(pg_temp.id_of('a'))) <> array['Zzstok i yni'] then
    raise exception 'a closed request keeps its medicine in the list';
  end if;
  if has_function_privilege('authenticated', 'app_private.stock_list(uuid)', 'execute')
    or has_function_privilege('anon', 'public.get_stock(uuid,text)', 'execute')
    or has_function_privilege('anon', 'public.get_pharmacy_summary(uuid)', 'execute') then
    raise exception 'stock functions are open to the wrong role';
  end if;
end;
$$;

rollback;
