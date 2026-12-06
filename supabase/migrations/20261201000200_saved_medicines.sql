-- "Të ruajturat": the medicines a patient saves (the ones they buy every month).
-- `notify` is the per-medicine switch "Më njofto kur ka në stok"; the account-level setting and the trigger that
-- acts on it are in 20261201000300_stock_alerts.sql.
create table public.saved_medicines (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  notify boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (profile_id, medicine_id)
);
-- The stock trigger looks up who wants a message about one medicine.
create index saved_medicines_notify_idx on public.saved_medicines (medicine_id) where notify;

alter table public.saved_medicines enable row level security;
create policy saved_medicines_own on public.saved_medicines for select to authenticated
  using (profile_id = (select auth.uid()));
grant select (profile_id, medicine_id, notify, created_at) on public.saved_medicines to authenticated;

create function public.list_saved_medicines() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('medId', s.medicine_id, 'notify', s.notify,
    'savedAt', floor(extract(epoch from s.created_at) * 1000)::bigint)
    order by s.created_at desc, s.medicine_id), '[]'::jsonb)
  from public.saved_medicines as s
$$;

create function public.set_saved_medicine(p_medicine_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor(true);
begin
  if p_medicine_id is null or p_on is null or v_actor.role <> 'patient' then return 'not-allowed'; end if;
  if p_on then
    perform 1 from public.medicines as m where m.id = p_medicine_id for key share;
    if not found then return 'not-allowed'; end if;
    if not exists (select 1 from public.saved_medicines as s
        where s.profile_id = v_actor.id and s.medicine_id = p_medicine_id)
      and (select count(*) from public.saved_medicines as s where s.profile_id = v_actor.id) >= 50 then
      raise exception using errcode = 'P0001', message = 'limit-reached';
    end if;
    insert into public.saved_medicines (profile_id, medicine_id) values (v_actor.id, p_medicine_id)
      on conflict (profile_id, medicine_id) do nothing;
  else
    delete from public.saved_medicines as s where s.profile_id = v_actor.id and s.medicine_id = p_medicine_id;
  end if;
  return 'ok';
end;
$$;

create function public.set_saved_notify(p_medicine_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles := app_private.actor();
begin
  if p_medicine_id is null or p_on is null or v_actor.role <> 'patient' then return 'not-allowed'; end if;
  update public.saved_medicines as s set notify = p_on
    where s.profile_id = v_actor.id and s.medicine_id = p_medicine_id;
  return case when found then 'ok' else 'not-allowed' end;
end;
$$;

revoke all on function public.list_saved_medicines(), public.set_saved_medicine(uuid, boolean),
  public.set_saved_notify(uuid, boolean) from public, anon;
grant execute on function public.list_saved_medicines(), public.set_saved_medicine(uuid, boolean),
  public.set_saved_notify(uuid, boolean) to authenticated;
