/**
 * start-round: sorteia a próxima rodada de uma partida, grava o segredo
 * e devolve só os pontos do gráfico. A expressão nunca sai daqui.
 *
 * POST { mode: 'classic', gameId?: string }
 *  - sem gameId: começa uma partida nova (rodada 0)
 *  - com gameId: devolve a rodada em andamento, ou sorteia a próxima
 */
import {
  CLASSIC_LEVELS,
  generateFunction,
  mulberry32,
  randomSeed,
  sampleExpression,
} from '../_shared/game/index.ts';
import { adminClient, fail, json, readJson, requireUser, serve } from '../_shared/http.ts';
import { UUID, secretOf, type RoundRow } from '../_shared/rounds.ts';

const RECENT_LIMIT = 20;

type GameRound = RoundRow & {
  round_secrets: { expression: string } | { expression: string }[] | null;
};

function roundPayload(round: RoundRow, samples: (number | null)[], gamePoints: number) {
  return {
    roundId: round.id,
    gameId: round.game_id,
    roundIndex: round.round_index,
    totalRounds: CLASSIC_LEVELS.length,
    level: round.level,
    status: round.status,
    attempts: round.attempts,
    points: round.points,
    gamePoints,
    samples,
  };
}

serve(async (req) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return fail('unauthorized', 401);

  const body = await readJson(req);
  if (body.mode !== 'classic') return fail('mode_not_available');

  let gameId: string;
  let roundIndex = 0;
  let gamePoints = 0;

  if (body.gameId !== undefined) {
    if (typeof body.gameId !== 'string' || !UUID.test(body.gameId)) return fail('bad_request');
    gameId = body.gameId;

    const { data, error } = await admin
      .from('rounds')
      .select('*, round_secrets(expression)')
      .eq('user_id', user.id)
      .eq('game_id', gameId)
      .order('round_index', { ascending: true });
    if (error) throw error;
    const rounds = (data ?? []) as GameRound[];
    if (rounds.length === 0) return fail('game_not_found', 404);

    gamePoints = rounds.reduce((sum, r) => sum + r.points, 0);
    const last = rounds[rounds.length - 1]!;

    // rodada em andamento (recarregou a página): devolve a mesma
    if (last.status === 'playing') {
      const expression = secretOf(last);
      if (!expression) throw new Error(`rodada sem segredo: ${last.id}`);
      return json(roundPayload(last, sampleExpression(expression), gamePoints));
    }

    roundIndex = rounds.length;
    if (roundIndex >= CLASSIC_LEVELS.length) return fail('game_over', 409);
  } else {
    gameId = crypto.randomUUID();
  }

  // últimas funções do jogador, para não repetir
  const { data: recentRows, error: recentError } = await admin
    .from('rounds')
    .select('round_secrets(expression)')
    .eq('user_id', user.id)
    .order('started_at', { ascending: false })
    .limit(RECENT_LIMIT);
  if (recentError) throw recentError;
  const recent = (recentRows ?? [])
    .map((r) => secretOf(r as unknown as GameRound))
    .filter((e): e is string => e !== null);

  const level = CLASSIC_LEVELS[roundIndex]!;
  const fn = generateFunction(level, mulberry32(randomSeed()), { recent });

  const { data: inserted, error: insertError } = await admin
    .from('rounds')
    .insert({
      user_id: user.id,
      mode: 'classic',
      level,
      game_id: gameId,
      round_index: roundIndex,
    })
    .select()
    .single();
  if (insertError) {
    // duas chamadas ao mesmo tempo para a mesma rodada: o índice único segura
    if (insertError.code === '23505') return fail('conflict', 409);
    throw insertError;
  }
  const round = inserted as RoundRow;

  const { error: secretError } = await admin
    .from('round_secrets')
    .insert({ round_id: round.id, expression: fn.expression });
  if (secretError) {
    await admin.from('rounds').delete().eq('id', round.id);
    throw secretError;
  }

  return json(roundPayload(round, fn.samples, gamePoints));
});
