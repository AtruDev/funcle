// Acesso às rodadas pelo servidor (service role).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';

export type RoundRow = {
  id: string;
  user_id: string;
  mode: 'classic' | 'daily' | 'infinite' | 'transform';
  level: number;
  game_id: string | null;
  round_index: number | null;
  status: 'playing' | 'solved' | 'skipped' | 'failed';
  attempts: number;
  hint_cost: number;
  points: number;
  started_at: string;
  finished_at: string | null;
};

type WithSecret = RoundRow & {
  round_secrets: { expression: string } | { expression: string }[] | null;
};

/** O embed 1:1 do PostgREST pode vir como objeto ou lista: normaliza. */
export function secretOf(row: WithSecret): string | null {
  const s = Array.isArray(row.round_secrets) ? row.round_secrets[0] : row.round_secrets;
  return s?.expression ?? null;
}

/** Rodada do jogador com a expressão secreta, ou null se não for dele. */
export async function loadRound(
  admin: SupabaseClient,
  roundId: string,
  userId: string,
): Promise<{ round: RoundRow; expression: string } | null> {
  const { data, error } = await admin
    .from('rounds')
    .select('*, round_secrets(expression)')
    .eq('id', roundId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const expression = secretOf(data as WithSecret);
  if (!expression) throw new Error(`rodada sem segredo: ${roundId}`);
  return { round: data as RoundRow, expression };
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
