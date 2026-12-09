import type { Level } from './generator.ts';
import type { Rng } from './prng.ts';

/** Modos que o servidor já sabe jogar. */
export type Mode = 'classic' | 'infinite' | 'daily';
export const MODES: readonly Mode[] = ['classic', 'infinite', 'daily'];
export const isMode = (s: unknown): s is Mode =>
  typeof s === 'string' && (MODES as readonly string[]).includes(s);

/** Pontos de uma rodada acertada: cai 20 por tentativa extra e pelo custo das dicas, mínimo 20. */
export function roundPoints(attempts: number, hintCost = 0): number {
  if (!Number.isInteger(attempts) || attempts < 1)
    throw new Error(`tentativas inválidas: ${attempts}`);
  return Math.max(20, 100 - 20 * (attempts - 1) - hintCost);
}

/** Máximo de tentativas por rodada no clássico (o servidor usa o mesmo limite). */
export const MAX_ATTEMPTS_PER_ROUND = 30;

/** Rodadas do clássico e o nível de cada uma: a dificuldade sobe a cada rodada. */
export const CLASSIC_LEVELS = [1, 2, 3, 4, 5] as const satisfies readonly Level[];

// ---------- infinito ----------

/** Vidas do infinito. Pular ou esgotar as tentativas custa uma. */
export const INFINITE_LIVES = 3;
/** Tentativas por rodada no infinito. */
export const INFINITE_MAX_ATTEMPTS = 6;

/** Tentativas do desafio do dia. */
export const DAILY_MAX_ATTEMPTS = 6;

/** Tentativas por rodada em cada modo. */
export function maxAttempts(mode: Mode): number {
  if (mode === 'infinite') return INFINITE_MAX_ATTEMPTS;
  if (mode === 'daily') return DAILY_MAX_ATTEMPTS;
  return MAX_ATTEMPTS_PER_ROUND;
}

/** No diário não há dicas: o ranking compara só tentativas e tempo. */
export const hintsAllowed = (mode: Mode): boolean => mode !== 'daily';

/**
 * Nível da próxima rodada do infinito, pelos acertos até agora:
 * sobe um nível a cada 2 acertos (1 → 5); depois do 10º acerto, sorteia entre 3 e 6.
 */
export function infiniteLevel(solved: number, rng: Rng): Level {
  if (solved < 10) return (1 + Math.floor(solved / 2)) as Level;
  return rng.pick([3, 4, 5, 6] as const);
}

/** Vidas que sobram depois das rodadas perdidas (puladas ou sem acerto). */
export function livesLeft(lost: number): number {
  return Math.max(0, INFINITE_LIVES - lost);
}

// ---------- dicas ----------

export type HintKind = 'f0' | 'roots' | 'family';
export const HINT_KINDS: readonly HintKind[] = ['f0', 'roots', 'family'];
export const isHintKind = (s: unknown): s is HintKind =>
  typeof s === 'string' && (HINT_KINDS as readonly string[]).includes(s);

/** Custo de cada dica, descontado dos pontos da rodada. */
export const HINT_COSTS: Record<HintKind, number> = { f0: 10, roots: 15, family: 25 };

/** Custo total das dicas usadas (cada dica conta uma vez). */
export function hintCost(kinds: Iterable<HintKind>): number {
  let total = 0;
  for (const k of new Set(kinds)) total += HINT_COSTS[k];
  return total;
}
