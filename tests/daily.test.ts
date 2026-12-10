import { describe, expect, it } from 'vitest';
import {
  DAILY_MAX_ATTEMPTS,
  addDays,
  dailyDate,
  generateDaily,
  hintsAllowed,
  maxAttempts,
  nextDailyAt,
  proximitySquare,
  weekStart,
} from '../shared/index.ts';
import { displayDate, displayDuration } from '../src/game/format.ts';
import { dailyShareText } from '../src/game/share.ts';
import type { FinishedRound } from '../src/game/store.ts';

describe('calendário do diário (Brasília, UTC−3)', () => {
  it('o dia vira às 03:00 UTC', () => {
    expect(dailyDate(new Date('2026-12-10T02:59:59Z'))).toBe('2026-12-09');
    expect(dailyDate(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-10');
  });

  it('o próximo desafio sai na próxima meia-noite de Brasília', () => {
    expect(nextDailyAt(new Date('2026-12-09T22:00:00Z')).toISOString()).toBe(
      '2026-12-10T03:00:00.000Z',
    );
    // 01:00 UTC ainda é dia 9 em Brasília
    expect(nextDailyAt(new Date('2026-12-10T01:00:00Z')).toISOString()).toBe(
      '2026-12-10T03:00:00.000Z',
    );
  });

  it('soma dias atravessando mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('a semana começa na segunda', () => {
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // segunda
    expect(weekStart('2026-12-09')).toBe('2026-12-07'); // quarta
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // domingo
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });
});

describe('função do dia', () => {
  it('é a mesma para todo mundo na mesma data', () => {
    expect(generateDaily('2026-12-09').expression).toBe(generateDaily('2026-12-09').expression);
  });

  it('não repete os desafios recentes', () => {
    const today = generateDaily('2026-12-09').expression;
    expect(generateDaily('2026-12-09', [today]).expression).not.toBe(today);
  });

  it('segue o nível do dia da semana', () => {
    expect(generateDaily('2026-12-07').level).toBe(2); // segunda
    expect(generateDaily('2026-12-13').level).toBe(5); // domingo
  });

  it('tem 6 tentativas e nenhuma dica', () => {
    expect(maxAttempts('daily')).toBe(DAILY_MAX_ATTEMPTS);
    expect(DAILY_MAX_ATTEMPTS).toBe(6);
    expect(hintsAllowed('daily')).toBe(false);
    expect(hintsAllowed('classic')).toBe(true);
  });
});

describe('grade para compartilhar', () => {
  const round = (over: Partial<FinishedRound>): FinishedRound => ({
    level: 3,
    status: 'solved',
    attempts: 3,
    hintCost: 0,
    points: 60,
    expression: 'abs(x + 1) - 2',
    history: [
      { guess: 'x', proximity: 10, correct: false },
      { guess: 'abs(x)', proximity: 70, correct: false },
      { guess: 'abs(x + 1) - 2', proximity: 100, correct: true },
    ],
    dailyDate: '2026-12-09',
    ...over,
  });

  it('um quadradinho por tentativa, pela proximidade', () => {
    expect(proximitySquare({ correct: true, proximity: 100 })).toBe('🟩');
    expect(proximitySquare({ correct: false, proximity: 60 })).toBe('🟨');
    expect(proximitySquare({ correct: false, proximity: 30 })).toBe('🟧');
    expect(proximitySquare({ correct: false, proximity: 5 })).toBe('⬜');
  });

  it('não revela a função', () => {
    const text = dailyShareText({
      round: round({}),
      maxAttempts: 6,
      date: '09/12/2026',
      url: 'https://funcle.app',
    });
    expect(text).toBe('Funcle · 09/12/2026 · 3/6\n⬜🟨🟩\nhttps://funcle.app');
    expect(text).not.toContain('abs');
  });

  it('sem acerto mostra X/6', () => {
    const text = dailyShareText({
      round: round({ status: 'failed', attempts: 6 }),
      maxAttempts: 6,
      date: '2026-12-09',
      url: 'u',
    });
    expect(text.split('\n')[0]).toBe('Funcle · 2026-12-09 · X/6');
  });
});

describe('formatos', () => {
  it('data no jeito do idioma', () => {
    expect(displayDate('2026-12-09', 'pt')).toBe('09/12/2026');
    expect(displayDate('2026-12-09', 'en')).toBe('2026-12-09');
  });

  it('duração', () => {
    expect(displayDuration(42)).toBe('42 s');
    expect(displayDuration(187)).toBe('3:07');
    expect(displayDuration(3729)).toBe('1:02:09');
  });
});

describe('analytics', () => {
  it('cada tela vira uma página, sem query string', async () => {
    const { hashToPath } = await import('../src/lib/paths.ts');
    expect(hashToPath('')).toBe('/');
    expect(hashToPath('#')).toBe('/');
    expect(hashToPath('#diario')).toBe('/diario');
    expect(hashToPath('#perfil?code=abc')).toBe('/perfil');
  });
});
