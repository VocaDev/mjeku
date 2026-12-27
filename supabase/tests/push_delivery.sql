-- Push delivery: who gets a push, when it is not worth sending, and what each answer from Expo does.
-- Run on a local or staging Mjeku database as the migration role. Everything is rolled back.
-- A statement does not see what a function it calls has just written, so effects are checked in the next statement.
begin;

-- Nothing that is already in this database may take part in the checks below.
update public.notifications set pushed_at = now() where pushed_at is null;
delete from app_private.push_deliveries;

insert into auth.users (id, email) values
  ('20000000-0000-4000-8000-000000000001', 'mjeku-push-patient@example.invalid'),
  ('20000000-0000-4000-8000-000000000002', 'mjeku-push-pharmacy@example.invalid'),
  ('20000000-0000-4000-8000-000000000003', 'mjeku-push-other@example.invalid');
update public.profiles set role = 'pharmacy' where id = '20000000-0000-4000-8000-000000000002';
insert into public.pharmacies (id, owner_id, name, address, phone, verification)
values ('20000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-000000000002', 'Push Barnatorja', 'Rruga 1', '', 'verified');

insert into public.push_devices (id, profile_id, token, platform, updated_at) values
  ('20000000-0000-4000-8000-0000000000d1', '20000000-0000-4000-8000-000000000001', 'ExponentPushToken[patient-a]', 'ios', now() - interval '1 day'),
  ('20000000-0000-4000-8000-0000000000d2', '20000000-0000-4000-8000-000000000001', 'ExpoPushToken[patient-b]', 'android', now() - interval '1 day'),
  ('20000000-0000-4000-8000-0000000000d3', '20000000-0000-4000-8000-000000000001', 'not-an-expo-token', 'android', now() - interval '1 day'),
  ('20000000-0000-4000-8000-0000000000d4', '20000000-0000-4000-8000-000000000001', 'ExponentPushToken[web]', 'web', now() - interval '1 day'),
  ('20000000-0000-4000-8000-0000000000d5', '20000000-0000-4000-8000-000000000002', 'ExponentPushToken[pharmacy]', 'ios', now() - interval '1 day');

-- 1. Only the Edge Function reaches the queue.
do $$
declare v_role text; v_function text;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_function in array array['public.claim_pushes(integer)', 'public.claim_push_receipts(integer)',
        'public.record_push_results(jsonb)', 'app_private.queue_pushes()', 'app_private.dispatch_push()',
        'app_private.push_account(uuid)', 'app_private.clean_push_history()'] loop
      if has_function_privilege(v_role, v_function, 'execute') then
        raise exception '% can run %', v_role, v_function;
      end if;
    end loop;
    if has_table_privilege(v_role, 'app_private.push_deliveries', 'select,insert,update,delete') then
      raise exception '% can use the push queue', v_role;
    end if;
  end loop;
  if not has_function_privilege('service_role', 'public.claim_pushes(integer)', 'execute')
    or not has_function_privilege('service_role', 'public.claim_push_receipts(integer)', 'execute')
    or not has_function_privilege('service_role', 'public.record_push_results(jsonb)', 'execute') then
    raise exception 'the Edge Function cannot use the push queue';
  end if;
end;
$$;

-- 2. One delivery per phone, to the account behind the recipient. Read and old notifications are left out.
insert into public.notifications (id, recipient_id, kind, title, body, route, read_at, created_at) values
  ('20000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-000000000001', 'reservation', 'Rezervimi u konfirmua', 'Kodi 4821', '/patient/mine', null, now()),
  ('20000000-0000-4000-8000-0000000000b2', '20000000-0000-4000-8000-0000000000a1', 'reservation', 'Rezervim i ri', 'Arta kërkon Paracetamol', '/pharmacy/reservations', null, now()),
  ('20000000-0000-4000-8000-0000000000b3', '20000000-0000-4000-8000-000000000001', 'info', 'E lexuar', 'x', null, now(), now()),
  ('20000000-0000-4000-8000-0000000000b4', '20000000-0000-4000-8000-000000000001', 'info', 'E vjetër', 'x', null, null, now() - interval '2 hours'),
  ('20000000-0000-4000-8000-0000000000b5', '20000000-0000-4000-8000-000000000002', 'info', 'Id e gabuar', 'x', null, null, now());
do $$
declare v_batch jsonb;
begin
  if app_private.queue_pushes() <> 3 or app_private.queue_pushes() <> 0 then
    raise exception 'a notification was not queued exactly once per phone';
  end if;
  if exists (select 1 from app_private.push_deliveries as q where q.notification_id in (
      '20000000-0000-4000-8000-0000000000b3', '20000000-0000-4000-8000-0000000000b4', '20000000-0000-4000-8000-0000000000b5')) then
    raise exception 'a read, old or foreign notification was queued';
  end if;

  v_batch := public.claim_pushes();
  if jsonb_array_length(v_batch) <> 3
    or (select array_agg(x->>'to' order by (x->>'to') collate "C") from jsonb_array_elements(v_batch) as x)
      is distinct from array['ExpoPushToken[patient-b]', 'ExponentPushToken[patient-a]', 'ExponentPushToken[pharmacy]'] then
    raise exception 'wrong phones: %', v_batch;
  end if;
  if v_batch::text like '%4821%' or v_batch::text like '%Paracetamol%' or v_batch::text like '%Arta%' then
    raise exception 'a push carries the pickup code, the medicine or the patient';
  end if;
  if exists (select 1 from jsonb_array_elements(v_batch) as x where (x->>'ttl')::integer not between 7000 and 7200) then
    raise exception 'a reservation push does not live for two hours';
  end if;
  if public.claim_pushes() <> '[]'::jsonb then raise exception 'a delivery was claimed twice'; end if;
