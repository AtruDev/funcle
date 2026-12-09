-- Fase 4: desafio do dia e rankings.

-- ---------- desafio do dia ----------

-- família da função do dia (o diário não tem dicas, mas a rodada guarda como as outras)
alter table public.daily_challenges add column family text;

create index rounds_daily_idx on public.rounds (daily_date, status) where mode = 'daily';
create index rounds_mode_started_idx on public.rounds (mode, started_at);

/*
  O desafio do dia é criado pela edge function daily-challenge (o gerador é TypeScript).
  O pg_cron chama a função à meia-noite de Brasília (03:00 UTC). Se o cron falhar,
  a start-round cria o desafio na primeira jogada do dia: o sorteio usa a data como semente,
  então o resultado é o mesmo.
*/
create extension if not exists pg_net;

select cron.schedule(
  'funcle-daily-challenge',
  '0 3 * * *',
  $$
  select net.http_post(
    url := 'https://rpqnpnwapfmbdmlabnyh.supabase.co/functions/v1/daily-challenge',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  )
  $$
);

-- ---------- rankings ----------
/*
  Funções security definer em vez de views: leem rounds e auth.users por cima do RLS,
  mas só devolvem o que é público (posição, username e o resultado).
  Só entram contas com Google e username. Cada função devolve o top 50
  e a linha de quem pergunta, marcada com is_me.
*/

-- Diário: menos tentativas; desempate pelo menor tempo.
create function public.leaderboard_daily(p_date date)
returns table (rank bigint, username text, attempts smallint, seconds integer, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with ranked as (
    select
      rank() over (order by r.attempts, r.finished_at - r.started_at) as rank,
      p.username,
      r.attempts,
      ceil(extract(epoch from r.finished_at - r.started_at))::integer as seconds,
      r.user_id = (select auth.uid()) as is_me
    from public.rounds r
    join public.profiles p on p.id = r.user_id
    join auth.users u on u.id = r.user_id
    where r.mode = 'daily'
      and r.daily_date = p_date
      and r.status = 'solved'
      and p.username is not null
      and not u.is_anonymous
  )
  select * from ranked where rank <= 50 or is_me order by rank, username;
$$;

-- Semanal (clássico): maior pontuação numa partida completa; desempate pela partida feita primeiro.
-- A semana vai de segunda a domingo, no horário de Brasília.
create function public.leaderboard_weekly(p_week date)
returns table (rank bigint, username text, points integer, finished_at timestamptz, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with games as (
    select r.user_id, r.game_id, sum(r.points)::integer as points, max(r.finished_at) as finished_at
    from public.rounds r
    where r.mode = 'classic'
      and r.started_at >= (p_week::timestamp at time zone 'America/Sao_Paulo') - interval '1 day'
    group by r.user_id, r.game_id
    having count(*) filter (where r.status <> 'playing') = 5
  ),
  best as (
    select distinct on (g.user_id) g.*
    from games g
    where date_trunc('week', g.finished_at at time zone 'America/Sao_Paulo')::date = p_week
    order by g.user_id, g.points desc, g.finished_at
  ),
  ranked as (
    select
      rank() over (order by b.points desc, b.finished_at) as rank,
      p.username,
      b.points,
      b.finished_at,
      b.user_id = (select auth.uid()) as is_me
    from best b
    join public.profiles p on p.id = b.user_id
    join auth.users u on u.id = b.user_id
    where p.username is not null and not u.is_anonymous
  )
  select * from ranked where rank <= 50 or is_me order by rank, username;
$$;

-- Infinito: maior sequência de acertos numa partida começada na semana; desempate por menos dicas.
create function public.leaderboard_infinite(p_week date)
returns table (rank bigint, username text, solved integer, hints integer, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with games as (
    select
      r.user_id,
      r.game_id,
      count(*) filter (where r.status = 'solved')::integer as solved,
      sum(r.hints_used)::integer as hints,
      min(r.started_at) as started_at
    from public.rounds r
    where r.mode = 'infinite'
      and r.started_at >= (p_week::timestamp at time zone 'America/Sao_Paulo') - interval '1 day'
    group by r.user_id, r.game_id
  ),
  best as (
    select distinct on (g.user_id) g.*
    from games g
    where date_trunc('week', g.started_at at time zone 'America/Sao_Paulo')::date = p_week
      and g.solved > 0
    order by g.user_id, g.solved desc, g.hints, g.started_at
  ),
  ranked as (
    select
      rank() over (order by b.solved desc, b.hints) as rank,
      p.username,
      b.solved,
      b.hints,
      b.user_id = (select auth.uid()) as is_me
    from best b
    join public.profiles p on p.id = b.user_id
    join auth.users u on u.id = b.user_id
    where p.username is not null and not u.is_anonymous
  )
  select * from ranked where rank <= 50 or is_me order by rank, username;
$$;

revoke execute on function public.leaderboard_daily, public.leaderboard_weekly,
  public.leaderboard_infinite from public;
grant execute on function public.leaderboard_daily, public.leaderboard_weekly,
  public.leaderboard_infinite to anon, authenticated;
