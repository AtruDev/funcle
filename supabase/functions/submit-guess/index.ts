/**
 * submit-guess: confere um palpite (ou desiste da rodada), grava a tentativa
 * e calcula os pontos. A expressão só é revelada quando a rodada termina.
 *
 * POST { roundId: string, guess: string }   testa um palpite
 * POST { roundId: string, skip: true }      pula a rodada
 */
import {
  checkGuess,
  isMode,
  maxAttempts,
  roundPoints,
  sampleExpression,
} from '../_shared/game/index.ts';
import { adminClient, fail, json, readJson, requireUser, serve } from '../_shared/http.ts';
import { UUID, loadRound, type RoundRow } from '../_shared/rounds.ts';

const MAX_GUESS_LENGTH = 200;

/** Erros levantados pelas funções SQL (raise exception '...'). */
const DB_ERRORS: Record<string, number> = {
  too_fast: 429,
  conflict: 409,
  round_finished: 409,
  round_not_playing: 409,
  round_not_found: 404,
};

function dbError(message: string | undefined) {
  const code = Object.keys(DB_ERRORS).find((c) => message?.includes(c));
  return code ? fail(code, DB_ERRORS[code]) : null;
}

function result(round: RoundRow, expression: string, extra: Record<string, unknown> = {}) {
  const finished = round.status !== 'playing';
  return json({
    roundId: round.id,
    status: round.status,
    attempts: round.attempts,
    points: round.points,
    ...extra,
    // só revela a resposta com a rodada encerrada
    ...(finished ? { expression } : {}),
  });
}

serve(async (req) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return fail('unauthorized', 401);

  const body = await readJson(req);
  if (typeof body.roundId !== 'string' || !UUID.test(body.roundId)) return fail('bad_request');

  const loaded = await loadRound(admin, body.roundId, user.id);
  if (!loaded) return fail('round_not_found', 404);
  const { round, secret } = loaded;
  const expression = secret.expression;
  if (!isMode(round.mode)) return fail('mode_not_available');
  if (round.status !== 'playing') return fail('round_finished', 409);

  if (body.skip === true) {
    const { data, error } = await admin.rpc('skip_round', {
      p_round_id: round.id,
      p_user_id: user.id,
    });
    if (error) {
      const known = dbError(error.message);
      if (known) return known;
      throw error;
    }
    return result(data as RoundRow, expression);
  }

  if (typeof body.guess !== 'string' || body.guess.length > MAX_GUESS_LENGTH) {
    return fail('bad_request');
  }

  const check = checkGuess(body.guess, sampleExpression(expression));
  // erro de sintaxe: não gasta tentativa
  if (!check.ok) return fail('invalid_expression', 422, { detail: check.error });

  const { data, error } = await admin.rpc('record_attempt', {
    p_round_id: round.id,
    p_user_id: user.id,
    p_guess: body.guess,
    p_correct: check.correct,
    p_proximity: check.proximity,
    p_expected_attempts: round.attempts,
    p_expected_hint_cost: round.hint_cost,
    p_points_if_correct: roundPoints(round.attempts + 1, round.hint_cost),
    p_max_attempts: maxAttempts(round.mode),
  });
  if (error) {
    const known = dbError(error.message);
    if (known) return known;
    throw error;
  }

  return result(data as RoundRow, expression, {
    correct: check.correct,
    proximity: check.proximity,
  });
});
