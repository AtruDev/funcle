import { SAMPLE_XS, WINDOW, type Sample } from '@shared/index.ts';
import { buildRuns, type Point, type Run } from './runs.ts';

export type GraphData = {
  target?: readonly Sample[] | null;
  guess?: readonly Sample[] | null;
  /** Por ponto: o palpite coincide com o alvo. */
  near?: readonly boolean[] | null;
  /** Pontos destacados (dicas: f(0), raízes). */
  markers?: readonly Point[];
};

export type Palette = {
  background: string;
  grid: string;
  axis: string;
  label: string;
  target: string;
  guess: string;
  match: string;
};

/** Lê as cores dos tokens CSS, para o gráfico seguir o tema claro ou escuro. */
export function readPalette(el: Element): Palette {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    background: v('--graph-bg', '#ffffff'),
    grid: v('--graph-grid', '#e2e8f0'),
    axis: v('--graph-axis', '#475569'),
    label: v('--muted', '#64748b'),
    target: v('--target', '#1d4ed8'),
    guess: v('--guess', '#ea580c'),
    match: v('--match', '#16a34a'),
  };
}

const SPAN = WINDOW.max - WINDOW.min;

/** Desenha o gráfico inteiro num canvas de `size` × `size` pixels CSS. */
export function drawGraph(
  ctx: CanvasRenderingContext2D,
  size: number,
  data: GraphData,
  palette: Palette,
): void {
  const px = (x: number) => ((x - WINDOW.min) / SPAN) * size;
  const py = (y: number) => ((WINDOW.max - y) / SPAN) * size;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, size, size);

  // grade: uma linha por unidade
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.grid;
  ctx.beginPath();
  for (let k = WINDOW.min + 1; k < WINDOW.max; k++) {
    if (k === 0) continue;
    const gx = Math.round(px(k)) + 0.5;
    const gy = Math.round(py(k)) + 0.5;
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, size);
    ctx.moveTo(0, gy);
    ctx.lineTo(size, gy);
  }
  ctx.stroke();

  // eixos
  const ox = Math.round(px(0)) + 0.5;
  const oy = Math.round(py(0)) + 0.5;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.axis;
  ctx.beginPath();
  ctx.moveTo(ox, 0);
  ctx.lineTo(ox, size);
  ctx.moveTo(0, oy);
  ctx.lineTo(size, oy);
  ctx.stroke();

  // números nos pares
  const fontSize = Math.max(10, Math.round(size / 42));
  ctx.fillStyle = palette.label;
  ctx.font = `${fontSize}px system-ui, sans-serif`;
  for (let k = WINDOW.min + 2; k < WINDOW.max; k += 2) {
    if (k === 0) continue;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(k).replace('-', '−'), px(k), oy + 4);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(k).replace('-', '−'), ox - 5, py(k));
  }

  const strokeRuns = (runs: Run[]) => {
    for (const run of runs) {
      ctx.beginPath();
      run.points.forEach((p, i) =>
        i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y)),
      );
      ctx.stroke();
    }
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  ctx.clip();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // alvo: azul, grosso, contínuo
  if (data.target) {
    ctx.strokeStyle = palette.target;
    ctx.lineWidth = Math.max(3, size / 110);
    ctx.setLineDash([]);
    strokeRuns(buildRuns(SAMPLE_XS, data.target));
  }

  // palpite: laranja tracejado; onde coincide, verde contínuo
  if (data.guess) {
    const runs = buildRuns(SAMPLE_XS, data.guess, data.near ?? undefined);
    const width = Math.max(2, size / 180);

    ctx.strokeStyle = palette.guess;
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.setLineDash([width * 3.5, width * 2.5]);
    strokeRuns(runs.filter((r) => !r.near));

    ctx.strokeStyle = palette.match;
    ctx.lineWidth = width * 1.2;
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    strokeRuns(runs.filter((r) => r.near));
  }

  // marcadores de dica
  if (data.markers?.length) {
    const r = Math.max(4, size / 90);
    for (const m of data.markers) {
      ctx.beginPath();
      ctx.arc(px(m.x), py(m.y), r, 0, Math.PI * 2);
      ctx.fillStyle = palette.background;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = palette.target;
      ctx.stroke();
    }
  }

  ctx.restore();
}
