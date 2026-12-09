-- Fase 3: dicas com custo e modo infinito.

-- família da função (a dica "revelar a família"); rodadas antigas ficam sem
alter table public.round_secrets add column family text;

-- dicas usadas na rodada; cada uma conta uma vez
alter table public.rounds
  add column hints text[] not null default '{}'
  check (hints <@ array['f0', 'roots', 'family']::text[]);

/*
  Registra uma dica e soma o custo na rodada. Usar a mesma dica de novo não cobra outra vez.
*/
create function public.use_hint(
  p_round_id uuid,
  p_user_id uuid,
  p_hint text,
  p_cost smallint
)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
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
  if p_hint = any (r.hints) then
    return r;
  end if;

  update public.rounds set
    hints = array_append(hints, p_hint),
    hints_used = hints_used + 1,
    hint_cost = hint_cost + p_cost
  where id = p_round_id
  returning * into r;
  return r;
end;
$$;

/*
  record_attempt ganha p_expected_hint_cost: os pontos são calculados pela edge function
  com o custo das dicas que ela viu; se uma dica entrou no meio do caminho, recusa ('conflict').
  A versão antiga (sem o custo) fica até a edge function nova ser publicada; uma migration
  seguinte a remove.
*/
create function public.record_attempt(
  p_round_id uuid,
  p_user_id uuid,
  p_guess text,
  p_correct boolean,
  p_proximity real,
  p_expected_attempts smallint,
  p_expected_hint_cost smallint,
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
  if r.attempts <> p_expected_attempts or r.hint_cost <> p_expected_hint_cost then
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

revoke execute on function
  public.record_attempt(uuid, uuid, text, boolean, real, smallint, smallint, smallint, smallint)
  from public, anon, authenticated;
revoke execute on function public.use_hint from public, anon, authenticated;
grant execute on function
  public.record_attempt(uuid, uuid, text, boolean, real, smallint, smallint, smallint, smallint)
  to service_role;
grant execute on function public.use_hint to service_role;
