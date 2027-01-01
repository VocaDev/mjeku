-- The waiting list hears about an hour the patient gives up, and not about one the doctor cancels.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('71000000-0000-4000-8000-000000000001', 'pa-a@example.invalid', '{"account_type":"doctor","name":"Dr. Anulon Prit","specialty":"Mjeke familjare","clinic":"Klinika A","address":"Rruga 1","phone":"1","licenseNumber":"T-A","licenseFile":"a.pdf"}'),
  ('71000000-0000-4000-8000-000000000002', 'pa-p@example.invalid', '{"name":"Pacient Prove"}'),
  ('71000000-0000-4000-8000-000000000003', 'pa-q@example.invalid', '{"name":"Pacient Pret"}');
update public.doctors set verification = 'verified', location_confirmed = true, slot_minutes = 30 where name = 'Dr. Anulon Prit';
insert into public.doctor_hours (doctor_id, weekday, from_minute, to_minute)
  select d.id, w, 540, 960 from public.doctors as d, generate_series(0, 6) as w where d.name = 'Dr. Anulon Prit'
  on conflict (doctor_id, weekday) do update set from_minute = 540, to_minute = 960;

do $$
declare
  v_doc uuid := (select id from public.doctors where name = 'Dr. Anulon Prit');
  v_slots bigint[];
  v_first uuid;
  v_second uuid;
begin
  select array_agg(app_private.ms(s.slot_start) order by s.slot_start) into v_slots
    from app_private.free_slots(v_doc, (clock_timestamp() at time zone 'Europe/Belgrade')::date + 2, clock_timestamp()) as s;

  perform set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
  v_first := (public.book_appointment(v_doc, v_slots[1], '')->'appointment'->>'id')::uuid;
  v_second := (public.book_appointment(v_doc, v_slots[2], '')->'appointment'->>'id')::uuid;
  if v_first is null or v_second is null then raise exception 'fixture: not booked'; end if;
  perform set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
  if public.join_waitlist(v_doc) <> 'ok' then raise exception 'fixture: not on the list'; end if;

  perform set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  if public.cancel_appointment_by_doctor(v_first, 'Jam në trajnim') <> 'ok' then raise exception 'fixture: the doctor could not cancel'; end if;
  if exists (select 1 from public.notifications where title = 'U lirua një orë' and recipient_id = '71000000-0000-4000-8000-000000000003') then
    raise exception 'an hour the doctor cancelled was offered to the waiting list';
  end if;

  perform set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
  if public.cancel_appointment(v_second) <> 'ok' then raise exception 'fixture: the patient could not cancel'; end if;
  if (select count(*) from public.notifications where title = 'U lirua një orë' and recipient_id = '71000000-0000-4000-8000-000000000003') <> 1 then
    raise exception 'an hour the patient gave up was not announced';
  end if;
end;
$$;

rollback;
