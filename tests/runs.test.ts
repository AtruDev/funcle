import { describe, expect, it } from 'vitest';
import { SAMPLE_XS, checkGuess, sampleExpression } from '../shared/index.ts';
import { buildRuns } from '../src/graph/runs.ts';

describe('trechos da curva', () => {
  it('reta inteira na janela vira um trecho só', () => {
    const runs = buildRuns(SAMPLE_XS, sampleExpression('0.5x'));
    expect(runs).toHaveLength(1);
    expect(runs[0]?.points).toHaveLength(401);
  });

  it('1/x quebra em x = 0', () => {
    const runs = buildRuns(SAMPLE_XS, sampleExpression('1/x'));
    expect(runs).toHaveLength(2);
    expect(runs.every((r) => r.points.every((p) => p.x !== 0))).toBe(true);
  });

  it('polo entre dois pontos (1/(x − 0,5)) não vira linha vertical', () => {
    const runs = buildRuns(SAMPLE_XS, sampleExpression('1/(x - 0.5)'));
    for (const run of runs) {
      for (let i = 1; i < run.points.length; i++) {
        const a = run.points[i - 1]!;
        const b = run.points[i]!;
        expect(a.x < 0.5 && b.x > 0.5).toBe(false);
      }
    }
  });

  it('sqrt(x) só tem trecho em x ≥ 0', () => {
    const runs = buildRuns(SAMPLE_XS, sampleExpression('sqrt(x)'));
    expect(runs).toHaveLength(1);
    expect(runs[0]?.points[0]?.x).toBe(0);
  });

  it('parte fora da janela não é desenhada', () => {
    const runs = buildRuns(SAMPLE_XS, sampleExpression('x^2'));
    const xs = runs.flatMap((r) => r.points.map((p) => p.x));
    expect(Math.min(...xs)).toBeGreaterThan(-3);
    expect(Math.max(...xs)).toBeLessThan(3);
  });

  it('separa o trecho que coincide do que não coincide', () => {
    const target = sampleExpression('x');
    const result = checkGuess('abs(x)', target);
    if (!result.ok) throw new Error();
    const runs = buildRuns(SAMPLE_XS, result.samples, result.near);
    const near = runs.filter((r) => r.near);
    const far = runs.filter((r) => !r.near);
    expect(near.length).toBeGreaterThan(0);
    expect(far.length).toBeGreaterThan(0);
    expect(near.every((r) => r.points.every((p) => p.x > -0.05))).toBe(true); // |x| − x < 0,1 só perto de 0
  });
});
