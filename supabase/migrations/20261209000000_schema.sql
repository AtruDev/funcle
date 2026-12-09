-- Funcle: tabelas, RLS e funções de servidor.
-- O cliente só lê o que é dele. Quem escreve rodadas e tentativas são as edge functions,
-- pela service role, através das funções abaixo.

-- ---------- tipos ----------

create type public.game_mode as enum ('classic', 'daily', 'infinite', 'transform');
create type public.round_status as enum ('playing', 'solved', 'skipped', 'failed');

-- ---------- perfis ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

-- username único sem diferenciar maiúsculas
create unique index profiles_username_key on public.profiles (lower(username));

alter table public.profiles enable row level security;

create policy "perfis são públicos"
  on public.profiles for select
  using (true);

create policy "cada um edita o próprio perfil"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- o cliente só muda o username; perfil nasce pelo trigger e some com o usuário
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (username) on public.profiles to authenticated;

-- perfil criado junto com o usuário (inclusive o anônimo)
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- rodadas ----------

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode public.game_mode not null,
  level smallint not null check (level between 1 and 6),
  -- partida do modo clássico (5 rodadas) e posição da rodada nela
  game_id uuid,
  round_index smallint check (round_index >= 0),
  daily_date date,
  status public.round_status not null default 'playing',
  attempts smallint not null default 0,
  hints_used smallint not null default 0,
  hint_cost smallint not null default 0,
  points smallint not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  check ((mode = 'daily') = (daily_date is not null)),
  check ((game_id is null) = (round_index is null))
);

create index rounds_user_started_idx on public.rounds (user_id, started_at desc);
create unique index rounds_game_round_key on public.rounds (game_id, round_index);
-- uma rodada diária por conta
create unique index rounds_one_daily_per_user on public.rounds (user_id, daily_date)
  where mode = 'daily';

alter table public.rounds enable row level security;

create policy "cada um vê as próprias rodadas"
  on public.rounds for select
  to authenticated
  using (user_id = (select auth.uid()));

-- ---------- segredos (a expressão da rodada) ----------

create table public.round_secrets (
  round_id uuid primary key references public.rounds (id) on delete cascade,
  expression text not null
);

-- RLS ligado e nenhuma policy: o cliente não lê nada. A service role ignora RLS.
alter table public.round_secrets enable row level security;
revoke all on public.round_secrets from anon, authenticated;

-- ---------- tentativas ----------

create table public.attempts (
  id bigint generated always as identity primary key,
  round_id uuid not null references public.rounds (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  guess text not null check (char_length(guess) <= 200),
  correct boolean not null,
  proximity real not null check (proximity between 0 and 100),
  created_at timestamptz not null default now()
);

create index attempts_round_created_idx on public.attempts (round_id, created_at desc);
create index attempts_user_idx on public.attempts (user_id);

alter table public.attempts enable row level security;

create policy "cada um vê as próprias tentativas"
  on public.attempts for select
  to authenticated
  using (user_id = (select auth.uid()));

-- ---------- desafio diário ----------

create table public.daily_challenges (
  date date primary key,
  level smallint not null check (level between 1 and 6),
  expression text not null
);

alter table public.daily_challenges enable row level security;
revoke all on public.daily_challenges from anon, authenticated;

-- ---------- escrita: só pela service role ----------

-- O cliente não insere nem altera nada nessas tabelas.
revoke insert, update, delete on public.rounds, public.attempts from anon, authenticated;

/*
  Grava uma tentativa e atualiza a rodada numa transação só.
  - trava a rodada (for update) para duas tentativas simultâneas não se atropelarem
  - p_expected_attempts: quantas tentativas a edge function viu ao calcular os pontos;
    se mudou no meio do caminho, recusa ('conflict') e a função tenta de novo
  - limite de 1 tentativa por segundo, medido pelo relógio do banco
*/
create function public.record_attempt(
  p_round_id uuid,
  p_user_id uuid,
  p_guess text,
  p_correct boolean,
  p_proximity real,
  p_expected_attempts smallint,
  p_points_if_correct smallint,
  p_max_attempts smallint
)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
  new_attempts smallint;
begin
  select * into r from public.rounds
    where id = p_round_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'round_not_found';
  end if;
  if r.status <> 'playing' then
    raise exception 'round_finished';
  end if;
  if r.attempts <> p_expected_attempts then
    raise exception 'conflict';
  end if;
  if exists (
    select 1 from public.attempts
    where round_id = p_round_id and created_at > now() - interval '1 second'
  ) then
    raise exception 'too_fast';
  end if;

  insert into public.attempts (round_id, user_id, guess, correct, proximity)
    values (p_round_id, p_user_id, p_guess, p_correct, p_proximity);

  new_attempts := r.attempts + 1;
  update public.rounds set
    attempts = new_attempts,
    status = case
      when p_correct then 'solved'::public.round_status
      when new_attempts >= p_max_attempts then 'failed'::public.round_status
      else 'playing'::public.round_status
    end,
    points = case when p_correct then p_points_if_correct else 0 end,
    finished_at = case
      when p_correct or new_attempts >= p_max_attempts then now()
      else null
    end
  where id = p_round_id
  returning * into r;

  return r;
end;
$$;

-- Desiste da rodada: 0 pontos, horário de fim pelo banco.
create function public.skip_round(p_round_id uuid, p_user_id uuid)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
begin
  update public.rounds
    set status = 'skipped', points = 0, finished_at = now()
    where id = p_round_id and user_id = p_user_id and status = 'playing'
    returning * into r;
  if not found then
    raise exception 'round_not_playing';
  end if;
  return r;
end;
$$;

-- só a service role (edge functions) chama essas funções
revoke execute on function public.record_attempt from public, anon, authenticated;
revoke execute on function public.skip_round from public, anon, authenticated;
revoke execute on function public.handle_new_user from public, anon, authenticated;
grant execute on function public.record_attempt to service_role;
grant execute on function public.skip_round to service_role;
