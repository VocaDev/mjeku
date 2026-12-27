-- Push notifications. Every row of public.notifications also goes to the recipient's phones through Expo Push.
--   1. Cron runs app_private.dispatch_push(): one delivery row per notification and phone, then one call to the
--      Edge Function `send-push` when something is due.
--   2. The function claims deliveries, sends them to Expo and records each result. Fifteen minutes later it reads
--      Expo's receipts, which say whether Apple or Google accepted the message.
-- Nothing is sent until the two Vault secrets in docs/BACKEND.md exist, so local and demo databases stay silent.
create extension if not exists pg_net;

-- Outside the API schemas: only the functions below read or write it.
create table app_private.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  device_id uuid not null references public.push_devices(id) on delete cascade,
  -- The account the push is meant for. A phone can sign in to another account before the push leaves.
  profile_id uuid not null references public.profiles(id) on delete cascade,
  -- queued → sending → sent (Expo has it) → accepted (Apple or Google has it). skipped: no longer worth sending.
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'sent', 'accepted', 'skipped', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  -- The next time this row needs work: send (queued), take over from a worker that died (sending), read the receipt (sent).
  due_at timestamptz default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  ticket_id text,
  error text,
  created_at timestamptz not null default now(),
  unique (notification_id, device_id)
);
create index push_deliveries_due_idx on app_private.push_deliveries (due_at) where due_at is not null;
create index push_deliveries_device_idx on app_private.push_deliveries (device_id);
create index push_deliveries_profile_idx on app_private.push_deliveries (profile_id);
create index push_deliveries_created_idx on app_private.push_deliveries (created_at);
alter table app_private.push_deliveries enable row level security;
revoke all on app_private.push_deliveries from public, anon, authenticated, service_role;

-- How long a push is still useful. A reservation and a request live about two hours, a pickup reminder thirty minutes.
-- A released appointment slot goes to whoever books it first, so that news is old after two hours as well.
create function app_private.push_lifetime(p_kind public.notification_kind, p_dedupe text) returns interval
language sql immutable set search_path = '' as $$
  select case
    when p_dedupe like 'pickup-reminder:%' then interval '30 minutes'
    when p_kind in ('reservation', 'request') or p_dedupe like 'slot-released:%' then interval '2 hours'
    else interval '24 hours'
  end
$$;

-- Keep in step with app_private.receives: the account of a patient or admin, or the owner of the provider profile.
create function app_private.push_account(p_recipient uuid) returns uuid
language sql stable set search_path = '' as $$
  select p.id from public.profiles as p where p.id = p_recipient and p.role in ('patient', 'admin')
  union all
  select ph.owner_id from public.pharmacies as ph join public.profiles as p on p.id = ph.owner_id and p.role = 'pharmacy'
    where ph.id = p_recipient and ph.retired_at is null
  union all
  select d.owner_id from public.doctors as d join public.profiles as p on p.id = d.owner_id and p.role = 'doctor'
    where d.id = p_recipient and d.retired_at is null
  limit 1
$$;

-- pushed_at means "handed to the push queue". Notifications older than an hour are left alone: turning push on must not
-- replay the past. A notification that was already read in the app needs no push.
create function app_private.queue_pushes() returns integer
language plpgsql volatile set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_count integer;
begin
  with fresh as (
    select n.id from public.notifications as n
    where n.pushed_at is null and n.created_at > v_now - interval '1 hour'
    order by n.created_at limit 500 for update skip locked
  ), marked as (
    update public.notifications as n set pushed_at = v_now from fresh where n.id = fresh.id
    returning n.id, n.recipient_id, n.read_at
  )
  insert into app_private.push_deliveries (notification_id, device_id, profile_id, due_at)
  select m.id, d.id, d.profile_id, v_now from marked as m
    join public.push_devices as d on d.profile_id = app_private.push_account(m.recipient_id)
  where m.read_at is null and d.platform in ('ios', 'android')
    and d.token ~ '^(ExponentPushToken|ExpoPushToken)\[[^][]+\]$'
  on conflict (notification_id, device_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Returns the pg_net request id, or null when push is not configured or nothing is due.
create function app_private.dispatch_push() returns bigint
language plpgsql volatile set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  select s.decrypted_secret into v_url from vault.decrypted_secrets as s where s.name = 'mjeku_push_url';
  select s.decrypted_secret into v_secret from vault.decrypted_secrets as s where s.name = 'mjeku_push_secret';
  if coalesce(v_url, '') = '' or coalesce(v_secret, '') = '' then return null; end if;

  perform app_private.queue_pushes();
  if not exists (select 1 from app_private.push_deliveries as q where q.due_at <= clock_timestamp()) then
    return null;
  end if;
  -- pg_net keeps the headers in a queue table, so this secret only wakes the function and opens nothing else.
  return net.http_post(
    url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 30000
  );
end;
$$;

-- The three functions below are the Edge Function's only access to the queue (service_role, see the grants).
-- A claim is a two-minute lease: if the worker dies, the delivery is sent again. At most five attempts.
create function public.claim_pushes(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_result jsonb;
begin
  with due as (
    select q.id, n.title, n.route, n.id as notification_id, d.token,
      n.created_at + app_private.push_lifetime(n.kind, n.dedupe_key) as ends_at,
      case
        when d.profile_id <> q.profile_id then 'device-moved'
        when n.read_at is not null then 'read'
        when n.created_at + app_private.push_lifetime(n.kind, n.dedupe_key) <= v_now then 'too-late'
        when q.attempts >= 5 then 'no-answer'
      end as stop
    from app_private.push_deliveries as q
      join public.notifications as n on n.id = q.notification_id
      join public.push_devices as d on d.id = q.device_id
    where q.status in ('queued', 'sending') and q.due_at <= v_now
    order by q.due_at, q.id limit least(greatest(coalesce(p_limit, 100), 1), 100)
    for update of q skip locked
  ), changed as (
    update app_private.push_deliveries as q set
      status = case when due.stop is null then 'sending' when due.stop = 'no-answer' then 'failed' else 'skipped' end,
      attempts = q.attempts + case when due.stop is null then 1 else 0 end,
      claimed_at = case when due.stop is null then v_now else q.claimed_at end,
      due_at = case when due.stop is null then v_now + interval '2 minutes' end,
      error = due.stop
    from due where q.id = due.id
    returning q.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', due.id, 'to', due.token, 'title', due.title, 'route', due.route,
      'notificationId', due.notification_id,
      'ttl', greatest(1, floor(extract(epoch from due.ends_at - v_now)))::integer)), '[]'::jsonb)
    into v_result from due join changed on changed.id = due.id where due.stop is null;
  return v_result;
