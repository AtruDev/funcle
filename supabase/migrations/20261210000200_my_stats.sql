-- Fase 5: estatísticas do perfil.
/*
  Estatísticas de quem pergunta, num JSON só. Security definer porque a família da função
  fica em round_secrets, que o cliente não lê; só entram rodadas já encerradas, que já
  revelaram a resposta.
*/
create function public.my_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  finished as (
    select r.mode, r.status, r.attempts, r.daily_date, s.family
    from public.rounds r
    left join public.round_secrets s on s.round_id = r.id
    where r.user_id = (select id from me) and r.status <> 'playing'
  ),
  families as (
    select family, count(*) filter (where status = 'solved') as solved, count(*) as total
    from finished
    where family is not null
    group by family
  ),
  -- sequência de dias com o diário acertado (ilhas de datas consecutivas)
  daily as (
    select daily_date as d, daily_date - (row_number() over (order by daily_date))::integer as grp
    from finished
    where mode = 'daily' and status = 'solved'
  ),
  streaks as (select max(d) as last, count(*)::integer as len from daily group by grp),
  classic_games as (
    select sum(points)::integer as points
    from public.rounds
    where user_id = (select id from me) and mode = 'classic'
    group by game_id
    having count(*) filter (where status <> 'playing') = 5
  ),
  infinite_games as (
    select count(*) filter (where status = 'solved')::integer as solved
    from public.rounds
    where user_id = (select id from me) and mode = 'infinite'
    group by game_id
  )
  select jsonb_build_object(
    'rounds', (select count(*) from finished),
    'solved', (select count(*) from finished where status = 'solved'),
    'avgAttempts', (select round(avg(attempts), 1) from finished where status = 'solved'),
    'families', coalesce(
      (select jsonb_agg(jsonb_build_object('family', family, 'solved', solved, 'total', total)
                        order by total desc, family)
       from families),
      '[]'::jsonb
    ),
    -- a sequência vale se o último acerto foi hoje ou ontem (horário de Brasília)
    'dailyStreak', coalesce(
      (select len from streaks
       where last >= (now() at time zone 'America/Sao_Paulo')::date - 1
       order by last desc limit 1),
      0
    ),
    'bestDailyStreak', coalesce((select max(len) from streaks), 0),
    'bestClassic', (select max(points) from classic_games),
    'bestInfinite', (select max(solved) from infinite_games)
  );
$$;

revoke execute on function public.my_stats from public, anon;
grant execute on function public.my_stats to authenticated;
