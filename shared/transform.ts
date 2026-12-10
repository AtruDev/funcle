/**
 * Modo transformações (estudo, sem ranking): aparece o gráfico de f(x) = a · g(b(x − c)) + d,
 * o jogador conhece a função base g e ajusta a, b, c e d até as curvas coincidirem.
 * Roda todo no navegador: sem pontos, não há o que proteger no servidor.
 */
import { checkPlayability } from './generator.ts';
import type { Rng } from './prng.ts';
import { compareSamples, sample, type Comparison, type Sample } from './validate.ts';

export type BaseFamily =
  'parabola' | 'abs' | 'sqrt' | 'cubic' | 'exp2' | 'ln' | 'reciprocal' | 'sin' | 'cos';

export const BASE_FAMILIES: readonly BaseFamily[] = [
  'parabola',
  'abs',
  'sqrt',
  'cubic',
  'exp2',
  'ln',
  'reciprocal',
  'sin',
  'cos',
];

const BASE: Record<BaseFamily, (u: number) => number> = {
  parabola: (u) => u * u,
  abs: Math.abs,
  sqrt: Math.sqrt,
  cubic: (u) => u * u * u,
  exp2: (u) => Math.pow(2, u),
  ln: Math.log,
  reciprocal: (u) => 1 / u,
  sin: Math.sin,
  cos: Math.cos,
};

export type TransformParams = { a: number; b: number; c: number; d: number };
export type ParamName = keyof TransformParams;
export const PARAM_NAMES: readonly ParamName[] = ['a', 'b', 'c', 'd'];

/** Ponto de partida do jogador: a própria função base. */
export const IDENTITY: TransformParams = { a: 1, b: 1, c: 0, d: 0 };

/** Passo dos botões − e +, e o limite de cada parâmetro. */
export const PARAM_STEP = 0.5;
export const PARAM_LIMIT = 6;

/** a e b não podem ser zero: anulariam a função (a) ou o argumento (b). */
export const nonZero = (name: ParamName) => name === 'a' || name === 'b';

/** Próximo valor do parâmetro ao tocar em − ou +, pulando o zero de a e b. */
export function stepParam(name: ParamName, value: number, direction: 1 | -1): number {
  let next = Math.round((value + direction * PARAM_STEP) * 2) / 2;
  if (nonZero(name) && next === 0) next += direction * PARAM_STEP;
  return Math.max(-PARAM_LIMIT, Math.min(PARAM_LIMIT, next));
}

/** As 401 amostras de a · g(b(x − c)) + d na janela do jogo. */
export function sampleTransform(family: BaseFamily, { a, b, c, d }: TransformParams): Sample[] {
  const g = BASE[family];
  return sample((x) => a * g(b * (x - c)) + d);
}

export type TransformPuzzle = {
  family: BaseFamily;
  params: TransformParams;
  samples: Sample[];
};

const A_VALUES = [-2, -1, -0.5, 0.5, 2] as const;
const B_VALUES = [0.5, 1, 2] as const;
const SHIFTS = [-3, -2, -1, 0, 1, 2, 3] as const;

/** Sorteia um alvo jogável que não seja a própria função base. */
export function generateTransform(rng: Rng, family?: BaseFamily): TransformPuzzle {
  for (let i = 0; i < 200; i++) {
    const f = family ?? rng.pick(BASE_FAMILIES);
    const params: TransformParams = {
      a: rng.pick([...A_VALUES, 1]),
      b: rng.pick(B_VALUES),
      c: rng.pick(SHIFTS),
      d: rng.pick(SHIFTS),
    };
    const samples = sampleTransform(f, params);
    if (!checkPlayability(samples).ok) continue;
    // precisa mexer em algo: igual à base não é exercício
    if (compareSamples(samples, sampleTransform(f, IDENTITY)).correct) continue;
    return { family: f, params, samples };
  }
  throw new Error('nenhum alvo jogável no modo transformações');
}

/** Compara o palpite com o alvo pelas amostras: parâmetros diferentes podem dar a mesma curva. */
export function checkTransform(
  puzzle: TransformPuzzle,
  guess: TransformParams,
): Comparison & { samples: Sample[] } {
  const samples = sampleTransform(puzzle.family, guess);
  return { ...compareSamples(puzzle.samples, samples), samples };
}