end;
$$;

-- 3. Sent, then a receipt after 15 minutes; a phone without the app loses its token; a retry waits.
do $$
declare
  v_a uuid := (select q.id from app_private.push_deliveries as q where q.device_id = '20000000-0000-4000-8000-0000000000d1');
  v_b uuid := (select q.id from app_private.push_deliveries as q where q.device_id = '20000000-0000-4000-8000-0000000000d2');
  v_c uuid := (select q.id from app_private.push_deliveries as q where q.device_id = '20000000-0000-4000-8000-0000000000d5');
  v_q app_private.push_deliveries;
  v_i integer;
begin
  if public.record_push_results(jsonb_build_array(
      jsonb_build_object('id', v_a, 'outcome', 'sent', 'ticket', 'ticket-a'),
      jsonb_build_object('id', v_b, 'outcome', 'unregistered', 'error', 'DeviceNotRegistered'),
      jsonb_build_object('id', v_c, 'outcome', 'retry', 'error', 'TOO_MANY_REQUESTS'))) <> 3 then
    raise exception 'results were not recorded';
  end if;
  if exists (select 1 from public.push_devices as d where d.id = '20000000-0000-4000-8000-0000000000d2') then
    raise exception 'the token of an uninstalled app was kept';
  end if;
  select * into v_q from app_private.push_deliveries as q where q.id = v_c;
  if v_q.status <> 'queued' or v_q.due_at not between clock_timestamp() + interval '25 seconds' and clock_timestamp() + interval '40 seconds' then
    raise exception 'the first retry does not wait about 30 seconds: %', v_q;
  end if;

  -- The worker asks for the receipt only when it is due.
  if public.claim_push_receipts() <> '[]'::jsonb then raise exception 'a receipt was read too early'; end if;
  update app_private.push_deliveries set due_at = now() - interval '1 second' where id = v_a;
  if public.claim_push_receipts() <> jsonb_build_array(jsonb_build_object('id', v_a, 'ticket', 'ticket-a')) then
    raise exception 'the due receipt was not returned';
  end if;
  perform public.record_push_results(jsonb_build_array(jsonb_build_object('id', v_a, 'outcome', 'accepted')));
  -- A late or repeated answer changes nothing.
  if public.record_push_results(jsonb_build_array(jsonb_build_object('id', v_a, 'outcome', 'retry'))) <> 0 then
    raise exception 'a late answer was recorded';
  end if;
  if (select q.status from app_private.push_deliveries as q where q.id = v_a) <> 'accepted' then
    raise exception 'a finished delivery was changed';
  end if;

  -- The fifth failed attempt is the last one.
  for v_i in 2..5 loop
    update app_private.push_deliveries set due_at = now() - interval '1 second' where id = v_c;
    if jsonb_array_length(public.claim_pushes()) <> 1 then raise exception 'attempt % was not made', v_i; end if;
    perform public.record_push_results(jsonb_build_array(jsonb_build_object('id', v_c, 'outcome', 'retry', 'error', 'HTTP 503')));
  end loop;
  select * into v_q from app_private.push_deliveries as q where q.id = v_c;
  if v_q.status <> 'failed' or v_q.due_at is not null or v_q.attempts <> 5 or v_q.error <> 'HTTP 503' then
    raise exception 'attempts do not stop after five: %', v_q;
  end if;

  begin
    perform public.record_push_results(jsonb_build_array(jsonb_build_object('id', v_a, 'outcome', 'invented')));
    raise exception 'an unknown outcome was accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

-- 4. No longer worth sending: the phone changed account, the notification was read, or its time has passed.
--    A worker that died gives the delivery back after its lease.
delete from app_private.push_deliveries;
update public.notifications set pushed_at = now() where pushed_at is null;
insert into public.push_devices (id, profile_id, token, platform)
values ('20000000-0000-4000-8000-0000000000d6', '20000000-0000-4000-8000-000000000001', 'ExponentPushToken[shared]', 'android');
insert into public.notifications (id, recipient_id, kind, title, body, dedupe_key) values
  ('20000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-000000000001', 'info', 'Kujtesë për rezervimin', 'x', 'pickup-reminder:push-test'),
  ('20000000-0000-4000-8000-0000000000c2', '20000000-0000-4000-8000-000000000001', 'request', 'E kemi!', 'x', null),
  ('20000000-0000-4000-8000-0000000000c3', '20000000-0000-4000-8000-000000000001', 'appointment', 'Termini u caktua', 'x', null);
