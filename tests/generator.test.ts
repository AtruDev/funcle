import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  SAMPLE_XS,
  checkPlayability,
  compileExpression,
  dailyLevel,
  dailyRng,
  evaluateParams,
  generateFunction,
  mulberry32,
  seedFromString,
  toExpression,
  type Family,
  type GeneratedFunction,
  type Level,
  type Params,
} from '../shared/index.ts';

const direct = evaluateParams;

function many(level: Level, count: number, seed = 1): GeneratedFunction[] {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => generateFunction(level, rng));
}

describe('PRNG', () => {
  it('mesma semente, mesma sequência', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('sementes diferentes dão sequências diferentes', () => {
    expect(mulberry32(1).next()).not.toBe(mulberry32(2).next());
  });

  it('fica em [0, 1) e int respeita os limites', () => {
    const rng = mulberry32(7);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const n = rng.int(-3, 3);
      expect(n).toBeGreaterThanOrEqual(-3);
      expect(n).toBeLessThanOrEqual(3);
      seen.add(n);
    }
    expect(seen.size).toBe(7);
  });

  it('seedFromString é estável', () => {
    expect(seedFromString('2026-12-08')).toBe(seedFromString('2026-12-08'));
    expect(seedFromString('2026-12-08')).not.toBe(seedFromString('2026-12-09'));
  });
});

describe('expressão canônica', () => {
  it.each<[Family, Params, string]>([
    ['line', { a: 2, c: 0, d: -1 }, '2x - 1'],
    ['line', { a: -1, c: 0, d: 0 }, '-x'],
    ['parabola', { a: -1, c: 2, d: 3 }, '-(x - 2)^2 + 3'],
    ['parabola', { a: 0.5, c: -1, d: 0 }, '0.5(x + 1)^2'],
    ['abs', { a: 1, c: -1, d: -2 }, 'abs(x + 1) - 2'],
    ['sqrt', { a: -2, c: 3, d: 1 }, '-2sqrt(x - 3) + 1'],
    ['cubic', { a: 0.5, c: 0, d: 0 }, '0.5x^3'],
    ['exp2', { a: 2, c: 1, d: -3 }, '2 * 2^(x - 1) - 3'],
    ['exp2', { a: -1, c: 0, d: 0 }, '-2^x'],
    ['exp', { a: 0.5, c: -1, d: 2 }, '0.5e^(x + 1) + 2'],
    ['ln', { a: 1, c: 2, d: 0 }, 'log(x - 2)'],
    ['reciprocal', { a: 1, c: 0, d: 1 }, '1/x + 1'],
    ['reciprocal', { a: -2, c: -1, d: 0 }, '-2/(x + 1)'],
    ['sin', { a: 2, b: 1, c: 0, d: 1 }, '2sin(x) + 1'],
    ['cos', { a: 1, b: 0.5, c: 0, d: -2 }, 'cos(0.5x) - 2'],
    ['polySin', { a: 1, b: 1, c: 0, d: 0, poly: { coef: 0.25, power: 2 } }, '0.25x^2 + sin(x)'],
    ['polyCos', { a: -2, b: 2, c: 0, d: 1, poly: { coef: -1, power: 1 } }, '-x - 2cos(2x) + 1'],
  ])('%s %j → %s', (family, params, expected) => {
    expect(toExpression(family, params)).toBe(expected);
  });

  it('recusa a = 0', () => {
    expect(() => toExpression('line', { a: 0, c: 0, d: 1 })).toThrow();
  });
});

describe.each(LEVELS)('nível %i', (level) => {
  const generated = many(level, 300, level * 1000);

  it('a expressão compila e dá os mesmos valores que os parâmetros', () => {
    for (const f of generated) {
      const compiled = compileExpression(f.expression);
      expect(compiled.ok, f.expression).toBe(true);
      f.samples.forEach((y, i) => {
        const x = SAMPLE_XS[i] as number;
        const expected = direct(f.family, f.params, x);
        if (y === null) expect(Number.isFinite(expected) && Math.abs(expected) <= 1e6).toBe(false);
        else expect(y).toBeCloseTo(expected, 9);
      });
    }
  });

  it('passa no filtro de jogabilidade', () => {
    for (const f of generated) {
      const p = checkPlayability(f.samples);
      expect(p.visibleFraction, f.expression).toBeGreaterThanOrEqual(0.3);
      expect(p.yRange, f.expression).toBeGreaterThanOrEqual(1);
    }
  });

  it('nunca anula a função', () => {
    for (const f of generated) expect(f.params.a).not.toBe(0);
  });

  it('varia: sorteia muitas funções diferentes', () => {
    const distinct = new Set(generated.map((f) => f.expression));
    expect(distinct.size).toBeGreaterThan(level === 1 ? 40 : level === 5 ? 60 : 100);
  });
});

