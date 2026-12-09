import { compileExpression } from './expression.ts';
import { mulberry32, seedFromString, type Rng } from './prng.ts';
import { sample, type Sample } from './validate.ts';
import { WINDOW } from './window.ts';

/** Família da função base g. É o que a dica "revelar a família" mostra. */
export type Family = 'line' | 'parabola' | 'abs' | 'sqrt' | 'cubic';

export type Level = 1 | 2 | 3;
export const LEVELS: readonly Level[] = [1, 2, 3];

/** f(x) = a · g(x − c) + d. O b (esticar em x) entra no nível 5, com seno e cosseno. */
export type Params = { a: number; c: number; d: number };

export type GeneratedFunction = {
  level: Level;
  family: Family;
  params: Params;
  /** Expressão canônica, aceita por compileExpression. É o segredo da rodada. */
  expression: string;
  /** Os 401 pontos do alvo. É o que o cliente recebe para desenhar. */
  samples: Sample[];
};

export type GenerateOptions = {
  /** Expressões das últimas rodadas do jogador; nenhuma delas é sorteada de novo. */
  recent?: Iterable<string>;
};

// ---------- parâmetros por nível ----------

const range = (min: number, max: number) =>
  Array.from({ length: max - min + 1 }, (_, i) => min + i);

const NONZERO_INT_3 = [-3, -2, -1, 1, 2, 3] as const;
const HALF_TO_TWO = [-2, -1, -0.5, 0.5, 1, 2] as const;
const HALF_TO_ONE = [-1, -0.5, 0.5, 1] as const;
const SHIFT_3 = range(-3, 3);
const SHIFT_4 = range(-4, 4);

type Draw = (rng: Rng) => { family: Family; params: Params };

const DRAWS: Record<Level, Draw> = {
  // 1: reta, a de −3 a 3 sem 0, d de −4 a 4
  1: (rng) => ({
    family: 'line',
    params: { a: rng.pick(NONZERO_INT_3), c: 0, d: rng.pick(SHIFT_4) },
  }),

  // 2: parábola, a em ±0,5, ±1, ±2; c e d de −3 a 3
  2: (rng) => ({
    family: 'parabola',
    params: { a: rng.pick(HALF_TO_TWO), c: rng.pick(SHIFT_3), d: rng.pick(SHIFT_3) },
  }),

  // 3: abs, sqrt ou x³; a, c e d pequenos (x³ cresce rápido, então a vai só até 1)
  3: (rng) => {
    const family = rng.pick(['abs', 'sqrt', 'cubic'] as const);
    const a = rng.pick(family === 'cubic' ? HALF_TO_ONE : HALF_TO_TWO);
    return { family, params: { a, c: rng.pick(SHIFT_3), d: rng.pick(SHIFT_3) } };
  },
};

// ---------- expressão canônica ----------

const num = (n: number) => String(n);

/** "x", "x - 2" ou "x + 3" */
function shifted(c: number): string {
  if (c === 0) return 'x';
  return c > 0 ? `x - ${num(c)}` : `x + ${num(-c)}`;
}

/** g(x − c) já escrita, sem o a e o d. */
function baseTerm(family: Family, c: number): string {
  const inner = shifted(c);
  const wrapped = c === 0 ? 'x' : `(${inner})`;
  switch (family) {
    case 'line':
      return wrapped;
    case 'parabola':
      return `${wrapped}^2`;
    case 'cubic':
      return `${wrapped}^3`;
    case 'abs':
      return `abs(${inner})`;
    case 'sqrt':
      return `sqrt(${inner})`;
  }
}

/** Monta "a·g(x − c) + d" do jeito que uma pessoa escreveria: "-(x - 2)^2 + 3", "2x - 1". */
export function toExpression(family: Family, { a, c, d }: Params): string {
  if (a === 0) throw new Error('a = 0 anula a função');
  const term = baseTerm(family, c);
  const coef = a === 1 ? '' : a === -1 ? '-' : num(a);
  let expr = `${coef}${term}`;
  if (d > 0) expr += ` + ${num(d)}`;
  if (d < 0) expr += ` - ${num(-d)}`;
  return expr;
}

// ---------- filtro de jogabilidade ----------

/** Pelo menos esta fração dos pontos tem que aparecer na janela. */
export const MIN_VISIBLE_FRACTION = 0.3;
/** Diferença mínima entre o maior e o menor y visível. */
export const MIN_VISIBLE_Y_RANGE = 1;

export type Playability = { ok: boolean; visibleFraction: number; yRange: number };

/** Confere se o gráfico é bom de jogar: aparece o bastante e não parece uma reta horizontal. */
export function checkPlayability(samples: readonly Sample[]): Playability {
  let visible = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const y of samples) {
    if (y === null || y < WINDOW.min || y > WINDOW.max) continue;
    visible++;
    if (y < min) min = y;
    if (y > max) max = y;
  }
  const visibleFraction = samples.length === 0 ? 0 : visible / samples.length;
  const yRange = visible === 0 ? 0 : max - min;
  return {
    ok: visibleFraction >= MIN_VISIBLE_FRACTION && yRange >= MIN_VISIBLE_Y_RANGE,
    visibleFraction,
    yRange,
  };
}

// ---------- sorteio ----------

const MAX_TRIES = 200;

/**
 * Sorteia uma função do nível, descartando gráficos ruins de jogar e as rodadas recentes.
 * Com o mesmo rng (mesma semente), devolve sempre a mesma função.
 */
export function generateFunction(
  level: Level,
  rng: Rng,
  options: GenerateOptions = {},
): GeneratedFunction {
  const draw = DRAWS[level];
  if (!draw) throw new Error(`nível ${level} ainda não existe`);
  const recent = new Set(options.recent ?? []);

  for (let i = 0; i < MAX_TRIES; i++) {
    const { family, params } = draw(rng);
    const expression = toExpression(family, params);
    if (recent.has(expression)) continue;

    const compiled = compileExpression(expression);
    if (!compiled.ok) throw new Error(`gerador montou expressão inválida: ${expression}`);
    const samples = sample(compiled.fn);
    if (!checkPlayability(samples).ok) continue;

    return { level, family, params, expression, samples };
  }
  throw new Error(`nenhuma função jogável no nível ${level} após ${MAX_TRIES} tentativas`);
}

// ---------- desafio diário ----------

/** Nível do diário pelo dia da semana: segunda 2 … domingo 5. Índice = getUTCDay(). */
const DAILY_LEVEL_BY_WEEKDAY = [5, 2, 2, 3, 3, 4, 4] as const;

/** "2026-12-08" → nível do dia. A data já vem no fuso de Brasília. */
export function dailyLevel(date: string): number {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (Number.isNaN(weekday)) throw new Error(`data inválida: ${date}`);
  return DAILY_LEVEL_BY_WEEKDAY[weekday] ?? 2;
}

/** Rng do diário: a semente é a data, então todo mundo recebe a mesma função. */
export function dailyRng(date: string): Rng {
  return mulberry32(seedFromString(`funcle:${date}`));
}
