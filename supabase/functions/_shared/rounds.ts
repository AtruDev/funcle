// Acesso às rodadas pelo servidor (service role).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { computeHint, isFamily, isHintKind, type Family, type HintData } from './game/index.ts';

export type RoundRow = {
  id: string;
  user_id: string;
  mode: 'classic' | 'daily' | 'infinite' | 'transform';
  level: number;
  game_id: string | null;
  round_index: number | null;
  status: 'playing' | 'solved' | 'skipped' | 'failed';
  attempts: number;
  hints: string[];
  hint_cost: number;
  points: number;
  started_at: string;
  finished_at: string | null;
};

export type Secret = { expression: string; family: Family | null };

export type WithSecret = RoundRow & {
  round_secrets:
    | { expression: string; family: string | null }
    | { expression: string; family: string | null }[]
    | null;
};

/** O embed 1:1 do PostgREST pode vir como objeto ou lista: normaliza. */
export function secretOf(row: WithSecret): Secret | null {
  const s = Array.isArray(row.round_secrets) ? row.round_secrets[0] : row.round_secrets;
  if (!s) return null;
  return { expression: s.expression, family: isFamily(s.family) ? s.family : null };
}

/** Rodada do jogador com o segredo, ou null se não for dele. */
export async function loadRound(
  admin: SupabaseClient,
  roundId: string,
  userId: string,
): Promise<{ round: RoundRow; secret: Secret } | null> {
  const { data, error } = await admin
    .from('rounds')
    .select('*, round_secrets(expression, family)')
    .eq('id', roundId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const secret = secretOf(data as WithSecret);
  if (!secret) throw new Error(`rodada sem segredo: ${roundId}`);
  return { round: data as RoundRow, secret };
}

/** Dicas já usadas na rodada, recalculadas a partir do segredo (para retomar a rodada). */
export function usedHints(round: RoundRow, secret: Secret): HintData[] {
  return round.hints
    .filter(isHintKind)
    .filter((k) => k !== 'family' || secret.family !== null)
    .map((k) => computeHint(k, secret.expression, secret.family ?? 'line'));
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