describe('parâmetros por nível', () => {
  it('nível 1: só retas, a inteiro de −3 a 3 sem 0, d de −4 a 4', () => {
    for (const f of many(1, 300)) {
      expect(f.family).toBe('line');
      expect(Number.isInteger(f.params.a)).toBe(true);
      expect(Math.abs(f.params.a)).toBeLessThanOrEqual(3);
      expect(Math.abs(f.params.d)).toBeLessThanOrEqual(4);
    }
  });

  it('nível 2: parábolas com a em ±0,5, ±1, ±2', () => {
    const as = new Set(many(2, 300).map((f) => f.params.a));
    expect([...as].sort((x, y) => x - y)).toEqual([-2, -1, -0.5, 0.5, 1, 2]);
  });

  it('nível 3: sorteia abs, sqrt e x³', () => {
    const families = new Set(many(3, 300).map((f) => f.family));
    expect(families).toEqual(new Set(['abs', 'sqrt', 'cubic']));
  });

  it('nível 4: sorteia 2^x, e^x, ln e 1/x', () => {
    const families = new Set(many(4, 300).map((f) => f.family));
    expect(families).toEqual(new Set(['exp2', 'exp', 'ln', 'reciprocal']));
  });

  it('nível 5: seno e cosseno com a de 1 a 3, b em 0,5, 1 e 2, d de −2 a 2', () => {
    const fs = many(5, 300);
    expect(new Set(fs.map((f) => f.family))).toEqual(new Set(['sin', 'cos']));
    expect(new Set(fs.map((f) => f.params.a))).toEqual(new Set([1, 2, 3]));
    expect(new Set(fs.map((f) => f.params.b))).toEqual(new Set([0.5, 1, 2]));
    for (const f of fs) expect(Math.abs(f.params.d)).toBeLessThanOrEqual(2);
  });

  it('nível 6: polinômio mais seno ou cosseno', () => {
    const fs = many(6, 300);
    expect(new Set(fs.map((f) => f.family))).toEqual(new Set(['polySin', 'polyCos']));
    for (const f of fs) expect(f.params.poly?.coef).not.toBe(0);
    expect(new Set(fs.map((f) => f.params.poly?.power))).toEqual(new Set([1, 2]));
  });
});

describe('sorteio reproduzível', () => {
  it('mesma semente, mesma sequência de funções', () => {
    const a = many(2, 20, 99).map((f) => f.expression);
    const b = many(2, 20, 99).map((f) => f.expression);
    expect(a).toEqual(b);
  });

  it('não repete as rodadas recentes', () => {
    const rng = mulberry32(5);
    const recent: string[] = [];
    for (let i = 0; i < 100; i++) {
      const f = generateFunction(2, rng, { recent: recent.slice(-20) });
      expect(recent.slice(-20)).not.toContain(f.expression);
      recent.push(f.expression);
    }
  });

  it('nível 1 ainda acha função com 20 recentes excluídas', () => {
    const rng = mulberry32(11);
    const recent = many(1, 20, 3).map((f) => f.expression);
    expect(() => generateFunction(1, rng, { recent })).not.toThrow();
  });
});

describe('diário', () => {
  it('mesma data, mesma função para todos', () => {
    const a = generateFunction(2, dailyRng('2026-12-08'));
    const b = generateFunction(2, dailyRng('2026-12-08'));
    expect(a.expression).toBe(b.expression);
  });

  it('datas diferentes costumam dar funções diferentes', () => {
    const week = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'];
    const exprs = new Set(week.map((d) => generateFunction(2, dailyRng(d)).expression));
    expect(exprs.size).toBeGreaterThan(3);
  });

  it('nível sobe na semana: segunda 2, domingo 5', () => {
    expect(dailyLevel('2026-12-07')).toBe(2); // segunda
    expect(dailyLevel('2026-12-08')).toBe(2); // terça
    expect(dailyLevel('2026-12-09')).toBe(3); // quarta
    expect(dailyLevel('2026-12-10')).toBe(3); // quinta
    expect(dailyLevel('2026-12-11')).toBe(4); // sexta
    expect(dailyLevel('2026-12-12')).toBe(4); // sábado
    expect(dailyLevel('2026-12-13')).toBe(5); // domingo
  });

  it('recusa data inválida', () => {
    expect(() => dailyLevel('ontem')).toThrow();
  });
});

describe('filtro de jogabilidade', () => {
  const samplesOf = (expr: string) => {
    const c = compileExpression(expr);
    if (!c.ok) throw new Error(expr);
    return SAMPLE_XS.map((x) => c.fn(x)).map((y) => (Number.isFinite(y) ? y : null));
  };

  it('recusa gráfico quase todo fora da janela', () => {
    expect(checkPlayability(samplesOf('x^2 + 5')).ok).toBe(false);
    expect(checkPlayability(samplesOf('sqrt(x - 5)')).ok).toBe(false);
  });

  it('recusa o que parece uma reta horizontal', () => {
    expect(checkPlayability(samplesOf('0.01x + 2')).ok).toBe(false);
  });

  it('aceita um gráfico normal', () => {
    expect(checkPlayability(samplesOf('-(x - 2)^2 + 3')).ok).toBe(true);
  });
});