end;
$$;

-- Expo keeps receipts for a day. One that has not arrived yet is asked for again in thirty minutes.
create function public.claim_push_receipts(p_limit integer default 1000) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_result jsonb;
begin
  with due as (
    select q.id, q.sent_at > v_now - interval '24 hours' as alive from app_private.push_deliveries as q
    where q.status = 'sent' and q.due_at <= v_now
    order by q.due_at, q.id limit least(greatest(coalesce(p_limit, 1000), 1), 1000) for update skip locked
  ), changed as (
    update app_private.push_deliveries as q set
      due_at = case when due.alive then v_now + interval '30 minutes' end,
      error = case when due.alive then q.error else 'no-receipt' end
    from due where q.id = due.id
    returning q.id, q.ticket_id, due.alive
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'ticket', c.ticket_id)), '[]'::jsonb)
    into v_result from changed as c where c.alive;
  return v_result;
end;
$$;

-- p_results: [{ id, outcome, ticket?, error? }], outcome one of sent, accepted, retry, unregistered, failed.
-- Late or repeated answers are ignored: each outcome applies only to a row that is still waiting for it.
create function public.record_push_results(p_results jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_r record;
  v_q app_private.push_deliveries;
  v_count integer := 0;
begin
  for v_r in
    select r.id, r.outcome, left(r.ticket, 200) as ticket, left(r.error, 200) as error
    from jsonb_to_recordset(p_results) as r(id uuid, outcome text, ticket text, error text) order by r.id
  loop
    if v_r.outcome is null or v_r.outcome not in ('sent', 'accepted', 'retry', 'unregistered', 'failed') then
      raise exception using errcode = '22023', message = 'invalid push outcome';
    end if;
    select * into v_q from app_private.push_deliveries as q where q.id = v_r.id for update;
    if not found or v_q.status not in ('sending', 'sent')
      or (v_r.outcome = 'sent' and v_q.status <> 'sending') or (v_r.outcome = 'accepted' and v_q.status <> 'sent') then
      continue;
    end if;
    v_count := v_count + 1;

    if v_r.outcome = 'sent' then
      update app_private.push_deliveries as q set status = 'sent', ticket_id = v_r.ticket, sent_at = v_now,
        due_at = case when v_r.ticket is not null then v_now + interval '15 minutes' end, error = null where q.id = v_q.id;
    elsif v_r.outcome = 'accepted' then
      update app_private.push_deliveries as q set status = 'accepted', due_at = null, error = null where q.id = v_q.id;
    elsif v_r.outcome = 'retry' and v_q.attempts < 5 then
      -- 30 s, 1 min, 2 min, 4 min, plus up to a quarter so that retries do not arrive together.
      update app_private.push_deliveries as q set status = 'queued', error = v_r.error,
        due_at = v_now + interval '30 seconds' * power(2, v_q.attempts - 1) * (1 + random() / 4) where q.id = v_q.id;
    else
      update app_private.push_deliveries as q set status = 'failed', due_at = null,
        error = coalesce(v_r.error, v_r.outcome) where q.id = v_q.id;
      -- The app was removed from this phone. A token that registered again after the send stays.
      if v_r.outcome = 'unregistered' then
        delete from public.push_devices as d where d.id = v_q.device_id and d.updated_at <= v_q.claimed_at;
      end if;
    end if;
  end loop;
  return v_count;
end;
$$;

-- Deliveries are kept for thirty days, the log of the frequent job for two.
create function app_private.clean_push_history() returns void
language plpgsql volatile set search_path = '' as $$
begin
  delete from app_private.push_deliveries as q where q.created_at < clock_timestamp() - interval '30 days';
  delete from cron.job_run_details as r where r.end_time < clock_timestamp() - interval '2 days'
    and r.jobid in (select j.jobid from cron.job as j where j.jobname = 'mjeku-send-push');
end;
$$;

revoke all on function app_private.push_lifetime(public.notification_kind, text), app_private.push_account(uuid),
  app_private.queue_pushes(), app_private.dispatch_push(), app_private.clean_push_history(),
  public.claim_pushes(integer), public.claim_push_receipts(integer), public.record_push_results(jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_pushes(integer), public.claim_push_receipts(integer),
  public.record_push_results(jsonb) to service_role;

select cron.schedule('mjeku-send-push', '15 seconds', 'select app_private.dispatch_push()');
select cron.schedule('mjeku-clean-push-history', '17 3 * * *', 'select app_private.clean_push_history()');
