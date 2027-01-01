-- "Nuk e kemi" after "E kemi", and a new licence after a refusal. Run as the migration role; everything is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('75000000-0000-4000-8000-000000000001', 'ndr-admin@example.invalid', '{"name":"Admin Prove"}'),
  ('75000000-0000-4000-8000-000000000002', 'ndr-patient@example.invalid', '{"name":"Pacient Prove"}'),
  ('75000000-0000-4000-8000-000000000003', 'ndr-patient-b@example.invalid', '{"name":"Pacient Tjeter"}'),
  ('75000000-0000-4000-8000-000000000011', 'ndr-pharmacy@example.invalid',
    '{"account_type":"pharmacy","responsible":"Farmacist","pharmacyName":"Barnatorja Ndrysho","address":"Rruga 1","phone":"1","licenseNumber":"ND-1","licenseFile":"a.pdf"}'),
  ('75000000-0000-4000-8000-000000000012', 'ndr-doctor@example.invalid',
    '{"account_type":"doctor","name":"Dr. Ndrysho","specialty":"Kardiologji","clinic":"Klinika","address":"Rruga 2","phone":"2","licenseNumber":"ND-2","licenseFile":"b.pdf"}');
update public.profiles set role = 'admin' where id = '75000000-0000-4000-8000-000000000001';
-- Only the pharmacy of this test takes part, whatever the seed holds.
update public.pharmacies set verification = 'pending' where verification = 'verified';
update public.pharmacies set verification = 'verified', location_confirmed = true, hours = '24 orë'
  where owner_id = '75000000-0000-4000-8000-000000000011';

create temp table ids (key text primary key, id uuid) on commit drop;
insert into ids select 'ph', id from public.pharmacies where owner_id = '75000000-0000-4000-8000-000000000011';
insert into ids select 'doc', id from public.doctors where owner_id = '75000000-0000-4000-8000-000000000012';
insert into ids select 'med' || n, gen_random_uuid() from generate_series(1, 6) as n;
insert into public.medicines (id, name, strength, form, rx)
  select id, 'Bar ndrysho ' || key, '1 mg', 'tableta', false from ids where key like 'med%';
grant select, insert on ids to authenticated;

create function pg_temp.id_of(p_key text) returns uuid language sql stable as 'select id from ids where key = p_key';
create function pg_temp.act_as(p_user text) returns void language sql volatile as $$
  select set_config('request.jwt.claims', '{"sub":"75000000-0000-4000-8000-0000000000' || p_user || '","role":"authenticated"}', true)
$$;
create function pg_temp.answer(p_request text, p_answer text) returns text language sql volatile as $$
  select public.answer_request(pg_temp.id_of(p_request), pg_temp.id_of('ph'), p_answer::public.request_answer)
$$;
create function pg_temp.stock(p_med text) returns text language sql volatile as $$
  select line->>'qty' from jsonb_array_elements(public.get_stock(pg_temp.id_of('ph'))) as line
  where line->'medicine'->>'id' = pg_temp.id_of(p_med)::text
$$;
grant execute on function pg_temp.id_of(text), pg_temp.act_as(text), pg_temp.answer(text, text), pg_temp.stock(text) to authenticated;

set local role authenticated;

-- ---------- the answer ----------

select pg_temp.act_as('02');
insert into ids select 'req' || n, (public.broadcast_request(pg_temp.id_of('med' || n))->>'id')::uuid from generate_series(1, 5) as n;
select pg_temp.act_as('03');
insert into ids values ('other5', (public.broadcast_request(pg_temp.id_of('med5'))->>'id')::uuid);
insert into ids values ('other2', (public.broadcast_request(pg_temp.id_of('med2'))->>'id')::uuid);
insert into ids values ('req6', (public.broadcast_request(pg_temp.id_of('med6'))->>'id')::uuid);

-- Said by mistake: the box is gone again, the history has both changes, and it works a second time.
select pg_temp.act_as('11');
do $$
begin
  for i in 1..2 loop
    if pg_temp.answer('req1', 'has') is distinct from 'ok' then raise exception 'E kemi failed'; end if;
    if pg_temp.stock('med1') is distinct from '1' then raise exception 'E kemi did not put a box in stock'; end if;
    if pg_temp.answer('req1', 'no') is distinct from 'ok' then raise exception 'Nuk e kemi failed'; end if;
    if pg_temp.stock('med1') is distinct from '0' then raise exception 'the box of the answer is still in stock'; end if;
  end loop;
  if pg_temp.answer('req1', 'no') is distinct from 'ok' then raise exception 'repeating Nuk e kemi failed'; end if;
  if pg_temp.stock('med1') is distinct from '0' then
    raise exception 'a repeated Nuk e kemi changed the stock';
  end if;
  if (select count(*) from jsonb_array_elements(public.list_stock_history(pg_temp.id_of('ph'), pg_temp.id_of('med1'))) as h
      where h->>'reason' = 'request' and h->>'after' = '0' and h->>'by' = 'Përgjigje "Nuk e kemi" te një kërkesë') <> 2 then
    raise exception 'the corrections are not in the stock history';
  end if;
