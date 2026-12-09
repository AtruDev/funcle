/**
 * daily-challenge: cria o desafio de hoje e o de amanhã, se ainda não existem.
 * O pg_cron chama à meia-noite de Brasília. Não devolve a expressão, então pode ser pública:
 * chamar de novo não muda nada.
 */
import { addDays, dailyDate } from '../_shared/game/index.ts';
import { ensureDailyChallenge } from '../_shared/daily.ts';
import { adminClient, json, serve } from '../_shared/http.ts';

serve(async () => {
  const admin = adminClient();
  const today = dailyDate();
  const dates = [today, addDays(today, 1)];
  for (const date of dates) await ensureDailyChallenge(admin, date);
  return json({ ok: true, dates });
});
