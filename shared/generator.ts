import { compileExpression } from './expression.ts';
import { mulberry32, seedFromString, type Rng } from './prng.ts';
import { sample, type Sample } from './validate.ts';
import { WINDOW } from './window.ts';

/** Família da função base g. É o que a dica "revelar a família" mostra. */
export type Family =
  | 'line'
  | 'parabola'
  | 'abs'
  | 'sqrt'
  | 'cubic'
  | 'exp2'
  | 'exp'
  | 'ln'
  | 'reciprocal'
  | 'sin'
  | 'cos'
  | 'polySin'
  | 'polyCos';

export const FAMILIES: readonly Family[] = [
  'line',
  'parabola',
  'abs',
  'sqrt',
  'cubic',
  'exp2',
  'exp',
  'ln',
  'reciprocal',
  'sin',
  'cos',
  'polySin',
  'polyCos',
];

export const isFamily = (s: unknown): s is Family =>
  typeof s === 'string' && (FAMILIES as readonly string[]).includes(s);

export type Level = 1 | 2 | 3 | 4 | 5 | 6;
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5, 6];

export const isLevel = (n: unknown): n is Level =>
  typeof n === 'number' && (LEVELS as readonly number[]).includes(n);

/** Termo polinomial do nível 6: coef · x^power. */
export type PolyTerm = { coef: number; power: 1 | 2 };

/**
 * f(x) = a · g(b(x − c)) + d. O b (esticar em x) só aparece em seno e cosseno (padrão 1).
 * No nível 6 entra também um termo polinomial: f(x) = poly(x) + a · trig(b·x) + d.
 */
export type Params = { a: number; b?: number; c: number; d: number; poly?: PolyTerm };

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
const NONZERO_INT_2 = [-2, -1, 1, 2] as const;
const HALF_TO_TWO = [-2, -1, -0.5, 0.5, 1, 2] as const;
const HALF_TO_ONE = [-1, -0.5, 0.5, 1] as const;
const ONE_TO_THREE = [1, 2, 3] as const;
const STRETCH = [0.5, 1, 2] as const;
const SHIFT_2 = range(-2, 2);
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

  // 4: 2^x, e^x, ln(x) e 1/x; a, c e d pequenos
  4: (rng) => {
    const family = rng.pick(['exp2', 'exp', 'ln', 'reciprocal'] as const);
    const a = rng.pick(
      family === 'reciprocal' ? NONZERO_INT_2 : family === 'exp' ? HALF_TO_ONE : HALF_TO_TWO,
    );
    return { family, params: { a, c: rng.pick(SHIFT_3), d: rng.pick(SHIFT_3) } };
  },

  // 5: seno e cosseno; a de 1 a 3, b em 0,5, 1 e 2, d de −2 a 2
  5: (rng) => ({
    family: rng.pick(['sin', 'cos'] as const),
    params: { a: rng.pick(ONE_TO_THREE), b: rng.pick(STRETCH), c: 0, d: rng.pick(SHIFT_2) },
  }),

  // 6: soma de duas bases, um termo polinomial e um trigonométrico: x²/4 + sen(x)
  6: (rng) => {
    const power = rng.pick([1, 2] as const);
    const coef = rng.pick(power === 1 ? HALF_TO_ONE : ([-0.5, -0.25, 0.25, 0.5] as const));
    return {
      family: rng.pick(['polySin', 'polyCos'] as const),
      params: {
        a: rng.pick(NONZERO_INT_2),
        b: rng.pick([1, 2] as const),
        c: 0,
        d: rng.pick(SHIFT_2),
        poly: { coef, power },
      },
    };
  },
};

// ---------- expressão canônica ----------

const num = (n: number) => String(n);

/** "x", "x - 2" ou "x + 3" */
function shifted(c: number): string {
  if (c === 0) return 'x';
  return c > 0 ? `x - ${num(c)}` : `x + ${num(-c)}`;
}

/** "x", "2x" ou "0.5x": o b de seno e cosseno. */
function stretched(b: number): string {
  return b === 1 ? 'x' : `${num(b)}x`;
}

