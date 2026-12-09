import { describe, expect, it } from 'vitest';
import { CLASSIC_LEVELS, checkGuess, roundPoints, sampleExpression } from '../shared/index.ts';
import { displayExpression } from '../src/game/format.ts';
import { applyKey, keyboardLayout, type Field } from '../src/game/keyboard.ts';

const at = (text: string, caret = text.length): Field => ({ text, start: caret, end: caret });

describe('pontuação', () => {
  it('100 na primeira, cai 20 por tentativa, mínimo 20', () => {
    expect(roundPoints(1)).toBe(100);
    expect(roundPoints(2)).toBe(80);
    expect(roundPoints(4)).toBe(40);
    expect(roundPoints(5)).toBe(20);
    expect(roundPoints(12)).toBe(20);
  });

  it('desconta as dicas', () => {
    expect(roundPoints(1, 25)).toBe(75);
    expect(roundPoints(3, 50)).toBe(20);
  });

  it('recusa tentativas inválidas', () => {
    expect(() => roundPoints(0)).toThrow();
  });

  it('partida local tem 5 rodadas e a dificuldade não cai', () => {
    expect(CLASSIC_LEVELS).toHaveLength(5);
    for (let i = 1; i < CLASSIC_LEVELS.length; i++) {
      expect(CLASSIC_LEVELS[i]!).toBeGreaterThanOrEqual(CLASSIC_LEVELS[i - 1]!);
    }
  });
});

describe('teclado na tela', () => {
  it('insere no cursor', () => {
    expect(applyKey(at('2 + 1', 1), { kind: 'insert', text: 'x' })).toEqual(at('2x + 1', 2));
  });

  it('substitui a seleção', () => {
    expect(applyKey({ text: 'abc', start: 0, end: 2 }, { kind: 'insert', text: 'x' })).toEqual(
      at('xc', 1),
    );
  });

  it('função entra com parêntese aberto e o cursor dentro', () => {
    expect(applyKey(at('2'), { kind: 'insert', text: 'sen(' })).toEqual(at('2sen('));
  });

  it('⌫ apaga um caractere', () => {
    expect(applyKey(at('2x'), { kind: 'backspace' })).toEqual(at('2'));
    expect(applyKey(at(''), { kind: 'backspace' })).toEqual(at(''));
  });

  it('⌫ apaga a função inteira', () => {
    expect(applyKey(at('2sen('), { kind: 'backspace' })).toEqual(at('2'));
    expect(applyKey(at('√('), { kind: 'backspace' })).toEqual(at(''));
    expect(applyKey(at('ln('), { kind: 'backspace' })).toEqual(at(''));
  });

  it('⌫ apaga a seleção', () => {
    expect(applyKey({ text: 'x^2', start: 1, end: 3 }, { kind: 'backspace' })).toEqual(at('x'));
  });

  it('setas movem o cursor sem passar das pontas', () => {
    expect(applyKey(at('ab', 0), { kind: 'left' })).toEqual(at('ab', 0));
    expect(applyKey(at('ab', 2), { kind: 'right' })).toEqual(at('ab', 2));
    expect(applyKey(at('ab', 1), { kind: 'left' })).toEqual(at('ab', 0));
  });

  it('limpar esvazia', () => {
    expect(applyKey(at('x^2'), { kind: 'clear' })).toEqual(at(''));
  });

  it.each(['pt', 'en'] as const)(
    'tudo que o teclado (%s) digita é entendido pelo validador',
    (lang) => {
      const target = sampleExpression('x');
      for (const row of keyboardLayout(lang)) {
        for (const key of row) {
          if (key.action.kind !== 'insert') continue;
          const t = key.action.text;
          // completa a tecla numa expressão válida
          const expr = t.endsWith('(')
            ? `${t}x)`
            : /^[\d.,]$/.test(t)
              ? `2${t}5x`
              : /^[+−×÷^]$/.test(t)
                ? `x${t}2`
                : t === ')'
                  ? '(x)'
                  : t;
          const r = checkGuess(expr, target);
          expect(r.ok, `${lang}: ${t} → ${expr}`).toBe(true);
        }
      }
    },
  );

  it('o mesmo palpite digitado pelo teclado acerta', () => {
    let f = at('');
    const keys = ['−', '0', ',', '5', '√(', 'x', '+', '3', ')', '+', '1'];
    for (const k of keys) f = applyKey(f, { kind: 'insert', text: k });
    expect(f.text).toBe('−0,5√(x+3)+1');
    const r = checkGuess(f.text, sampleExpression('-0.5sqrt(x + 3) + 1'));
    expect(r.ok && r.correct).toBe(true);
  });
});

describe('exibição da expressão', () => {
  it('português', () => {
    expect(displayExpression('-0.5sqrt(x - 3) + 1', 'pt')).toBe('−0,5√(x − 3) + 1');
    expect(displayExpression('2sin(x)', 'pt')).toBe('2sen(x)');
  });

  it('inglês', () => {
    expect(displayExpression('-0.5(x + 1)^2', 'en')).toBe('−0.5(x + 1)^2');
  });

  it('o texto exibido também é aceito como palpite', () => {
    for (const expr of ['-0.5sqrt(x - 3) + 1', '-(x - 2)^2 + 3', '2abs(x + 1) - 2', '0.5x^3']) {
      for (const lang of ['pt', 'en'] as const) {
        const r = checkGuess(displayExpression(expr, lang), sampleExpression(expr));
        expect(r.ok && r.correct, `${lang}: ${expr}`).toBe(true);
      }
    }
  });
});
