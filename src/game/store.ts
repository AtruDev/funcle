import { create } from 'zustand';
import { checkGuess, type ExpressionError } from '@shared/index.ts';
import { ApiError, defaultApi, type GameApi, type RoundInfo, type RoundStatus } from './api.ts';

export type { RoundStatus };

/** Rodada já encerrada, para a tela de resultado. */
export type FinishedRound = {
  level: number;
  status: RoundStatus;
  attempts: number;
  points: number;
  expression: string;
};

/** Retorno do último Testar, para a mensagem abaixo do campo. */
export type Feedback =
  | { kind: 'error'; error: ExpressionError }
  | { kind: 'wrong'; proximity: number }
  | { kind: 'correct'; points: number }
  | { kind: 'server'; code: string }
  | null;

type GameState = {
  api: GameApi;
  gameId: string | null;
  current: RoundInfo | null;
  /** Expressão revelada da rodada atual (quando ela termina). */
  answer: string | null;
  history: FinishedRound[];
  finished: boolean;
  busy: boolean;
  /** Falha ao carregar a rodada (rede, servidor). */
  loadError: string | null;
  feedback: Feedback;
  start(): Promise<void>;
  submit(guess: string): Promise<void>;
  skip(): Promise<void>;
  next(): Promise<void>;
  /** Tenta carregar de novo a rodada da partida atual depois de um erro. */
  resume(): Promise<void>;
  /** Troca a API (testes). */
  setApi(api: GameApi): void;
};

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'network');

export const useGame = create<GameState>((set, get) => ({
  api: defaultApi,
  gameId: null,
  current: null,
  answer: null,
  history: [],
  finished: false,
  busy: false,
  loadError: null,
  feedback: null,

  setApi(api) {
    set({ api, gameId: null, current: null, answer: null, history: [], finished: false });
  },

  async start() {
    set({
      busy: true,
      loadError: null,
      feedback: null,
      finished: false,
      history: [],
      answer: null,
    });
    try {
      const round = await get().api.startRound();
      set({ current: round, gameId: round.gameId });
    } catch (err) {
      set({ current: null, loadError: codeOf(err) });
    } finally {
      set({ busy: false });
    }
  },

  async submit(guess) {
    const { current, api, busy } = get();
    if (!current || current.status !== 'playing' || busy) return;

    // confere a sintaxe aqui mesmo: erro de digitação não vai ao servidor nem gasta tentativa
    const local = checkGuess(guess, current.samples);
    if (!local.ok) {
      set({ feedback: { kind: 'error', error: local.error } });
      return;
    }

    set({ busy: true });
    try {
      const r = await api.submitGuess(current.roundId, guess);
      set({
        current: { ...current, status: r.status, attempts: r.attempts, points: r.points },
        answer: r.expression ?? null,
        feedback: r.correct
          ? { kind: 'correct', points: r.points }
          : { kind: 'wrong', proximity: r.proximity ?? local.proximity },
      });
    } catch (err) {
      set({ feedback: { kind: 'server', code: codeOf(err) } });
    } finally {
      set({ busy: false });
    }
  },

  async skip() {
    const { current, api, busy } = get();
    if (!current || current.status !== 'playing' || busy) return;
    set({ busy: true });
    try {
      const r = await api.skipRound(current.roundId);
      set({
        current: { ...current, status: r.status, attempts: r.attempts, points: r.points },
        answer: r.expression ?? null,
        feedback: null,
      });
    } catch (err) {
      set({ feedback: { kind: 'server', code: codeOf(err) } });
    } finally {
      set({ busy: false });
    }
  },

  async next() {
    const { current, answer, history, gameId, api, busy } = get();
    if (!current || current.status === 'playing' || busy) return;

    const done: FinishedRound = {
      level: current.level,
      status: current.status,
      attempts: current.attempts,
      points: current.points,
      expression: answer ?? '',
    };
    const newHistory = [...history, done];

    if (current.roundIndex + 1 >= current.totalRounds) {
      set({ history: newHistory, finished: true, feedback: null });
      return;
    }

    set({ busy: true, history: newHistory, feedback: null, loadError: null });
    try {
      const round = await api.startRound(gameId ?? undefined);
      set({ current: round, answer: null });
    } catch (err) {
      // sem rodada na tela: a tela mostra o erro e o botão de tentar de novo (resume)
      set({ current: null, answer: null, loadError: codeOf(err) });
    } finally {
      set({ busy: false });
    }
  },

  async resume() {
    const { gameId, api } = get();
    if (!gameId) return get().start();
    set({ busy: true, loadError: null });
    try {
      // o servidor devolve a rodada em andamento ou sorteia a próxima
      const round = await api.startRound(gameId);
      set({ current: round, answer: null });
    } catch (err) {
      set({ loadError: codeOf(err) });
    } finally {
      set({ busy: false });
    }
  },
}));

/** Pontos da partida até agora (rodadas encerradas + a atual). */
export function totalPoints(state: Pick<GameState, 'history' | 'current' | 'finished'>): number {
  const done = state.history.reduce((sum, r) => sum + r.points, 0);
  return state.finished ? done : done + (state.current?.points ?? 0);
}
