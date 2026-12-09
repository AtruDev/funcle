import { create } from 'zustand';
import { checkGuess, type ExpressionError } from '@shared/index.ts';
import {
  ApiError,
  defaultApi,
  type Attempt,
  type GameApi,
  type HintKind,
  type Mode,
  type RoundInfo,
  type RoundStatus,
} from './api.ts';

export type { Mode, RoundStatus };

/** Rodada já encerrada, para a tela de resultado. */
export type FinishedRound = {
  level: number;
  status: RoundStatus;
  attempts: number;
  hintCost: number;
  points: number;
  expression: string;
  /** Tentativas da rodada: a grade do diário sai daqui. */
  history: Attempt[];
  /** Data do desafio (só no diário). */
  dailyDate?: string;
};

/** Rodada encerrada no formato da tela de resultado. */
function finishedRound(round: RoundInfo, answer: string | null): FinishedRound {
  return {
    level: round.level,
    status: round.status,
    attempts: round.attempts,
    hintCost: round.hintCost,
    points: round.points,
    expression: answer ?? round.expression ?? '',
    history: round.history,
    ...(round.dailyDate ? { dailyDate: round.dailyDate } : {}),
  };
}

/** Retorno do último Testar, para a mensagem abaixo do campo. */
export type Feedback =
  | { kind: 'error'; error: ExpressionError }
  | { kind: 'wrong'; proximity: number }
  | { kind: 'correct'; points: number }
  | { kind: 'server'; code: string }
  | null;

type GameState = {
  api: GameApi;
  mode: Mode;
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
  start(mode?: Mode): Promise<void>;
  submit(guess: string): Promise<void>;
  skip(): Promise<void>;
  hint(kind: HintKind): Promise<void>;
  next(): Promise<void>;
  /** Tenta carregar de novo a rodada da partida atual depois de um erro. */
  resume(): Promise<void>;
  /** Troca a API (testes). */
  setApi(api: GameApi): void;
};

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'network');

const lost = (status: RoundStatus) => status === 'skipped' || status === 'failed';

/** Vidas do infinito depois da rodada atual (perder a rodada custa uma). */
export function livesAfter(round: RoundInfo): number {
  return Math.max(0, round.lives - (lost(round.status) ? 1 : 0));
}

/** A partida acaba depois desta rodada? */
export function isLastRound(round: RoundInfo): boolean {
  if (round.status === 'playing') return false;
  if (round.totalRounds !== null) return round.roundIndex + 1 >= round.totalRounds;
  return livesAfter(round) === 0;
}

export const useGame = create<GameState>((set, get) => ({
  api: defaultApi,
  mode: 'classic',
  gameId: null,
  current: null,
  answer: null,
  history: [],
  finished: false,
  busy: false,
  loadError: null,
  feedback: null,

  setApi(api) {
    set({
      api,
      mode: 'classic',
      gameId: null,
      current: null,
      answer: null,
      history: [],
      finished: false,
      feedback: null,
      loadError: null,
    });
  },

  async start(mode = get().mode) {
    set({
      mode,
      busy: true,
      loadError: null,
      feedback: null,
      finished: false,
      history: [],
      answer: null,
      current: null,
      gameId: null,
    });
    try {
      const round = await get().api.startRound(mode);
      if (round.status !== 'playing') {
        // diário já jogado hoje: vai direto para o resultado
        set({
          current: round,
          gameId: round.gameId,
          answer: round.expression ?? null,
          history: [finishedRound(round, round.expression ?? null)],
          finished: true,
        });
        return;
      }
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
      const proximity = r.proximity ?? local.proximity;
      const correct = r.correct ?? false;
      set({
        current: {
          ...current,
          status: r.status,
          attempts: r.attempts,
          points: r.points,
          history: [...current.history, { guess, proximity, correct }],
        },
        answer: r.expression ?? null,
        feedback: correct ? { kind: 'correct', points: r.points } : { kind: 'wrong', proximity },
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

  async hint(kind) {
    const { current, api, busy } = get();
    if (!current || current.status !== 'playing' || busy) return;
    if (current.hints.some((h) => h.kind === kind)) return;
    set({ busy: true });
    try {
      const r = await api.useHint(current.roundId, kind);
      const latest = get().current;
      if (!latest || latest.roundId !== current.roundId) return;
      set({ current: { ...latest, hintCost: r.hintCost, hints: [...latest.hints, r.hint] } });
    } catch (err) {
      set({ feedback: { kind: 'server', code: codeOf(err) } });
    } finally {
      set({ busy: false });
    }
  },

  async next() {
    const { current, answer, history, gameId, api, busy, mode } = get();
    if (!current || current.status === 'playing' || busy) return;

    const done = finishedRound(current, answer);
    const newHistory = [...history, done];

    if (isLastRound(current)) {
      set({ history: newHistory, finished: true, feedback: null });
      return;
    }

    set({ busy: true, history: newHistory, feedback: null, loadError: null });
    try {
      const round = await api.startRound(mode, gameId ?? undefined);
      set({ current: round, answer: null });
    } catch (err) {
      // sem rodada na tela: a tela mostra o erro e o botão de tentar de novo (resume)
      set({ current: null, answer: null, loadError: codeOf(err) });
    } finally {
      set({ busy: false });
    }
  },

  async resume() {
    const { gameId, api, mode } = get();
    if (!gameId) return get().start();
    set({ busy: true, loadError: null });
    try {
      // o servidor devolve a rodada em andamento ou sorteia a próxima
      const round = await api.startRound(mode, gameId);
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

/** Acertos da partida até agora (rodadas encerradas + a atual). */
export function totalSolved(state: Pick<GameState, 'history' | 'current' | 'finished'>): number {
  const done = state.history.filter((r) => r.status === 'solved').length;
  return done + (!state.finished && state.current?.status === 'solved' ? 1 : 0);
}
