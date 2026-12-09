/** Janela fixa de todas as rodadas: x e y de −6 a 6. */
export const WINDOW = { min: -6, max: 6 } as const;

/** Quantidade de pontos amostrados na janela (passo 0,03). */
export const SAMPLE_COUNT = 401;

/**
 * Os 401 valores de x, de −6 a 6 com passo 0,03.
 * A conta parte de inteiros, então x = 0 (i = 200) sai exato.
 */
export const SAMPLE_XS: readonly number[] = Array.from(
  { length: SAMPLE_COUNT },
  (_, i) => ((i - 200) * 3) / 100,
);

/** Acima disso em valor absoluto, o ponto conta como indefinido (assíntota). */
export const MAX_ABS_VALUE = 1_000_000;
