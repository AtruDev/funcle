import { describe, expect, it } from 'vitest';
import {
  SAMPLE_COUNT,
  SAMPLE_XS,
  checkGuess,
  compileExpression,
  normalize,
  sampleExpression,
} from '../shared/index.ts';

/** Confere o palpite contra o alvo e devolve o resultado (falha se não compilar). */
function judge(target: string, guess: string) {
  const result = checkGuess(guess, sampleExpression(target));
  if (!result.ok) throw new Error(`palpite não compilou: ${guess} (${result.error.code})`);
  return result;
}

describe('amostragem', () => {
  it('tem 401 pontos de −6 a 6 com passo 0,03', () => {
    expect(SAMPLE_XS).toHaveLength(SAMPLE_COUNT);
    expect(SAMPLE_XS[0]).toBe(-6);
    expect(SAMPLE_XS[400]).toBe(6);
    expect(SAMPLE_XS[201]).toBeCloseTo(0.03, 12);
  });

  it('amostra x = 0 exato', () => {
    expect(SAMPLE_XS[200]).toBe(0);
    expect(Object.is(SAMPLE_XS[200], -0)).toBe(false);
  });

  it('acerta os meios inteiros exatos (polos em x = c)', () => {
    expect(SAMPLE_XS[250]).toBe(1.5);
    expect(SAMPLE_XS[100]).toBe(-3);
  });
});

describe('normalização', () => {
  it.each([
    ['2,5x', '2.5x'],
    ['sen(x)', 'sin(x)'],
    ['tg(x)', 'tan(x)'],
    ['ln(x)', 'log(x)'],
    ['raiz(x)', 'sqrt(x)'],
    ['√x', 'sqrt(x)'],
    ['√(x+1)', 'sqrt(x+1)'],
    ['√2x', 'sqrt(2)x'],
    ['π', 'pi'],
    ['x² − 1', 'x^2 - 1'],
    ['2×x ÷ 3', '2*x / 3'],
    ['|x - 1|', 'abs(x - 1)'],
    ['sen x', 'sin(x)'],
    ['sen 2x', 'sin(2x)'],
    ['2sen(x)', '2sin(x)'],
    ['3tg(x) + 2ln(x)', '3tan(x) + 2log(x)'],
    ['0,5raiz(x)', '0.5sqrt(x)'],
    ['2 sen x', '2 sin(x)'],
    ['2sen x', '2sin(x)'],
    ['ln x + 1', 'log(x) + 1'],
    ['f(x) = 2x - 1', '2x - 1'],
    ['y = x', 'x'],
    ['  X^2  ', 'x^2'],
  ])('%s → %s', (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });

  it('não mexe em nomes que só começam igual', () => {
    expect(normalize('sinx')).toBe('sinx');
  });
});

