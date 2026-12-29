-- "Mos deshe Paracetamol?": the names closest to a search that found nothing, because of a typo. The app asks only then.
-- pg_trgm is one of the extensions that come with Supabase.
create extension if not exists pg_trgm with schema extensions;

-- At most three names or substances, the closest first, then the more common one. The demo does the same in
-- src/data/suggest.ts: 0.35 is the same number there. "Paracetamol DC" is left out beside "Paracetamol", which finds it.
create function public.suggest_medicines(p_query text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with typed as (
    select regexp_replace(app_private.fold(app_private.clean(left(p_query, 60), 60, false)), '[[:space:]]+', ' ', 'g') as words
  ), named as (
    select every.word, count(*) as used
    from public.medicines as m cross join lateral unnest(array[m.name] || m.substances || m.aliases) as every(word)
    group by every.word
  ), names as (
    select app_private.fold(part.word) as key, min(part.word) as word, sum(n.used) as used
    from named as n cross join lateral (values (n.word), (split_part(n.word, ' ', 1))) as part(word)
    where char_length(part.word) > 3
    group by 1
  ), alike as (
    select n.*, greatest(extensions.similarity(n.key, t.words), extensions.similarity(n.key, split_part(t.words, ' ', 1))) as score
    from names as n cross join typed as t where char_length(t.words) > 3
  ), best as (
    select a.* from alike as a
    where a.score >= 0.35::real and not exists (
      select 1 from alike as other where other.score >= 0.35::real and other.key <> a.key and starts_with(a.key, other.key))
    order by a.score desc, a.used desc, a.key collate "C"
    limit 3
  )
  select coalesce(jsonb_agg(upper(left(b.word, 1)) || substr(b.word, 2) order by b.score desc, b.used desc, b.key collate "C"), '[]'::jsonb)
  from best as b
$$;

-- Like the search itself: a guest may use it.
revoke all on function public.suggest_medicines(text) from public, anon, authenticated;
grant execute on function public.suggest_medicines(text) to anon, authenticated;
