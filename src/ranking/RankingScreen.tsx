import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addDays } from '@shared/daily.ts';
import { displayDate, displayDuration } from '../game/format.ts';
import { useAuth } from '../lib/auth.ts';
import { supabase } from '../lib/supabase.ts';
import { BOARDS, loadBoard, type Board, type BoardRows } from './api.ts';

type State = { board: Board; data: BoardRows | null; error: boolean };

export function RankingScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const ready = useAuth((s) => s.ready);
  const user = useAuth((s) => s.user);
  const profile = useAuth((s) => s.profile);
  const [board, setBoard] = useState<Board>('daily');
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (!ready || !supabase) return;
    let alive = true;
    loadBoard(board)
      .then((data) => alive && setState({ board, data, error: false }))
      .catch(() => alive && setState({ board, data: null, error: true }));
    return () => {
      alive = false;
    };
  }, [board, ready]);

  if (!supabase) {
    return (
      <main className="ranking">
        <p>{t('profile.offline')}</p>
        <a href="#" className="btn btn--ghost">
          {t('result.home')}
        </a>
      </main>
    );
  }

  const current = state?.board === board ? state : null;
  const data = current?.data ?? null;
  const listed = user && !user.is_anonymous && profile?.username;

  let period = '';
  if (data?.board === 'daily') period = displayDate(data.date, lang);
  else if (data) {
    period = t('ranking.week', {
      from: displayDate(data.week, lang),
      to: displayDate(addDays(data.week, 6), lang),
    });
  }

  return (
    <main className="ranking">
      <header className="game__top">
        <a href="#" className="game__back">
          ← Funcle
        </a>
        <span>{t('ranking.title')}</span>
        <span />
      </header>

      <div className="tabs" role="tablist" aria-label={t('ranking.title')}>
        {BOARDS.map((b) => (
          <button
            key={b}
            type="button"
            role="tab"
            aria-selected={b === board}
            className={`tabs__item${b === board ? ' tabs__item--on' : ''}`}
            onClick={() => setBoard(b)}
          >
            {t(`ranking.${b}`)}
          </button>
        ))}
      </div>

      <p className="ranking__about">
        {t(`ranking.${board}About`)}
        {period && <span className="ranking__period"> · {period}</span>}
      </p>

      {!current ? (
        <p className="game__status--muted">{t('game.loading')}</p>
      ) : current.error || !data ? (
        <p className="game__status--error">{t('ranking.error')}</p>
      ) : data.rows.length === 0 ? (
        <p className="ranking__empty">{t('ranking.empty')}</p>
      ) : (
        <ol className="ranking__list">
          {data.rows.map((row) => (
            <li
              key={`${row.rank}-${row.username}`}
              className={`ranking__row${row.is_me ? ' ranking__row--me' : ''}`}
            >
              <span className="ranking__rank">{row.rank}</span>
              <span className="ranking__name">{row.username}</span>
              <span className="ranking__score">
                {data.board === 'daily' && 'attempts' in row
                  ? `${t('game.attempts', { count: row.attempts })} · ${displayDuration(row.seconds)}`
                  : null}
                {data.board === 'weekly' && 'points' in row
                  ? t('game.points', { points: row.points })
                  : null}
                {data.board === 'infinite' && 'solved' in row
                  ? [
                      t('game.solved', { count: row.solved }),
                      row.hints > 0 ? t('ranking.hints', { count: row.hints }) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : null}
              </span>
            </li>
          ))}
        </ol>
      )}

      {ready && !listed && (
        <p className="ranking__join">
          {t(user?.is_anonymous ? 'ranking.joinAnonymous' : 'ranking.joinUsername')}{' '}
          <a href="#perfil">{t('ranking.joinLink')}</a>
        </p>
      )}
    </main>
  );
}
