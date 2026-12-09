/**
 * Calendário do desafio do dia. O dia vira à meia-noite de Brasília.
 * O Brasil não tem mais horário de verão, então Brasília é sempre UTC−3.
 */

const BRASILIA_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Data do desafio ("2026-12-09") no fuso de Brasília. */
export function dailyDate(now: Date = new Date()): string {
  return new Date(now.getTime() - BRASILIA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Soma dias a uma data "AAAA-MM-DD". */
export function addDays(date: string, days: number): string {
  const t = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(t)) throw new Error(`data inválida: ${date}`);
  return new Date(t + days * DAY_MS).toISOString().slice(0, 10);
}

/** Quando sai o próximo desafio: a próxima meia-noite de Brasília (03:00 UTC). */
export function nextDailyAt(now: Date = new Date()): Date {
  return new Date(Date.parse(`${addDays(dailyDate(now), 1)}T00:00:00Z`) + BRASILIA_OFFSET_MS);
}

/** Segunda-feira da semana da data (a semana do ranking vai de segunda a domingo). */
export function weekStart(date: string): string {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(date, -((weekday + 6) % 7));
}

/** Quadradinho de uma tentativa do diário, pela proximidade. */
export function proximitySquare(attempt: { correct: boolean; proximity: number }): string {
  if (attempt.correct) return '🟩';
  if (attempt.proximity >= 60) return '🟨';
  if (attempt.proximity >= 25) return '🟧';
  return '⬜';
}
