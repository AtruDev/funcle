import type { FinishedRound, Mode } from './store.ts';

export type ShareInput = {
  mode: Mode;
  rounds: readonly FinishedRound[];
  total: number;
  solved: number;
  /** Nome do modo no idioma do jogador. */
  title: string;
  url: string;
};

/** Um quadradinho por rodada: verde de primeira, amarelo com mais tentativas, preto sem acerto. */
export function roundSquare(r: FinishedRound): string {
  if (r.status !== 'solved') return '⬛';
  return r.attempts === 1 && r.hintCost === 0 ? '🟩' : '🟨';
}

/** Texto para compartilhar o resultado, sem revelar as funções. */
export function shareText({ mode, rounds, total, solved, title, url }: ShareInput): string {
  const score = mode === 'infinite' ? `${solved} ✓` : `${total}/${rounds.length * 100}`;
  return `Funcle · ${title} · ${score}\n${rounds.map(roundSquare).join('')}\n${url}`;
}
