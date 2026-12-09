import { create } from 'zustand';
import {
  CLASSIC_LEVELS,
  MAX_ATTEMPTS_PER_ROUND,
  checkGuess,
  generateFunction,
  mulberry32,
  randomSeed,
  roundPoints,
  type ExpressionError,
  type GeneratedFunction,
} from '@shared/index.ts';

export type RoundStatus = 'playing' | 'solved' | 'skipped' | 'failed';

export type Round = {
  fn: GeneratedFunction;
  attempts: number;
  status: RoundStatus;
  points: number;
};

/** Retorno do último Testar, para a mensagem abaixo do campo. */
export type Feedback =
  | { kind: 'error'; error: ExpressionError }
  | { kind: 'wrong'; proximity: number }
  | { kind: 'correct'; points: number }
  | null;

type GameState = {
  rounds: Round[];
  index: number;
  finished: boolean;
  feedback: Feedback;
  /** Começa uma partida nova de 5 rodadas. */
  start(): void;
  /** Testa um palpite. Erro de sintaxe não gasta tentativa. */
  submit(guess: string): void;
  /** Desiste da rodada atual (0 pontos) e mostra a resposta. */
  skip(): void;
  /** Vai para a próxima rodada ou para o resultado. */
  next(): void;
};

// ---------- funções recentes (para não repetir entre partidas) ----------

const RECENT_KEY = 'funcle.recent';
const RECENT_LIMIT = 20;

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

function saveRecent(list: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(-RECENT_LIMIT)));
  } catch {
    // navegação privada ou armazenamento bloqueado: segue sem lembrar
  }
}

// ---------- estado ----------

const updateCurrent = (rounds: Round[], index: number, patch: Partial<Round>): Round[] =>
  rounds.map((r, i) => (i === index ? { ...r, ...patch } : r));

export const useGame = create<GameState>((set, get) => ({
  rounds: [],
  index: 0,
  finished: false,
  feedback: null,

  start() {
    const rng = mulberry32(randomSeed());
    const recent = loadRecent();
    const rounds: Round[] = CLASSIC_LEVELS.map((level) => {
      const fn = generateFunction(level, rng, { recent: recent.slice(-RECENT_LIMIT) });
      recent.push(fn.expression);
      return { fn, attempts: 0, status: 'playing', points: 0 };
    });
    saveRecent(recent);
    set({ rounds, index: 0, finished: false, feedback: null });
  },

  submit(guess) {
    const { rounds, index } = get();
    const round = rounds[index];
    if (!round || round.status !== 'playing') return;

    const result = checkGuess(guess, round.fn.samples);
    if (!result.ok) {
      set({ feedback: { kind: 'error', error: result.error } });
      return;
    }

    const attempts = round.attempts + 1;
    if (result.correct) {
      const points = roundPoints(attempts);
      set({
        rounds: updateCurrent(rounds, index, { attempts, status: 'solved', points }),
        feedback: { kind: 'correct', points },
      });
      return;
    }

    const status: RoundStatus = attempts >= MAX_ATTEMPTS_PER_ROUND ? 'failed' : 'playing';
    set({
      rounds: updateCurrent(rounds, index, { attempts, status }),
      feedback: { kind: 'wrong', proximity: result.proximity },
    });
  },

  skip() {
    const { rounds, index } = get();
    if (rounds[index]?.status !== 'playing') return;
    set({ rounds: updateCurrent(rounds, index, { status: 'skipped' }), feedback: null });
  },

  next() {
    const { rounds, index } = get();
    if (rounds[index]?.status === 'playing') return;
    if (index + 1 >= rounds.length) set({ finished: true, feedback: null });
    else set({ index: index + 1, feedback: null });
  },
}));

/** Soma dos pontos da partida. */
export const totalPoints = (rounds: Round[]) => rounds.reduce((sum, r) => sum + r.points, 0);
