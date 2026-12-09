import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { displayExpression } from './format.ts';
import { shareText, type ShareInput } from './share.ts';
import { totalPoints, totalSolved, useGame } from './store.ts';

export function ResultScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const game = useGame();
  const { history: rounds, start, mode } = game;
  const total = totalPoints(game);
  const solved = totalSolved(game);
  const [shared, setShared] = useState<'copied' | 'error' | null>(null);

  const share = async () => {
    const input: ShareInput = {
      mode,
      rounds,
      total,
      solved,
      title: t(`modes.${mode}`),
      url: window.location.origin,
    };
    const text = shareText(input);
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setShared('copied');
    } catch (err) {
      // o jogador fechou a janela de compartilhar: não é erro
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setShared('error');
    }
  };

  return (
    <main className="result">
      <h1>{t(mode === 'infinite' ? 'result.titleInfinite' : 'result.title')}</h1>
      <p className="result__total">
        {mode === 'infinite'
          ? t('result.solved', { count: solved })
          : t('result.total', { points: total, max: rounds.length * 100 })}
      </p>

      <ol className="result__list">
        {rounds.map((r, i) => (
          <li key={i} className={`result__item result__item--${r.status}`}>
            <span className="result__level">{t('game.level', { level: r.level })}</span>
            <code>{displayExpression(r.expression, lang)}</code>
            <span className="result__points">
              {r.status === 'solved'
                ? [
                    t('game.attempts', { count: r.attempts }),
                    r.hintCost > 0 ? t('result.hints', { cost: r.hintCost }) : null,
                    mode === 'classic' ? `+${r.points}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : t(`result.${r.status}`)}
            </span>
          </li>
        ))}
      </ol>

      <div className="result__actions">
        <a href="#" className="btn btn--ghost">
          {t('result.home')}
        </a>
        <button type="button" className="btn btn--ghost" onClick={() => void share()}>
          {t('result.share')}
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void start(mode)}>
          {t('result.playAgain')}
        </button>
      </div>
      <p className="result__shared" aria-live="polite">
        {shared ? t(`result.${shared === 'copied' ? 'copied' : 'shareError'}`) : ''}
      </p>
    </main>
  );
}
