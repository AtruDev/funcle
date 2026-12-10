import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IDENTITY,
  PARAM_NAMES,
  checkTransform,
  generateTransform,
  mulberry32,
  nonZero,
  randomSeed,
  stepParam,
  type BaseFamily,
  type ParamName,
  type TransformParams,
} from '@shared/index.ts';
import { displayNumber } from '../game/format.ts';
import { GraphCanvas } from '../graph/GraphCanvas.tsx';

type Lang = 'pt' | 'en';

/** A função base escrita como na escola. */
const BASE_TEXT: Record<BaseFamily, Record<Lang, string>> = {
  parabola: { pt: 'x²', en: 'x²' },
  abs: { pt: '|x|', en: '|x|' },
  sqrt: { pt: '√x', en: '√x' },
  cubic: { pt: 'x³', en: 'x³' },
  exp2: { pt: '2ˣ', en: '2ˣ' },
  ln: { pt: 'ln x', en: 'ln x' },
  reciprocal: { pt: '1/x', en: '1/x' },
  sin: { pt: 'sen x', en: 'sin x' },
  cos: { pt: 'cos x', en: 'cos x' },
};

/** "f(x) = 2 · g(0,5(x − 1)) + 3", com os valores atuais. */
function formula({ a, b, c, d }: TransformParams, lang: Lang): string {
  const n = (v: number) => displayNumber(v, lang);
  const inner = c === 0 ? 'x' : c > 0 ? `x − ${n(c)}` : `x + ${n(-c)}`;
  const arg = b === 1 ? inner : c === 0 ? `${n(b)}x` : `${n(b)}(${inner})`;
  const coef = a === 1 ? '' : a === -1 ? '−' : `${n(a)} · `;
  const shift = d === 0 ? '' : d > 0 ? ` + ${n(d)}` : ` − ${n(-d)}`;
  return `f(x) = ${coef}g(${arg})${shift}`;
}

export function TransformScreen() {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const [rng] = useState(() => mulberry32(randomSeed()));
  const [puzzle, setPuzzle] = useState(() => generateTransform(rng));
  const [params, setParams] = useState<TransformParams>(IDENTITY);
  const [revealed, setRevealed] = useState(false);
  const [solvedCount, setSolvedCount] = useState(0);

  const check = useMemo(() => checkTransform(puzzle, params), [puzzle, params]);
  const solved = check.correct;

  const step = (name: ParamName, direction: 1 | -1) => {
    setParams((p) => ({ ...p, [name]: stepParam(name, p[name], direction) }));
  };

  const next = () => {
    if (solved && !revealed) setSolvedCount((n) => n + 1);
    setPuzzle(generateTransform(rng));
    setParams(IDENTITY);
    setRevealed(false);
  };

  const reveal = () => {
    setRevealed(true);
    setParams(puzzle.params);
  };

  return (
    <main className="game transform">
      <header className="game__top">
        <a href="#" className="game__back">
          ← Funcle
        </a>
        <span>{t('modes.transform')}</span>
        <span className="game__score">{t('game.solved', { count: solvedCount })}</span>
      </header>

      <GraphCanvas
        label={t('transform.graphLabel')}
        target={puzzle.samples}
        guess={check.samples}
        near={check.near}
      />

      <div className="game__panel">
        <p className="transform__base">
          g(x) = <strong>{BASE_TEXT[puzzle.family][lang]}</strong>
          <span className="transform__family"> · {t(`families.${puzzle.family}`)}</span>
        </p>
        <p className="transform__formula">{formula(params, lang)}</p>

        <div className="params" role="group" aria-label={t('transform.params')}>
          {PARAM_NAMES.map((name) => (
            <div key={name} className="params__row">
              <span className="params__name">{name}</span>
              <span className="params__about">{t(`transform.${name}`)}</span>
              <div className="params__stepper">
                <button
                  type="button"
                  className="kbd__key params__btn"
                  aria-label={t('transform.less', { name })}
                  onClick={() => step(name, -1)}
                  disabled={revealed}
                >
                  −
                </button>
                <output className="params__value" aria-live="polite">
                  {displayNumber(params[name], lang)}
                </output>
                <button
                  type="button"
                  className="kbd__key params__btn"
                  aria-label={t('transform.more', { name })}
                  onClick={() => step(name, 1)}
                  disabled={revealed}
                >
                  +
                </button>
              </div>
              {nonZero(name) && <span className="sr-only">{t('transform.nonZero')}</span>}
            </div>
          ))}
        </div>

        <p className={`game__status game__status--${solved ? 'ok' : 'muted'}`} aria-live="polite">
          {revealed
            ? t('transform.revealed')
            : solved
              ? t('transform.solved')
              : t('transform.match', { value: Math.round(check.proximity) })}
        </p>

        <div className="game__actions">
          {solved ? (
            <button type="button" className="btn btn--primary btn--wide" onClick={next}>
              {t('transform.next')}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn--ghost" onClick={reveal}>
                {t('transform.reveal')}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setParams(IDENTITY)}>
                {t('transform.reset')}
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
