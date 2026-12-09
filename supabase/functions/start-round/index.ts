/**
 * start-round: sorteia a próxima rodada de uma partida, grava o segredo
 * e devolve só os pontos do gráfico. A expressão nunca sai daqui.
 *
 * POST { mode: 'classic' | 'infinite', gameId?: string }
 *  - sem gameId: começa uma partida nova (rodada 0)
 *  - com gameId: devolve a rodada em andamento, ou sorteia a próxima
 *
 * Clássico: 5 rodadas, níveis 1 a 5. Infinito: 3 vidas; o nível sobe com os acertos.
 */
import {
  CLASSIC_LEVELS,
  generateFunction,
  infiniteLevel,
  isMode,
  livesLeft,
  maxAttempts,
  mulberry32,
  randomSeed,
  sampleExpression,
  type HintData,
  type Mode,
} from '../_shared/game/index.ts';
import { adminClient, fail, json, readJson, requireUser, serve } from '../_shared/http.ts';
import { UUID, secretOf, usedHints, type RoundRow, type WithSecret } from '../_shared/rounds.ts';

const RECENT_LIMIT = 20;

type Attempt = { guess: string; proximity: number; correct: boolean };

type GameSummary = { points: number; solved: number; lives: number };

function summarize(rounds: RoundRow[]): GameSummary {
  let points = 0;
  let solved = 0;
  let lost = 0;
  for (const r of rounds) {
    points += r.points;
    if (r.status === 'solved') solved++;
    if (r.status === 'skipped' || r.status === 'failed') lost++;
  }
  return { points, solved, lives: livesLeft(lost) };
}

function roundPayload(
  mode: Mode,
  round: RoundRow,
  samples: (number | null)[],
  before: GameSummary,
  hints: HintData[] = [],
  history: Attempt[] = [],
) {
  return {
    roundId: round.id,
    gameId: round.game_id,
    mode,
    roundIndex: round.round_index,
    totalRounds: mode === 'classic' ? CLASSIC_LEVELS.length : null,
    maxAttempts: maxAttempts(mode),
    level: round.level,
    status: round.status,
    attempts: round.attempts,
    points: round.points,
    hintCost: round.hint_cost,
    hints,
    history,
    // estado da partida antes desta rodada
    gamePoints: before.points,
    solved: before.solved,
    lives: before.lives,
    samples,
  };
}

serve(async (req) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return fail('unauthorized', 401);

  const body = await readJson(req);
  if (!isMode(body.mode)) return fail('mode_not_available');
  const mode: Mode = body.mode;

  let gameId: string;
  let previous: RoundRow[] = [];

  if (body.gameId !== undefined) {
    if (typeof body.gameId !== 'string' || !UUID.test(body.gameId)) return fail('bad_request');
    gameId = body.gameId;

    const { data, error } = await admin
      .from('rounds')
      .select('*, round_secrets(expression, family)')
      .eq('user_id', user.id)
      .eq('game_id', gameId)
      .order('round_index', { ascending: true });
    if (error) throw error;
    const rounds = (data ?? []) as WithSecret[];
    if (rounds.length === 0) return fail('game_not_found', 404);
    if (rounds.some((r) => r.mode !== mode)) return fail('bad_request');

    const last = rounds[rounds.length - 1]!;

    // rodada em andamento (recarregou a página): devolve a mesma, com dicas e tentativas
    if (last.status === 'playing') {
      const secret = secretOf(last);
      if (!secret) throw new Error(`rodada sem segredo: ${last.id}`);
      const { data: attempts, error: attemptsError } = await admin
        .from('attempts')
        .select('guess, proximity, correct')
        .eq('round_id', last.id)
        .order('created_at', { ascending: true });
      if (attemptsError) throw attemptsError;
      return json(
        roundPayload(
          mode,
          last,
          sampleExpression(secret.expression),
          summarize(rounds.slice(0, -1)),
          usedHints(last, secret),
          (attempts ?? []) as Attempt[],
        ),
      );
    }

    previous = rounds;
    if (mode === 'classic' && previous.length >= CLASSIC_LEVELS.length) {
      return fail('game_over', 409);
    }
    if (mode === 'infinite' && summarize(previous).lives === 0) return fail('game_over', 409);
  } else {
    gameId = crypto.randomUUID();
  }

  const before = summarize(previous);
  const roundIndex = previous.length;
  const rng = mulberry32(randomSeed());
  const level =
    mode === 'classic' ? CLASSIC_LEVELS[roundIndex]! : infiniteLevel(before.solved, rng);

  // últimas funções do jogador, para não repetir
  const { data: recentRows, error: recentError } = await admin
    .from('rounds')
    .select('round_secrets(expression)')
    .eq('user_id', user.id)
    .order('started_at', { ascending: false })
    .limit(RECENT_LIMIT);
  if (recentError) throw recentError;
  const recent = (recentRows ?? [])
    .map((r) => secretOf(r as unknown as WithSecret)?.expression)
    .filter((e): e is string => typeof e === 'string');

  const fn = generateFunction(level, rng, { recent });

  const { data: inserted, error: insertError } = await admin
    .from('rounds')
    .insert({ user_id: user.id, mode, level, game_id: gameId, round_index: roundIndex })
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
    .insert({ round_id: round.id, expression: fn.expression, family: fn.family });
  if (secretError) {
    await admin.from('rounds').delete().eq('id', round.id);
    throw secretError;
  }

  return json(roundPayload(mode, round, fn.samples, before));
});