/** Corpo do termo, sem o coeficiente: "(x - 1)^2", "sqrt(x + 2)", "sin(2x)". */
function baseTerm(family: Family, c: number, b: number): string {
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
    case 'exp2':
      return `2^${wrapped}`;
    case 'exp':
      return `e^${wrapped}`;
    case 'ln':
      // no mathjs (e no validador), log é o logaritmo natural; a tela mostra "ln"
      return `log(${inner})`;
    case 'reciprocal':
      return `1/${wrapped}`;
    case 'sin':
    case 'polySin':
      return `sin(${stretched(b)})`;
    case 'cos':
    case 'polyCos':
      return `cos(${stretched(b)})`;
  }
}

/** Coeficiente na frente do termo: "" para 1, "-" para −1, "2" para 2. */
function withCoef(coef: number, body: string): string {
  // 1/x: o coeficiente vai no numerador ("2/x", "-1/(x - 1)")
  if (body.startsWith('1/')) return coef === 1 ? body : `${num(coef)}${body.slice(1)}`;
  if (coef === 1) return body;
  if (coef === -1) return `-${body}`;
  // "2 * 2^x": colado viraria "22^x"
  if (/^\d/.test(body)) return `${num(coef)} * ${body}`;
  return `${num(coef)}${body}`;
}

/** Junta termos com " + " e " - ", do jeito que uma pessoa escreveria. */
function joinTerms(terms: string[], d: number): string {
  let expr = terms[0] ?? '';
  for (const t of terms.slice(1)) expr += t.startsWith('-') ? ` - ${t.slice(1)}` : ` + ${t}`;
  if (d > 0) expr += ` + ${num(d)}`;
  if (d < 0) expr += ` - ${num(-d)}`;
  return expr;
}

/** Monta "a·g(x − c) + d" do jeito que uma pessoa escreveria: "-(x - 2)^2 + 3", "2x - 1". */
export function toExpression(family: Family, { a, b = 1, c, d, poly }: Params): string {
  if (a === 0) throw new Error('a = 0 anula a função');
  if (b === 0) throw new Error('b = 0 anula a função');
  const main = withCoef(a, baseTerm(family, c, b));

  if (family === 'polySin' || family === 'polyCos') {
    if (!poly || poly.coef === 0) throw new Error('nível 6 precisa do termo polinomial');
    const polyBody = poly.power === 1 ? 'x' : 'x^2';
    return joinTerms([withCoef(poly.coef, polyBody), main], d);
  }
  return joinTerms([main], d);
}

/** Valor de f(x) calculado direto dos parâmetros, sem passar pela expressão (testes). */
export function evaluateParams(
  family: Family,
  { a, b = 1, c, d, poly }: Params,
  x: number,
): number {
  const u = x - c;
  const g: Record<Family, () => number> = {
    line: () => u,
    parabola: () => u * u,
    cubic: () => u * u * u,
    abs: () => Math.abs(u),
    sqrt: () => Math.sqrt(u),
    exp2: () => Math.pow(2, u),
    exp: () => Math.exp(u),
    ln: () => Math.log(u),
    reciprocal: () => 1 / u,
    sin: () => Math.sin(b * x),
    cos: () => Math.cos(b * x),
    polySin: () => Math.sin(b * x),
    polyCos: () => Math.cos(b * x),
  };
  const polyValue = poly ? poly.coef * Math.pow(x, poly.power) : 0;
  return polyValue + a * g[family]() + d;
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
  if (!draw) throw new Error(`nível ${level} não existe`);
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
export function dailyLevel(date: string): Level {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (Number.isNaN(weekday)) throw new Error(`data inválida: ${date}`);
  return DAILY_LEVEL_BY_WEEKDAY[weekday] ?? 2;
}

/** Rng do diário: a semente é a data, então todo mundo recebe a mesma função. */
export function dailyRng(date: string): Rng {
  return mulberry32(seedFromString(`funcle:${date}`));
}

/** Função do desafio do dia: a mesma para todos, sem repetir os desafios recentes. */
export function generateDaily(date: string, recent: Iterable<string> = []): GeneratedFunction {
  return generateFunction(dailyLevel(date), dailyRng(date), { recent });
}