end;
$$;
select pg_temp.act_as('02');
do $$
begin
  if public.pharmacies_with_medicine(pg_temp.id_of('med1')) <> '[]'::jsonb then
    raise exception 'patients still see the box';
  end if;
end;
$$;

-- Held for a patient: the box is theirs, also when the next patient is told no.
select pg_temp.act_as('11');
select pg_temp.answer('req2', 'has');
select pg_temp.act_as('02');
insert into ids values ('held', (public.reserve(pg_temp.id_of('med2'), pg_temp.id_of('ph'), 'self')->>'id')::uuid);
select pg_temp.act_as('11');
do $$
begin
  if public.get_reservation(pg_temp.id_of('held'))->>'status' is distinct from 'confirmed' then
    raise exception 'the reservation after E kemi was not confirmed';
  end if;
  if pg_temp.answer('other2', 'has') is distinct from 'ok' or pg_temp.answer('other2', 'no') is distinct from 'ok' then
    raise exception 'the second answer failed';
  end if;
  if pg_temp.stock('med2') is distinct from '1' then
    raise exception 'Nuk e kemi took a box that is held for a patient';
  end if;
end;
$$;

-- Promised to one patient: a no to another leaves it, whether or not they had been told yes. The last no takes it back.
do $$
begin
  perform pg_temp.answer('req5', 'has');
  perform pg_temp.answer('other5', 'no');
  if pg_temp.stock('med5') is distinct from '1' then raise exception 'a no took the box promised to another patient'; end if;
  perform pg_temp.answer('other5', 'has');
  perform pg_temp.answer('req5', 'no');
  if pg_temp.stock('med5') is distinct from '1' then raise exception 'a corrected answer took the box promised to another patient'; end if;
  perform pg_temp.answer('other5', 'no');
  if pg_temp.stock('med5') is distinct from '0' then raise exception 'the last Nuk e kemi left the box'; end if;
end;
$$;

-- Reserved by somebody who had not asked: that waits for the pharmacy, and is refused and told why when the box goes.
select pg_temp.answer('req6', 'has');
select pg_temp.act_as('02');
insert into ids values ('waits', (public.reserve(pg_temp.id_of('med6'), pg_temp.id_of('ph'), 'self')->>'id')::uuid);
do $$
begin
  if public.get_reservation(pg_temp.id_of('waits'))->>'status' is distinct from 'pending' then
    raise exception 'the answer to one patient confirmed the reservation of another';
  end if;
end;
$$;
select pg_temp.act_as('11');
select pg_temp.answer('req6', 'no');
do $$
begin
  if pg_temp.stock('med6') is distinct from '0' then raise exception 'the box of the answer is still in stock'; end if;
end;
$$;
select pg_temp.act_as('02');
do $$
declare
  v_r jsonb := public.get_reservation(pg_temp.id_of('waits'));
begin
  if v_r->>'status' is distinct from 'rejected' or v_r->>'closedAt' is null then
    raise exception 'the reservation still waits for a box that is gone: %', v_r;
  end if;
  if (select count(*) from jsonb_array_elements(public.list_notifications('75000000-0000-4000-8000-000000000002')) as n
      where n->>'title' = 'Rezervimi u refuzua'
        and n->>'body' = 'Barnatorja Ndrysho nuk e ka më Bar ndrysho med6 1 mg. Provo një barnatore tjetër.') <> 1 then
    raise exception 'the patient was not told once why';
  end if;
end;
$$;
select pg_temp.act_as('11');

-- Changed by hand since, to another count and to the same one: the count stays.
do $$
begin
  perform pg_temp.answer('req3', 'has');
  perform public.set_stock(pg_temp.id_of('ph'), pg_temp.id_of('med3'), 6);
  perform pg_temp.answer('req3', 'no');
  if pg_temp.stock('med3') is distinct from '6' then raise exception 'Nuk e kemi changed a count entered by hand'; end if;
  perform pg_temp.answer('req4', 'has');
  perform public.set_stock(pg_temp.id_of('ph'), pg_temp.id_of('med4'), 1);
  perform pg_temp.answer('req4', 'no');
  if pg_temp.stock('med4') is distinct from '1' then raise exception 'Nuk e kemi took a box that was counted by hand'; end if;
