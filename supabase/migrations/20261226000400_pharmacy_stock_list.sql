-- The pharmacy's stock is its own list, not the whole catalogue (thousands of medicines after the official import).

-- A medicine is in the pharmacy's stock list when the pharmacy has reported it (also when it has run out),
-- or when patients are asking this pharmacy for it now. A row with updated_at null is only a lock row
-- that a patient's reservation made, so it does not count.
create function app_private.stock_list(p_pharmacy_id uuid) returns table (medicine_id uuid)
language sql stable set search_path = '' as $$
  select s.medicine_id from public.pharmacy_stock as s
    where s.pharmacy_id = p_pharmacy_id and (s.updated_at is not null or s.qty > 0)
  union
  select r.medicine_id from public.medicine_requests as r
    join public.request_targets as t on t.request_id = r.id
    where t.pharmacy_id = p_pharmacy_id and r.status = 'open'
$$;
revoke all on function app_private.stock_list(uuid) from public, anon, authenticated;

-- Without words: the pharmacy's stock list. With words: at most 50 medicines of the whole catalogue, so that
-- a new one can be found and added. The exact name comes first, then the pharmacy's own medicines.
create or replace function public.get_stock(p_pharmacy_id uuid, p_query text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_words text := coalesce(app_private.fold(app_private.clean(left(p_query, 160), 160, false)), '');
  v_ids uuid[];
begin
  if not coalesce(app_private.owns_pharmacy(p_pharmacy_id), false) then return '[]'::jsonb; end if;

  if v_words = '' then
    select array_agg(l.medicine_id order by m.catalogue_order) into v_ids
      from app_private.stock_list(p_pharmacy_id) as l join public.medicines as m on m.id = l.medicine_id;
  else
    select array_agg(f.id order by f.pos) into v_ids from (
      select m.id, row_number() over (order by app_private.fold(m.name) = v_words desc, l.medicine_id is not null desc,
        starts_with(app_private.fold(m.name), v_words) desc, m.catalogue_order) as pos
      from public.medicines as m
      left join app_private.stock_list(p_pharmacy_id) as l on l.medicine_id = m.id
      where app_private.matches(m, v_words)
      order by pos limit 50
    ) as f;
  end if;

  return (
    -- Demand is intentionally limited to requests targeted to this pharmacy.
    select coalesce(jsonb_agg(jsonb_build_object('medicine', app_private.medicine_json(m),
      'qty', coalesce(s.qty, 0), 'held', app_private.held(p_pharmacy_id, m.id, statement_timestamp()),
      'updatedAt', app_private.ms(s.updated_at), 'demand', (
        select count(*) from public.medicine_requests as r
        join public.request_targets as t on t.request_id = r.id
        where r.medicine_id = m.id and r.status = 'open' and t.pharmacy_id = p_pharmacy_id
      )) order by w.pos), '[]'::jsonb)
    from unnest(v_ids) with ordinality as w(id, pos)
    join public.medicines as m on m.id = w.id
    left join public.pharmacy_stock as s on s.pharmacy_id = p_pharmacy_id and s.medicine_id = m.id
  );
end;
$$;

-- "Pa stok" counts the medicines of the stock list, the same ones the screen shows.
create or replace function public.get_pharmacy_summary(p_pharmacy_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'newRequests', (select count(*) from public.request_targets as t
      join public.medicine_requests as r on r.id = t.request_id
      where t.pharmacy_id = p_pharmacy_id and t.answer is null and r.status = 'open'
        and app_private.owns_pharmacy(p_pharmacy_id, true)),
    'toConfirm', (select count(*) from public.reservations as r
      where r.pharmacy_id = p_pharmacy_id and r.status = 'pending'),
    'outOfStock', (select count(*) from app_private.stock_list(p_pharmacy_id) as l
      left join public.pharmacy_stock as s on s.pharmacy_id = p_pharmacy_id and s.medicine_id = l.medicine_id
      where coalesce(s.qty, 0) = 0))
  where app_private.owns_pharmacy(p_pharmacy_id)
$$;
