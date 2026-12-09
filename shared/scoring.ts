/** Pontos de uma rodada acertada: cai 20 por tentativa extra e pelo custo das dicas, mínimo 20. */
export function roundPoints(attempts: number, hintCost = 0): number {
  if (!Number.isInteger(attempts) || attempts < 1)
    throw new Error(`tentativas inválidas: ${attempts}`);
  return Math.max(20, 100 - 20 * (attempts - 1) - hintCost);
}

/** Máximo de tentativas por rodada (o servidor usa o mesmo limite). */
export const MAX_ATTEMPTS_PER_ROUND = 30;

/** Rodadas de uma partida local e o nível de cada uma: a dificuldade sobe. */
export const CLASSIC_LEVELS = [1, 2, 2, 3, 3] as const;
