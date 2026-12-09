/**
 * use-hint: registra uma dica na rodada, soma o custo e devolve o que ela revela.
 * Pedir a mesma dica de novo não cobra outra vez.
 *
 * POST { roundId: string, hint: 'f0' | 'roots' | 'family' }
 */
import {
  HINT_COSTS,
  computeHint,
  hintsAllowed,
  isHintKind,
  isMode,
} from '../_shared/game/index.ts';
import { adminClient, fail, json, readJson, requireUser, serve } from '../_shared/http.ts';
import { UUID, loadRound, type RoundRow } from '../_shared/rounds.ts';

const DB_ERRORS: Record<string, number> = { round_finished: 409, round_not_found: 404 };

serve(async (req) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return fail('unauthorized', 401);

  const body = await readJson(req);
  if (typeof body.roundId !== 'string' || !UUID.test(body.roundId)) return fail('bad_request');
  if (!isHintKind(body.hint)) return fail('bad_request');
  const kind = body.hint;

  const loaded = await loadRound(admin, body.roundId, user.id);
  if (!loaded) return fail('round_not_found', 404);
  const { round, secret } = loaded;
  if (round.status !== 'playing') return fail('round_finished', 409);
  // diário: o ranking compara só tentativas e tempo
  if (!isMode(round.mode) || !hintsAllowed(round.mode)) return fail('hints_not_allowed', 409);
  // rodadas criadas antes da Fase 3 não guardaram a família: não cobra por uma dica vazia
  if (kind === 'family' && secret.family === null) return fail('hint_unavailable', 409);

  const { data, error } = await admin.rpc('use_hint', {
    p_round_id: round.id,
    p_user_id: user.id,
    p_hint: kind,
    p_cost: HINT_COSTS[kind],
  });
  if (error) {
    const code = Object.keys(DB_ERRORS).find((c) => error.message?.includes(c));
    if (code) return fail(code, DB_ERRORS[code]);
    throw error;
  }
  const updated = data as RoundRow;

  return json({
    roundId: updated.id,
    hintCost: updated.hint_cost,
    hint: computeHint(kind, secret.expression, secret.family ?? 'line'),
  });
});
