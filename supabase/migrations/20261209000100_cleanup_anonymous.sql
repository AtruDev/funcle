-- Apaga contas anônimas sem atividade há 30 dias (todo dia às 04:00 de Brasília = 07:00 UTC).
-- Atividade = última rodada iniciada; sem rodadas, vale a data de criação da conta.
-- O on delete cascade leva junto perfil, rodadas, segredos e tentativas.

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'funcle-cleanup-anonymous',
  '0 7 * * *',
  $$
  delete from auth.users u
  where u.is_anonymous
    and coalesce(
      (select max(r.started_at) from public.rounds r where r.user_id = u.id),
      u.created_at
    ) < now() - interval '30 days'
  $$
);