end;
$$;

-- ---------- the licence ----------

select pg_temp.act_as('12');
do $$
begin
  insert into storage.objects (bucket_id, name) values
    ('licenses', '75000000-0000-4000-8000-000000000012/e-pare.pdf'), ('licenses', '75000000-0000-4000-8000-000000000012/e-dyte.pdf');
  if public.set_license_file('75000000-0000-4000-8000-000000000012/e-pare.pdf') is distinct from 'ok' then
    raise exception 'the first licence was not saved';
  end if;
end;
$$;
select pg_temp.act_as('01');
do $$
begin
  if public.reject_verification('doctor', pg_temp.id_of('doc'), 'Dokumenti nuk lexohet') is distinct from 'ok' then
    raise exception 'the refusal failed';
  end if;
end;
$$;

select pg_temp.act_as('12');
do $$
begin
  -- One single way: the file alone is only for a licence that still waits.
  if public.set_license_file('75000000-0000-4000-8000-000000000012/e-dyte.pdf') is distinct from 'not-allowed' then
    raise exception 'a refused licence went back without its number';
  end if;
  if public.resubmit_license('ND-3', '75000000-0000-4000-8000-000000000012/e-pare.pdf') is distinct from 'not-allowed' then
    raise exception 'the refused file was accepted again';
  end if;
  if public.resubmit_license('ND-3', '75000000-0000-4000-8000-000000000012/mungon.pdf') is distinct from 'not-allowed' then
    raise exception 'a file that was never uploaded was accepted';
  end if;
  if public.resubmit_license('ND-3', '75000000-0000-4000-8000-000000000012/e-dyte.pdf') is distinct from 'ok' then
    raise exception 'a refused doctor could not send a new licence';
  end if;
  -- While it waits the file can still be changed, as after registration.
  if public.set_license_file('75000000-0000-4000-8000-000000000012/e-dyte.pdf') is distinct from 'ok' then
    raise exception 'a waiting licence could not get its file';
  end if;
end;
$$;

-- The admin has it in the queue again, with the new file and without the old decision, with the new number, and sees why it was refused.
select pg_temp.act_as('01');
do $$
declare
  v_item jsonb := public.get_verification('doctor', pg_temp.id_of('doc'));
begin
  if v_item->>'status' is distinct from 'pending' or v_item->>'licenseNumber' is distinct from 'ND-3'
    or v_item->'refusedBefore'->>'reason' is distinct from 'Dokumenti nuk lexohet' or v_item ? 'decidedAt' or v_item ? 'note'
    or v_item->>'licenseFile' is distinct from '75000000-0000-4000-8000-000000000012/e-dyte.pdf' then
    raise exception 'the new licence is not waiting for the admin: %', v_item;
  end if;
end;
$$;

reset role;
do $$
begin
  if not exists (select 1 from public.notifications where recipient_id = '75000000-0000-4000-8000-000000000001'
      and body = 'Dr. Ndrysho e dërgoi përsëri licencën dhe pret verifikim.') then
    raise exception 'the admin was not told about the new licence';
  end if;
end;
$$;
update public.doctors set location_confirmed = true where id = pg_temp.id_of('doc');
set local role authenticated;
do $$
begin
  if public.approve_verification('doctor', pg_temp.id_of('doc'), true, true, public.license_file('doctor', pg_temp.id_of('doc'))) is distinct from 'ok' then
    raise exception 'the new licence could not be approved';
  end if;
  if public.suspend_provider('doctor', pg_temp.id_of('doc'), 'Licenca u tërhoq') is distinct from 'ok' then
    raise exception 'the suspension failed';
  end if;
end;
$$;

-- Not after a suspension, nor while approved: only the admin changes those.
select pg_temp.act_as('12');
do $$
begin
  if public.set_license_file('75000000-0000-4000-8000-000000000012/e-pare.pdf') is distinct from 'not-allowed'
    or public.resubmit_license('ND-3', '75000000-0000-4000-8000-000000000012/e-pare.pdf') is distinct from 'not-allowed' then
    raise exception 'a suspended doctor went back to the queue alone';
  end if;
  if has_function_privilege('anon', 'public.set_license_file(text)', 'execute')
    or has_function_privilege('anon', 'public.resubmit_license(text, text)', 'execute') then
    raise exception 'a guest can send a licence';
  end if;
end;
$$;

rollback;
