import { useEffect, useMemo, useState } from 'react';
import {
  LEVELS,
  checkGuess,
  generateFunction,
  mulberry32,
  randomSeed,
  type Level,
} from '@shared/index.ts';
import { GraphCanvas } from './GraphCanvas.tsx';

/**
 * Página de teste do canvas (abre em /#grafico). Temporária:
 * vira a tela de jogo no próximo passo da fase 1.
 */
export function GraphDemo() {
  const [level, setLevel] = useState<Level>(2);
  const [seed, setSeed] = useState(() => randomSeed());
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [reveal, setReveal] = useState(false);

  const target = useMemo(() => generateFunction(level, mulberry32(seed)), [level, seed]);

  // preview ao vivo com 200 ms de atraso
  useEffect(() => {
    const id = setTimeout(() => setDebounced(text), 200);
    return () => clearTimeout(id);
  }, [text]);

  const result = useMemo(
    () => (debounced.trim() ? checkGuess(debounced, target.samples) : null),
    [debounced, target],
  );

  const newRound = () => {
    setSeed(randomSeed());
    setText('');
    setDebounced('');
    setReveal(false);
  };

  return (
    <main className="demo">
      <h1>Canvas · teste</h1>
      <GraphCanvas
        label="Gráfico da função alvo"
        target={target.samples}
        guess={result?.ok ? result.samples : null}
        near={result?.ok ? result.near : null}
      />

      <label className="demo__field">
        <span>f(x) =</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="ex.: -(x - 2)^2 + 3"
        />
      </label>

      <p className="demo__status" aria-live="polite">
        {result === null && 'Digite um palpite.'}
        {result &&
          !result.ok &&
          `Erro: ${result.error.code}${result.error.detail ? ` (${result.error.detail})` : ''}`}
        {result?.ok && (result.correct ? 'Acertou!' : `Proximidade: ${result.proximity}%`)}
      </p>

      <div className="demo__row">
        <select value={level} onChange={(e) => setLevel(Number(e.target.value) as Level)}>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              Nível {l}
            </option>
          ))}
        </select>
        <button onClick={newRound}>Nova função</button>
        <button onClick={() => setReveal((r) => !r)}>{reveal ? 'Esconder' : 'Revelar'}</button>
      </div>
      {reveal && <p className="demo__answer">{target.expression}</p>}
    </main>
  );
}
