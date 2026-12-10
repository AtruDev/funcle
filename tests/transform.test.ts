import { describe, expect, it } from 'vitest';
import {
  BASE_FAMILIES,
  IDENTITY,
  PARAM_LIMIT,
  checkTransform,
  generateTransform,
  mulberry32,
  sampleTransform,
  stepParam,
} from '../shared/index.ts';

describe('modo transformações', () => {
  it('acerta com os parâmetros do alvo', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 50; i++) {
      const puzzle = generateTransform(rng);
      expect(checkTransform(puzzle, puzzle.params).correct).toBe(true);
    }
  });

  it('o alvo nunca é a própria função base', () => {
    const rng = mulberry32(11);
    for (const family of BASE_FAMILIES) {
      const puzzle = generateTransform(rng, family);
      expect(checkTransform(puzzle, IDENTITY).correct).toBe(false);
    }
  });

  it('aceita outros parâmetros que dão a mesma curva', () => {
    const rng = mulberry32(3);
    const puzzle = generateTransform(rng, 'parabola');
    // a·(b(x − c))² = (a·b²)·(x − c)²
    const { a, b, c, d } = puzzle.params;
    expect(checkTransform(puzzle, { a: a * b * b, b: 1, c, d }).correct).toBe(true);
    // |b(x − c)| = |−b(x − c)|
    const abs = generateTransform(rng, 'abs');
    expect(checkTransform(abs, { ...abs.params, b: -abs.params.b }).correct).toBe(true);
  });

  it('recusa curva com domínio diferente', () => {
    const rng = mulberry32(5);
    const puzzle = generateTransform(rng, 'sqrt');
    expect(checkTransform(puzzle, { ...puzzle.params, b: -puzzle.params.b }).correct).toBe(false);
  });

  it('a função base é a·g(b(x − c)) + d com a = b = 1 e c = d = 0', () => {
    const samples = sampleTransform('parabola', IDENTITY);
    expect(samples[200]).toBe(0); // x = 0
    expect(samples[300]).toBeCloseTo(9); // x = 3
  });

  it('os botões pulam o zero de a e b e respeitam o limite', () => {
    expect(stepParam('a', 0.5, -1)).toBe(-0.5);
    expect(stepParam('b', -0.5, 1)).toBe(0.5);
    expect(stepParam('c', 0.5, -1)).toBe(0);
    expect(stepParam('d', PARAM_LIMIT, 1)).toBe(PARAM_LIMIT);
    expect(stepParam('a', -PARAM_LIMIT, -1)).toBe(-PARAM_LIMIT);
  });
});
