import {
  CLASSIC_LEVELS,
  HINT_COSTS,
  checkGuess,
  computeHint,
  dailyDate,
  generateDaily,
  generateFunction,
  hintsAllowed,
  infiniteLevel,
  livesLeft,
  maxAttempts,
  mulberry32,
  randomSeed,
  roundPoints,
  type Family,
  type HintData,
  type HintKind,
  type Mode,
  type Sample,
} from '@shared/index.ts';
import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase.ts';

export type { HintData, HintKind, Mode };

export type RoundStatus = 'playing' | 'solved' | 'skipped' | 'failed';

/** Uma tentativa já conferida pelo servidor. */
export type Attempt = { guess: string; proximity: number; correct: boolean };

/** Rodada como o cliente enxerga: só os pontos do gráfico, sem a expressão. */
export type RoundInfo = {
  roundId: string;
  gameId: string;
  mode: Mode;
  roundIndex: number;
  /** Rodadas da partida; null no infinito. */
  totalRounds: number | null;
  maxAttempts: number;
  level: number;
  status: RoundStatus;
  attempts: number;
  points: number;
  hintCost: number;
  /** Dicas já usadas nesta rodada. */
  hints: HintData[];
  /** Tentativas desta rodada (ao retomar uma rodada em andamento). */
  history: Attempt[];
  /** Estado da partida antes desta rodada. */
  gamePoints: number;
  solved: number;
  lives: number;
  samples: Sample[];
  /** Data do desafio (só no diário). */
  dailyDate?: string;
  /** Resposta, quando a rodada já chega encerrada (diário jogado hoje). */
  expression?: string;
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

export type HintResult = { hintCost: number; hint: HintData };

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
  startRound(mode: Mode, gameId?: string): Promise<RoundInfo>;
  submitGuess(roundId: string, guess: string): Promise<SubmitResult>;
  skipRound(roundId: string): Promise<SubmitResult>;
  useHint(roundId: string, hint: HintKind): Promise<HintResult>;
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
    startRound: (mode, gameId) =>
      invoke<RoundInfo>(client, 'start-round', gameId ? { mode, gameId } : { mode }),
    submitGuess: (roundId, guess) =>
      invoke<SubmitResult>(client, 'submit-guess', { roundId, guess }),
    skipRound: (roundId) => invoke<SubmitResult>(client, 'submit-guess', { roundId, skip: true }),
    useHint: (roundId, hint) => invoke<HintResult>(client, 'use-hint', { roundId, hint }),
  };
}

// ---------- local: mesma regra, tudo no navegador (testes e dev sem Supabase) ----------

type LocalRound = RoundInfo & { expression: string; family: Family; kinds: HintKind[] };

export function localApi(seed = randomSeed(), today: () => string = dailyDate): GameApi {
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

  // tira o segredo: o cliente nunca recebe a expressão enquanto a rodada está em andamento
  const view = (round: LocalRound): RoundInfo => {
    const info: Partial<LocalRound> = {
      ...round,
      hints: [...round.hints],
      history: [...round.history],
    };
    delete info.expression;
    delete info.family;
    delete info.kinds;
    return info as RoundInfo;
  };

  const playing = (roundId: string) => {
    const r = rounds.get(roundId);
    if (!r) throw new ApiError('round_not_found', 404);
    if (r.status !== 'playing') throw new ApiError('round_finished', 409);
    return r;
  };

  /** Diário local: uma rodada por data, a mesma função do servidor. */
  const dailies = new Map<string, LocalRound>();
  const startDaily = (date: string): RoundInfo => {
    const existing = dailies.get(date);
    if (existing) {
      const info = view(existing);
      return existing.status === 'playing' ? info : { ...info, expression: existing.expression };
    }
    const fn = generateDaily(date);
    const round: LocalRound = {
      roundId: `local-round-${++counter}`,
      gameId: `local-game-${++counter}`,
      mode: 'daily',
      roundIndex: 0,
      totalRounds: 1,
      maxAttempts: maxAttempts('daily'),
      level: fn.level,
      status: 'playing',
      attempts: 0,
      points: 0,
      hintCost: 0,
      hints: [],
      history: [],
      gamePoints: 0,
      solved: 0,
      lives: 0,
      samples: fn.samples,
      dailyDate: date,
      expression: fn.expression,
      family: fn.family,
      kinds: [],
    };
    dailies.set(date, round);
    rounds.set(round.roundId, round);
    return view(round);
  };

  return {
    async startRound(mode, gameId) {
      if (mode === 'daily') return startDaily(today());
      const id = gameId ?? `local-game-${++counter}`;
      const list = games.get(id) ?? [];
      if (gameId && list.length === 0) throw new ApiError('game_not_found', 404);
      const last = list[list.length - 1];
      if (last?.status === 'playing') return view(last);

      const solved = list.filter((r) => r.status === 'solved').length;
      const lost = list.filter((r) => r.status === 'skipped' || r.status === 'failed').length;
      if (mode === 'classic' && list.length >= CLASSIC_LEVELS.length) {
        throw new ApiError('game_over', 409);
      }
      if (mode === 'infinite' && livesLeft(lost) === 0) throw new ApiError('game_over', 409);

      const level = mode === 'classic' ? CLASSIC_LEVELS[list.length]! : infiniteLevel(solved, rng);
      const fn = generateFunction(level, rng, { recent: recent.slice(-20) });
      recent.push(fn.expression);
      const round: LocalRound = {
        roundId: `local-round-${++counter}`,
        gameId: id,
        mode,
        roundIndex: list.length,
        totalRounds: mode === 'classic' ? CLASSIC_LEVELS.length : null,
        maxAttempts: maxAttempts(mode),
        level,
        status: 'playing',
        attempts: 0,
        points: 0,
        hintCost: 0,
        hints: [],
        history: [],
        gamePoints: list.reduce((sum, r) => sum + r.points, 0),
        solved,
        lives: livesLeft(lost),
        samples: fn.samples,
        expression: fn.expression,
        family: fn.family,
        kinds: [],
      };
      games.set(id, [...list, round]);
      rounds.set(round.roundId, round);
      return view(round);
    },

    async submitGuess(roundId, guess) {
      const r = playing(roundId);
      const check = checkGuess(guess, r.samples);
      if (!check.ok) throw new ApiError('invalid_expression', 422);
      r.attempts += 1;
      r.history.push({ guess, proximity: check.proximity, correct: check.correct });
      if (check.correct) {
        r.status = 'solved';
        r.points = roundPoints(r.attempts, r.hintCost);
      } else if (r.attempts >= r.maxAttempts) {
        r.status = 'failed';
      }
      return { ...finished(r), correct: check.correct, proximity: check.proximity };
    },

    async skipRound(roundId) {
      const r = playing(roundId);
      r.status = 'skipped';
      return finished(r);
    },

    async useHint(roundId, kind) {
      const r = playing(roundId);
      if (!hintsAllowed(r.mode)) throw new ApiError('hints_not_allowed', 409);
      const hint = computeHint(kind, r.expression, r.family);
      if (!r.kinds.includes(kind)) {
        r.kinds.push(kind);
        r.hints.push(hint);
        r.hintCost += HINT_COSTS[kind];
      }
      return { hintCost: r.hintCost, hint };
    },
  };
}

/** Servidor quando o Supabase está configurado; senão, local. */
export const defaultApi: GameApi = supabase ? serverApi(supabase) : localApi();