do $$
declare v_shared constant uuid := '20000000-0000-4000-8000-0000000000d6';
begin
  if app_private.queue_pushes() <> 6 then raise exception 'expected three notifications on two phones'; end if;
  update public.push_devices set profile_id = '20000000-0000-4000-8000-000000000003' where id = v_shared;
  update public.notifications set created_at = now() - interval '31 minutes' where id = '20000000-0000-4000-8000-0000000000c1';
  update public.notifications set read_at = now() where id = '20000000-0000-4000-8000-0000000000c2';

  if (select array_agg(x->>'title') from jsonb_array_elements(public.claim_pushes()) as x) is distinct from array['Termini u caktua'] then
    raise exception 'a push that is no longer useful was sent';
  end if;
  if (select count(*) from app_private.push_deliveries as q where q.device_id = v_shared
        and q.status = 'skipped' and q.error = 'device-moved' and q.due_at is null) <> 3
    or (select array_agg(q.error order by q.error) from app_private.push_deliveries as q
        where q.device_id <> v_shared and q.status = 'skipped') is distinct from array['read', 'too-late'] then
    raise exception 'skipped deliveries do not say why';
  end if;

  update app_private.push_deliveries set due_at = now() - interval '1 second' where status = 'sending';
  if jsonb_array_length(public.claim_pushes()) <> 1 then raise exception 'a dead worker kept its delivery'; end if;
  update app_private.push_deliveries set due_at = now() - interval '1 second', attempts = 5 where status = 'sending';
  if public.claim_pushes() <> '[]'::jsonb then raise exception 'a sixth attempt was made'; end if;
  if not exists (select 1 from app_private.push_deliveries as q where q.status = 'failed' and q.error = 'no-answer') then
    raise exception 'a delivery that always kills its worker never stops';
  end if;
end;
$$;

do $$
begin
  if app_private.push_lifetime('appointment', 'slot-released:a:1:b') is distinct from interval '2 hours'
    or app_private.push_lifetime('reservation', 'pickup-reminder:a') is distinct from interval '30 minutes'
    or app_private.push_lifetime('request', null) is distinct from interval '2 hours'
    or app_private.push_lifetime('appointment', null) is distinct from interval '24 hours' then
    raise exception 'a push has the wrong lifetime';
  end if;
end;
$$;

-- 5. A token that registered again after the send stays, also when Expo reports the old installation as gone.
delete from app_private.push_deliveries;
insert into public.notifications (recipient_id, kind, title, body)
values ('20000000-0000-4000-8000-000000000001', 'info', 'Njoftim', 'x');
do $$
declare v_id uuid;
begin
  perform app_private.queue_pushes();
  select (x->>'id')::uuid into v_id from jsonb_array_elements(public.claim_pushes()) as x;
  update public.push_devices set updated_at = clock_timestamp() where id = '20000000-0000-4000-8000-0000000000d1';
  perform public.record_push_results(jsonb_build_array(jsonb_build_object('id', v_id, 'outcome', 'unregistered')));
  if not exists (select 1 from public.push_devices as d where d.id = '20000000-0000-4000-8000-0000000000d1') then
    raise exception 'a token that registered again was deleted';
  end if;
end;
$$;

-- 6. Without the two Vault secrets nothing leaves the database. With them, one call per run, and only when needed.
delete from app_private.push_deliveries;
delete from vault.secrets where name in ('mjeku_push_url', 'mjeku_push_secret');
insert into public.notifications (id, recipient_id, kind, title, body)
values ('20000000-0000-4000-8000-0000000000c9', '20000000-0000-4000-8000-000000000001', 'info', 'Njoftim', 'x');
do $$
begin
  if app_private.dispatch_push() is not null then raise exception 'push called out without its configuration'; end if;
  if exists (select 1 from app_private.push_deliveries)
    or (select n.pushed_at from public.notifications as n where n.id = '20000000-0000-4000-8000-0000000000c9') is not null then
    raise exception 'push ran without its configuration';
  end if;
  perform vault.create_secret('http://127.0.0.1:9/send-push', 'mjeku_push_url');
  perform vault.create_secret('test-secret', 'mjeku_push_secret');
  if app_private.dispatch_push() is null then raise exception 'the Edge Function was not called'; end if;
  perform public.claim_pushes();
  if app_private.dispatch_push() is not null then raise exception 'the Edge Function was called for nothing'; end if;
  if (select count(*) from cron.job as j where j.jobname in ('mjeku-send-push', 'mjeku-clean-push-history')) <> 2 then
    raise exception 'the push jobs are not scheduled';
  end if;
end;
$$;

-- 7. Deleting the account removes its deliveries too.
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  if public.delete_my_account() is distinct from 'ok' then raise exception 'patient deletion failed'; end if;
end;
$$;
reset role;
do $$
begin
  if exists (select 1 from app_private.push_deliveries as q where q.profile_id = '20000000-0000-4000-8000-000000000001') then
    raise exception 'push deliveries survived their account';
  end if;
end;
$$;

rollback;
