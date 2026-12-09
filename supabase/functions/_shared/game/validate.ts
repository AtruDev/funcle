import { compileExpression, type ExpressionError, type RealFn } from './expression.ts';
import { MAX_ABS_VALUE, SAMPLE_XS } from './window.ts';

/** Valor amostrado: número, ou null onde a função é indefinida. */
export type Sample = number | null;

/** Diferença abaixo disso conta para o medidor de proximidade. */
export const PROXIMITY_THRESHOLD = 0.1;

const ABS_TOLERANCE = 1e-6;
const REL_TOLERANCE = 1e-4;

/**
 * Avalia a função nos 401 pontos da janela.
 * NaN, infinito, erro e |valor| > 1.000.000 viram null (indefinido).
 */
export function sample(fn: RealFn, xs: readonly number[] = SAMPLE_XS): Sample[] {
  return xs.map((x) => {
    let y: number;
    try {
      y = fn(x);
    } catch {
      return null;
    }
    return Number.isFinite(y) && Math.abs(y) <= MAX_ABS_VALUE ? y : null;
  });
}

export type Comparison = {
  /** As duas funções são iguais na janela: mesmo domínio e mesmos valores. */
  correct: boolean;
  /** 0 a 100: porcentagem dos pontos (onde alguma das duas existe) com diferença < 0,1. */
  proximity: number;
  /** Por ponto: o palpite está perto do alvo. Usado para pintar de verde o trecho que coincide. */
  near: boolean[];
};

function equalWithinTolerance(guess: number, target: number): boolean {
  return Math.abs(guess - target) <= ABS_TOLERANCE + REL_TOLERANCE * Math.abs(target);
}

/** Compara as amostras do palpite com as do alvo, ponto a ponto. */
export function compareSamples(target: readonly Sample[], guess: readonly Sample[]): Comparison {
  if (target.length !== guess.length) throw new Error('amostras de tamanhos diferentes');

  let correct = true;
  let considered = 0;
  let nearCount = 0;
  const near: boolean[] = [];

  for (let i = 0; i < target.length; i++) {
    const t = target[i] ?? null;
    const g = guess[i] ?? null;

    if (t === null && g === null) {
      near.push(false);
      continue;
    }
    considered++;

    if (t === null || g === null) {
      // domínio diferente: um existe onde o outro não
      correct = false;
      near.push(false);
      continue;
    }

    if (!equalWithinTolerance(g, t)) correct = false;
    const isNear = Math.abs(g - t) < PROXIMITY_THRESHOLD;
    if (isNear) nearCount++;
    near.push(isNear);
  }

  const proximity = considered === 0 ? 0 : Math.round((nearCount / considered) * 1000) / 10;
  return { correct: correct && considered > 0, proximity, near };
}

export type GuessResult =
  | ({ ok: true; normalized: string; samples: Sample[] } & Comparison)
  | { ok: false; error: ExpressionError };

/**
 * Confere um palpite contra as amostras do alvo.
 * Erro de sintaxe volta como { ok: false } e não deve gastar tentativa.
 */
export function checkGuess(guess: string, target: readonly Sample[]): GuessResult {
  const compiled = compileExpression(guess);
  if (!compiled.ok) return compiled;
  const samples = sample(compiled.fn);
  return { ok: true, normalized: compiled.normalized, samples, ...compareSamples(target, samples) };
}

/** Atalho para o servidor e os testes: amostra o alvo a partir da expressão. */
export function sampleExpression(expression: string): Sample[] {
  const compiled = compileExpression(expression);
  if (!compiled.ok) throw new Error(`expressão alvo inválida: ${expression}`);
  return sample(compiled.fn);
}
