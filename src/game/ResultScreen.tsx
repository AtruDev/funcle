import { useTranslation } from 'react-i18next';
import { displayExpression } from './format.ts';
import { totalPoints, useGame } from './store.ts';

export function ResultScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const game = useGame();
  const { history: rounds, start } = game;
  const total = totalPoints(game);

  return (
    <main className="result">
      <h1>{t('result.title')}</h1>
      <p className="result__total">
        {t('result.total', { points: total, max: rounds.length * 100 })}
      </p>

      <ol className="result__list">
        {rounds.map((r, i) => (
          <li key={i} className={`result__item result__item--${r.status}`}>
            <span className="result__level">{t('game.level', { level: r.level })}</span>
            <code>{displayExpression(r.expression, lang)}</code>
            <span className="result__points">
              {r.status === 'solved'
                ? `${t('game.attempts', { count: r.attempts })} · +${r.points}`
                : t(`result.${r.status}`)}
            </span>
          </li>
        ))}
      </ol>

      <div className="result__actions">
        <a href="#" className="btn btn--ghost">
          {t('result.home')}
        </a>
        <button type="button" className="btn btn--primary" onClick={() => void start()}>
          {t('result.playAgain')}
        </button>
      </div>
    </main>
  );
}
