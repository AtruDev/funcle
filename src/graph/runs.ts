import { WINDOW, type Sample } from '@shared/index.ts';

export type Point = { x: number; y: number };

/** Trecho contínuo da curva, em coordenadas do gráfico. */
export type Run = {
  points: Point[];
  /** Trecho em que o palpite coincide com o alvo (pinta de verde). */
  near: boolean;
};

const above = (y: number) => y > WINDOW.max;
const below = (y: number) => y < WINDOW.min;

/**
 * Decide se o segmento entre dois pontos vizinhos deve ser desenhado.
 * Não desenha quando a curva "pula" de um lado da janela para o outro:
 * é uma assíntota entre os pontos, como em 1/(x − 0,5).
 * Também pula segmentos inteiros fora da janela, do mesmo lado.
 */
function drawable(y1: number, y2: number): boolean {
  if ((above(y1) && below(y2)) || (below(y1) && above(y2))) return false;
  if ((above(y1) && above(y2)) || (below(y1) && below(y2))) return false;
  return true;
}

/**
 * Quebra as amostras em trechos contínuos para desenhar.
 * Pontos indefinidos (null) quebram a curva. Com `near`, cada trecho também
 * é separado entre "coincide" e "não coincide".
 */
export function buildRuns(
  xs: readonly number[],
  samples: readonly Sample[],
  near?: readonly boolean[],
): Run[] {
  const runs: Run[] = [];
  let current: Run | null = null;

  for (let i = 0; i < samples.length - 1; i++) {
    const y1 = samples[i] ?? null;
    const y2 = samples[i + 1] ?? null;
    const x1 = xs[i];
    const x2 = xs[i + 1];

    if (y1 === null || y2 === null || x1 === undefined || x2 === undefined || !drawable(y1, y2)) {
      current = null;
      continue;
    }

    const isNear = near ? Boolean(near[i] && near[i + 1]) : false;
    if (current && current.near === isNear) {
      current.points.push({ x: x2, y: y2 });
    } else {
      current = {
        near: isNear,
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ],
      };
      runs.push(current);
    }
  }

  return runs;
}
