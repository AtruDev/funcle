import { useEffect, useRef, useState } from 'react';
import { drawGraph, readPalette, type GraphData } from './draw.ts';

type Props = GraphData & {
  /** Descrição para leitores de tela. */
  label: string;
};

/** Gráfico quadrado, que ocupa a largura do contêiner e segue o tema. */
export function GraphCanvas({ label, target, guess, near, markers }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const [themeTick, setThemeTick] = useState(0);

  // acompanha a largura do contêiner
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize(Math.floor(entry.contentRect.width));
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  // redesenha quando o sistema troca entre claro e escuro
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setThemeTick((t) => t + 1);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGraph(ctx, size, { target, guess, near, markers }, readPalette(canvas));
  }, [size, target, guess, near, markers, themeTick]);

  return (
    <div ref={wrapRef} className="graph">
      <canvas ref={canvasRef} role="img" aria-label={label} style={{ width: size, height: size }} />
    </div>
  );
}
