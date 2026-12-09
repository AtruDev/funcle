import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DAILY_MAX_ATTEMPTS, proximitySquare } from '@shared/index.ts';
import { Countdown } from '../components/Countdown.tsx';
import { displayDate, displayExpression } from './format.ts';
import { dailyShareText, shareText, type ShareInput } from './share.ts';
import { totalPoints, totalSolved, useGame, type FinishedRound } from './store.ts';

type ShareState = 'copied' | 'error' | null;

/** Abre o compartilhar do celular ou copia o texto. */
function useShare() {
  const [shared, setShared] = useState<ShareState>(null);
  const share = async (text: string) => {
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
  return { shared, share };
}

function SharedNote({ shared }: { shared: ShareState }) {
  const { t } = useTranslation();
  return (
    <p className="result__shared" aria-live="polite">
      {shared ? t(`result.${shared === 'copied' ? 'copied' : 'shareError'}`) : ''}
    </p>
  );
}

export function ResultScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const game = useGame();
  const { history: rounds, start, mode } = game;
  const total = totalPoints(game);
  const solved = totalSolved(game);
  const { shared, share } = useShare();

  if (mode === 'daily' && rounds[0]) return <DailyResult round={rounds[0]} lang={lang} />;

  const onShare = () => {
    const input: ShareInput = {
      mode,
      rounds,
      total,
      solved,
      title: t(`modes.${mode}`),
      url: window.location.origin,
    };
    void share(shareText(input));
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
        <button type="button" className="btn btn--ghost" onClick={onShare}>
          {t('result.share')}
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void start(mode)}>
          {t('result.playAgain')}
        </button>
      </div>
      <SharedNote shared={shared} />
    </main>
  );
}

function DailyResult({ round, lang }: { round: FinishedRound; lang: 'pt' | 'en' }) {
  const { t } = useTranslation();
  const { shared, share } = useShare();
  const date = round.dailyDate ? displayDate(round.dailyDate, lang) : '';
  const solved = round.status === 'solved';

  const onShare = () =>
    void share(
      dailyShareText({
        round,
        maxAttempts: DAILY_MAX_ATTEMPTS,
        date,
        url: window.location.origin,
      }),
    );

  return (
    <main className="result result--daily">
      <h1>{t('daily.title', { date })}</h1>
      <p className="result__total">
        {solved
          ? t('daily.solved', { count: round.attempts, max: DAILY_MAX_ATTEMPTS })
          : t('daily.notSolved')}
      </p>

      <p className="daily-grid" role="img" aria-label={t('daily.gridLabel')}>
        {round.history.length > 0 ? round.history.map(proximitySquare).join('') : '⬛'}
      </p>

      <div className="game__answer">
        <span>{t('game.answer')}</span>
        <code>f(x) = {displayExpression(round.expression, lang)}</code>
      </div>

      <p className="result__next">
        {t('daily.next')} <Countdown />
      </p>

      <div className="result__actions">
        <a href="#" className="btn btn--ghost">
          {t('result.home')}
        </a>
        <a href="#ranking" className="btn btn--ghost">
          {t('ranking.title')}
        </a>
        <button type="button" className="btn btn--primary" onClick={onShare}>
          {t('result.share')}
        </button>
      </div>
      <SharedNote shared={shared} />
    </main>
  );
}
