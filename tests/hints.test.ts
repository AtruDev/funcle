import { describe, expect, it } from 'vitest';
import {
  HINT_COSTS,
  INFINITE_LIVES,
  compileExpression,
  computeHint,
  findRoots,
  hintCost,
  infiniteLevel,
  livesLeft,
  maxAttempts,
  mulberry32,
} from '../shared/index.ts';

const roots = (expr: string) => {
  const c = compileExpression(expr);
  if (!c.ok) throw new Error(expr);
  return findRoots(c.fn);
};

describe('raízes', () => {
  it.each<[string, number[]]>([
    ['2x - 1', [0.5]],
    ['x^2 - 4', [-2, 2]],
    ['-(x - 1)^2', [1]], // só encosta no zero
    ['(x + 2.5)^2', [-2.5]],
    ['sqrt(x + 2)', [-2]], // borda do domínio
    ['sqrt(x + 2) - 1', [-1]],
    ['abs(x - 1) - 2', [-1, 3]],
    ['1/x', []], // polo não é raiz
    ['1/(x - 1) + 1', [0]],
    ['log(x - 2)', [3]],
    ['e^x', []],
    ['x^2 + 1', []],
    ['0.5x^3', [0]],
    ['(x - 1)^3', [1]],
  ])('%s → %j', (expr, expected) => {
    const got = roots(expr);
    expect(got).toHaveLength(expected.length);
    got.forEach((r, i) => expect(r).toBeCloseTo(expected[i]!, 3));
  });

  it('seno: raízes múltiplas de π dentro da janela', () => {
    expect(roots('sin(x)').map((r) => Math.round(r * 1000) / 1000)).toEqual(
      [-3.1416, 0, 3.1416].map((r) => Math.round(r * 1000) / 1000),
    );
  });

  it('sem -0', () => {
    expect(Object.is(roots('x')[0], -0)).toBe(false);
  });
});

describe('dicas', () => {
  it('f(0)', () => {
    expect(computeHint('f0', '-(x - 2)^2 + 3', 'parabola')).toEqual({ kind: 'f0', value: -1 });
    expect(computeHint('f0', 'e^x', 'exp')).toEqual({ kind: 'f0', value: 1 });
    expect(computeHint('f0', 'log(x)', 'ln')).toEqual({ kind: 'f0', value: null });
    expect(computeHint('f0', 'sqrt(x - 1)', 'sqrt')).toEqual({ kind: 'f0', value: null });
    expect(computeHint('f0', '2 * 2^(x - 1)', 'exp2')).toEqual({ kind: 'f0', value: 1 });
  });

  it('família', () => {
    expect(computeHint('family', '2sin(x)', 'sin')).toEqual({ kind: 'family', family: 'sin' });
  });

  it('custo: cada dica conta uma vez', () => {
    expect(HINT_COSTS).toEqual({ f0: 10, roots: 15, family: 25 });
    expect(hintCost([])).toBe(0);
    expect(hintCost(['f0', 'family'])).toBe(35);
    expect(hintCost(['f0', 'f0'])).toBe(10);
  });
});

describe('infinito', () => {
  it('3 vidas e 6 tentativas', () => {
    expect(INFINITE_LIVES).toBe(3);
    expect(maxAttempts('infinite')).toBe(6);
    expect(maxAttempts('classic')).toBe(30);
    expect(livesLeft(0)).toBe(3);
    expect(livesLeft(3)).toBe(0);
    expect(livesLeft(5)).toBe(0);
  });

  it('o nível sobe a cada 2 acertos e depois varia entre 3 e 6', () => {
    const rng = mulberry32(1);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => infiniteLevel(s, rng))).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5,
    ]);
    const late = new Set(Array.from({ length: 200 }, (_, i) => infiniteLevel(10 + i, rng)));
    expect(late).toEqual(new Set([3, 4, 5, 6]));
  });
});
