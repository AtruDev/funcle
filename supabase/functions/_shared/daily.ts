// Desafio do dia no servidor: cria (uma vez) e lê a função do dia.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { generateDaily, isFamily, type Family } from './game/index.ts';

export type DailyChallenge = { date: string; level: number; expression: string; family: Family };

/** Desafios anteriores que a função do dia não repete. */
const RECENT_DAYS = 60;

/**
 * Devolve o desafio da data, criando se ainda não existe. O sorteio usa a data como semente;
 * se duas chamadas criarem ao mesmo tempo, o primeiro insert vale e o outro é ignorado.
 */
export async function ensureDailyChallenge(
  admin: SupabaseClient,
  date: string,
): Promise<DailyChallenge> {
  const existing = await readChallenge(admin, date);
  if (existing) return existing;

  const { data: recentRows, error: recentError } = await admin
    .from('daily_challenges')
    .select('expression')
    .lt('date', date)
    .order('date', { ascending: false })
    .limit(RECENT_DAYS);
  if (recentError) throw recentError;
  const recent = (recentRows ?? []).map((r) => (r as { expression: string }).expression);

  const fn = generateDaily(date, recent);
  const { error } = await admin
    .from('daily_challenges')
    .upsert(
      { date, level: fn.level, expression: fn.expression, family: fn.family },
      { onConflict: 'date', ignoreDuplicates: true },
    );
  if (error) throw error;

  const created = await readChallenge(admin, date);
  if (!created) throw new Error(`desafio do dia não foi criado: ${date}`);
  return created;
}

async function readChallenge(admin: SupabaseClient, date: string): Promise<DailyChallenge | null> {
  const { data, error } = await admin
    .from('daily_challenges')
    .select('date, level, expression, family')
    .eq('date', date)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as { date: string; level: number; expression: string; family: string | null };
  return { ...row, family: isFamily(row.family) ? row.family : 'line' };
}
