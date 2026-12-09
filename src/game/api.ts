import {
  CLASSIC_LEVELS,
  MAX_ATTEMPTS_PER_ROUND,
  checkGuess,
  generateFunction,
  mulberry32,
  randomSeed,
  roundPoints,
  type Sample,
} from '@shared/index.ts';
import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase.ts';

export type RoundStatus = 'playing' | 'solved' | 'skipped' | 'failed';

/** Rodada como o cliente enxerga: só os pontos do gráfico, sem a expressão. */
export type RoundInfo = {
  roundId: string;
  gameId: string;
  roundIndex: number;
  totalRounds: number;
  level: number;
  status: RoundStatus;
  attempts: number;
  points: number;
  /** Pontos da partida antes desta rodada. */
  gamePoints: number;
  samples: Sample[];
};

export type SubmitResult = {
  status: RoundStatus;
  attempts: number;
  points: number;
  correct?: boolean;
  proximity?: number;
  /** Só vem quando a rodada termina. */
  expression?: string;
};

/** Erro com o código que o servidor mandou (too_fast, conflict, …). */
export class ApiError extends Error {
  constructor(
    public code: string,
    public status = 0,
  ) {
    super(code);
  }
}

export interface GameApi {
  /** Sem gameId: partida nova. Com gameId: rodada em andamento ou a próxima. */
  startRound(gameId?: string): Promise<RoundInfo>;
  submitGuess(roundId: string, guess: string): Promise<SubmitResult>;
  skipRound(roundId: string): Promise<SubmitResult>;
}

// ---------- servidor: edge functions ----------

async function invoke<T>(
  client: SupabaseClient,
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await client.functions.invoke<T>(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response;
      let code = 'internal';
      try {
        const payload = (await res.json()) as { error?: string };
        code = payload.error ?? code;
      } catch {
        // corpo vazio ou não-JSON
      }
      throw new ApiError(code, res.status);
    }
    throw new ApiError('network');
  }
  if (!data) throw new ApiError('internal');
  return data;
}

export function serverApi(client: SupabaseClient): GameApi {
  return {
    startRound: (gameId) =>
      invoke<RoundInfo>(
        client,
        'start-round',
        gameId ? { mode: 'classic', gameId } : { mode: 'classic' },
      ),
    submitGuess: (roundId, guess) =>
      invoke<SubmitResult>(client, 'submit-guess', { roundId, guess }),
    skipRound: (roundId) => invoke<SubmitResult>(client, 'submit-guess', { roundId, skip: true }),
  };
}

// ---------- local: mesma regra, tudo no navegador (testes e dev sem Supabase) ----------

type LocalRound = RoundInfo & { expression: string };

export function localApi(seed = randomSeed()): GameApi {
  const rng = mulberry32(seed);
  const games = new Map<string, LocalRound[]>();
  const rounds = new Map<string, LocalRound>();
  const recent: string[] = [];
  let counter = 0;

  const finished = (r: LocalRound): SubmitResult => ({
    status: r.status,
    attempts: r.attempts,
    points: r.points,
    ...(r.status !== 'playing' ? { expression: r.expression } : {}),
  });

  // tira a expressão: o cliente nunca a recebe enquanto a rodada está em andamento
  const view = (round: LocalRound): RoundInfo => {
    const info: Partial<LocalRound> = { ...round };
    delete info.expression;
    return info as RoundInfo;
  };

  return {
    async startRound(gameId) {
      const id = gameId ?? `local-game-${++counter}`;
      const list = games.get(id) ?? [];
      if (gameId && list.length === 0) throw new ApiError('game_not_found', 404);
      const last = list[list.length - 1];
      if (last?.status === 'playing') return view(last);
      if (list.length >= CLASSIC_LEVELS.length) throw new ApiError('game_over', 409);

      const level = CLASSIC_LEVELS[list.length]!;
      const fn = generateFunction(level, rng, { recent: recent.slice(-20) });
      recent.push(fn.expression);
      const round: LocalRound = {
        roundId: `local-round-${++counter}`,
        gameId: id,
        roundIndex: list.length,
        totalRounds: CLASSIC_LEVELS.length,
        level,
        status: 'playing',
        attempts: 0,
        points: 0,
        gamePoints: list.reduce((sum, r) => sum + r.points, 0),
        samples: fn.samples,
        expression: fn.expression,
      };
      games.set(id, [...list, round]);
      rounds.set(round.roundId, round);
      return view(round);
    },

    async submitGuess(roundId, guess) {
      const r = rounds.get(roundId);
      if (!r) throw new ApiError('round_not_found', 404);
      if (r.status !== 'playing') throw new ApiError('round_finished', 409);
      const check = checkGuess(guess, r.samples);
      if (!check.ok) throw new ApiError('invalid_expression', 422);
      r.attempts += 1;
      if (check.correct) {
        r.status = 'solved';
        r.points = roundPoints(r.attempts);
      } else if (r.attempts >= MAX_ATTEMPTS_PER_ROUND) {
        r.status = 'failed';
      }
      return { ...finished(r), correct: check.correct, proximity: check.proximity };
    },

    async skipRound(roundId) {
      const r = rounds.get(roundId);
      if (!r) throw new ApiError('round_not_found', 404);
      if (r.status !== 'playing') throw new ApiError('round_finished', 409);
      r.status = 'skipped';
      return finished(r);
    },
  };
}

/** Servidor quando o Supabase está configurado; senão, local. */
export const defaultApi: GameApi = supabase ? serverApi(supabase) : localApi();
