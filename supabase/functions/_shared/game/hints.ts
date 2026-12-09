import { compileExpression, type RealFn } from './expression.ts';
import type { Family } from './generator.ts';
import type { HintKind } from './scoring.ts';
import { MAX_ABS_VALUE, SAMPLE_XS } from './window.ts';

/** O que cada dica revela. */
export type HintData =
  | { kind: 'f0'; value: number | null }
  | { kind: 'roots'; roots: number[] }
  | { kind: 'family'; family: Family };

/** Casas decimais das dicas: o bastante para digitar, sem expor ruído de ponto flutuante. */
const round4 = (v: number) => {
  const r = Math.round(v * 1e4) / 1e4;
  return Object.is(r, -0) ? 0 : r;
};

/** f(x), ou null onde não está definida (mesma regra do validador). */
function valueAt(fn: RealFn, x: number): number | null {
  const y = fn(x);
  return Number.isFinite(y) && Math.abs(y) <= MAX_ABS_VALUE ? y : null;
}

const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const ZERO = 1e-6;

/** Bissecção entre dois x com f de sinais opostos. */
function bisectSign(fn: RealFn, lo: number, hi: number): number {
  const sLo = sign(fn(lo));
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const v = fn(mid);
    if (sign(v) === sLo) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Bissecção da borda do domínio: lo fora, hi dentro. Devolve o x mais perto da borda. */
function bisectEdge(fn: RealFn, outside: number, inside: number): number {
  for (let i = 0; i < 80; i++) {
    const mid = (outside + inside) / 2;
    if (valueAt(fn, mid) === null) outside = mid;
    else inside = mid;
  }
  return inside;
}

/** Mínimo de |f| entre a e b (razão áurea): acha raízes que só encostam no zero. */
function minAbs(fn: RealFn, a: number, b: number): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  for (let i = 0; i < 100; i++) {
    if (Math.abs(fn(c)) < Math.abs(fn(d))) b = d;
    else a = c;
    c = b - g * (b - a);
    d = a + g * (b - a);
  }
  return (a + b) / 2;
}

/**
 * Raízes de f dentro da janela, arredondadas em 4 casas.
 * Acha as que cruzam o zero, as que só encostam (vértice da parábola em y = 0)
 * e as que ficam na borda do domínio (sqrt(x + 2) em x = −2). Polos (1/x) não contam.
 */
export function findRoots(fn: RealFn): number[] {
  const xs = SAMPLE_XS;
  const ys = xs.map((x) => valueAt(fn, x));
  const found: number[] = [];
  const accept = (x: number) => {
    const y = fn(x);
    if (Number.isFinite(y) && Math.abs(y) < ZERO) found.push(x);
  };

  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    const y = ys[i] ?? null;
    const prev = i > 0 ? (ys[i - 1] ?? null) : null;
    const next = i + 1 < xs.length ? (ys[i + 1] ?? null) : null;

    if (y === null) {
      // borda do domínio: indefinido → definido (ou o contrário)
      if (next !== null && i + 1 < xs.length) accept(bisectEdge(fn, x, xs[i + 1]!));
      if (prev !== null && i > 0) accept(bisectEdge(fn, x, xs[i - 1]!));
      continue;
    }
    if (y === 0) {
      found.push(x);
      continue;
    }
    // cruza o zero entre x e o próximo ponto
    if (next !== null && next !== 0 && sign(next) !== sign(y)) {
      accept(bisectSign(fn, x, xs[i + 1]!));
    }
    // encosta no zero: mínimo local de |f| perto de 0, sem trocar de sinal
    if (
      prev !== null &&
      next !== null &&
      Math.abs(y) < 0.05 &&
      Math.abs(y) <= Math.abs(prev) &&
      Math.abs(y) <= Math.abs(next) &&
      sign(prev) === sign(y) &&
      sign(next) === sign(y)
    ) {
      accept(minAbs(fn, xs[i - 1]!, xs[i + 1]!));
    }
  }

  const sorted = found.map(round4).sort((a, b) => a - b);
  return sorted.filter((x, i) => i === 0 || x - sorted[i - 1]! > 1e-3);
}

/** Calcula a dica a partir do segredo da rodada (só no servidor, ou no modo local). */
export function computeHint(kind: HintKind, expression: string, family: Family): HintData {
  const compiled = compileExpression(expression);
  if (!compiled.ok) throw new Error(`expressão inválida no segredo: ${expression}`);
  switch (kind) {
    case 'f0': {
      const v = valueAt(compiled.fn, 0);
      return { kind, value: v === null ? null : round4(v) };
    }
    case 'roots':
      return { kind, roots: findRoots(compiled.fn) };
    case 'family':
      return { kind, family };
  }
}