describe('lista branca', () => {
  it.each(['2x - 1', 'x(x + 1)', '3(x+1)', '(x+1)(x-1)', 'e^x', '2^(x-1) - 3', 'pi x', 'abs(x)'])(
    'aceita %s',
    (expr) => {
      expect(compileExpression(expr).ok).toBe(true);
    },
  );

  it.each([
    ['y + 1', 'unknownSymbol'],
    ['sinx', 'unknownSymbol'],
    ['floor(x)', 'unknownFunction'],
    ['log(x, 2)', 'syntax'],
    ['x = 2', 'forbidden'],
    ['[1, 2]', 'syntax'],
    ['"x"', 'forbidden'],
    ['x!', 'forbidden'],
    ['x mod 2', 'forbidden'],
    ['f(x) := x', 'syntax'],
    ['import(x)', 'unknownFunction'],
    ['', 'empty'],
    ['   ', 'empty'],
  ])('recusa %s (%s)', (expr, code) => {
    const result = compileExpression(expr);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  it('recusa texto longo demais', () => {
    const result = compileExpression('x+'.repeat(150) + 'x');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('tooLong');
  });

  it('recusa árvore grande demais', () => {
    const result = compileExpression('x+'.repeat(90) + 'x');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('tooLong');
  });
});

describe('casos difíceis', () => {
  it('formas equivalentes: (x+1)^2 e x^2+2x+1', () => {
    expect(judge('(x+1)^2', 'x^2+2x+1').correct).toBe(true);
  });

  it('formas equivalentes: transformação escrita de outro jeito', () => {
    expect(judge('-(x - 2)^2 + 3', '-x^2 + 4x - 1').correct).toBe(true);
    expect(judge('2^(x - 1) - 3', '0,5 · 2^x - 3').correct).toBe(true);
  });

  it('domínio diferente: alvo sqrt(x), palpite sqrt(abs(x)) é recusado', () => {
    const r = judge('sqrt(x)', 'sqrt(abs(x))');
    expect(r.correct).toBe(false);
    // os valores batem onde x ≥ 0: metade dos pontos considerados
    expect(r.proximity).toBeGreaterThan(45);
    expect(r.proximity).toBeLessThan(55);
  });

  it('resultado complexo conta como indefinido', () => {
    const r = sampleExpression('sqrt(x)');
    expect(r[0]).toBeNull(); // x = −6
    expect(r[200]).toBe(0); // x = 0
    const cube = sampleExpression('x^(1/3)');
    expect(cube[0]).toBeNull(); // (−6)^(1/3) seria complexo no mathjs
    expect(sampleExpression('log(x)')[100]).toBeNull(); // ln(−3)
  });

  it('sqrt(x) e sqrt(x) com forma diferente coincidem, inclusive no domínio', () => {
    expect(judge('sqrt(x)', 'x^0.5').correct).toBe(true);
  });

  it('assíntota: 1/x em x = 0 fica indefinido e 1/x é aceito', () => {
    const t = sampleExpression('1/x');
    expect(t[200]).toBeNull();
    expect(judge('1/x', '1/x').correct).toBe(true);
    expect(judge('1/x', 'x^(-1)').correct).toBe(true);
  });

  it('assíntota: ln(x) em x = 0 fica indefinido', () => {
    expect(sampleExpression('ln(x)')[200]).toBeNull();
    expect(judge('ln(x)', 'log(x)').correct).toBe(true);
  });

  it('assíntota fora da origem: polo exato em x = 1,5', () => {
    expect(sampleExpression('1/(x - 1.5)')[250]).toBeNull();
    expect(judge('1/(x - 1.5)', '2/(2x - 3)').correct).toBe(true);
  });

  it('valores acima de 1.000.000 contam como indefinidos', () => {
    const r = sampleExpression('e^(3x)'); // e^18 ≈ 6,5e7 em x = 6
    expect(r[400]).toBeNull();
    expect(r[0]).not.toBeNull();
  });

  it('assíntota não derruba formas equivalentes de 1/x deslocada', () => {
    expect(judge('1/(x+1) - 2', '(-2x - 1)/(x + 1)').correct).toBe(true);
  });

  it('periódicas: sen(x) e sen(x + 2pi)', () => {
    expect(judge('sin(x)', 'sen(x + 2π)').correct).toBe(true);
    expect(judge('cos(x)', 'sin(x + pi/2)').correct).toBe(true);
  });

  it('coincide só na janela: diferença fora de [−6, 6] é aceita', () => {
    // para x < 10, abs(x − 10) = 10 − x, então o palpite é igual a x na janela
    expect(judge('x', 'x + abs(x - 10) - (10 - x)').correct).toBe(true);
  });

  it('erro de digitação: volta erro de sintaxe, sem resultado', () => {
    for (const typo of ['2(x', 'x +', '*x', 'sin()']) {
      const r = checkGuess(typo, sampleExpression('x'));
      expect(r.ok, typo).toBe(false);
    }
  });

  it('sen x sem parênteses é entendido', () => {
    expect(judge('sin(x)', 'sen x').correct).toBe(true);
    expect(judge('2sin(x) + 1', '2 sen x + 1').correct).toBe(true);
  });
});

describe('proximidade', () => {
  it('é 100 quando acerta', () => {
    expect(judge('x^2', 'x*x').proximity).toBe(100);
  });

  it('é 0 quando está longe em todo lugar', () => {
    expect(judge('x', 'x + 5').proximity).toBe(0);
  });

  it('cresce conforme o palpite se aproxima', () => {
    const far = judge('2x - 1', 'x').proximity;
    const close = judge('2x - 1', '2x - 1.05').proximity;
    expect(close).toBeGreaterThan(far);
    expect(judge('2x - 1', '2x - 1.05').correct).toBe(false);
  });

  it('marca os pontos que coincidem', () => {
    // abs(x) e x coincidem só em x ≥ 0
    const r = judge('x', 'abs(x)');
    expect(r.near[0]).toBe(false);
    expect(r.near[300]).toBe(true);
  });

  it('palpite sem domínio nenhum não ganha proximidade', () => {
    expect(judge('sqrt(x)', 'sqrt(-x - 100)').proximity).toBe(0);
  });
});

describe('tolerância', () => {
  it('aceita diferença de arredondamento', () => {
    expect(judge('x/3', '0.333333333333x').correct).toBe(true);
  });

  it('recusa diferença pequena mas real', () => {
    expect(judge('x', '1.001x').correct).toBe(false);
    expect(judge('x^2', 'x^2 + 0.001').correct).toBe(false);
  });
});
