import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { displayNumber } from '../game/format.ts';
import { supabase } from '../lib/supabase.ts';

export type Stats = {
  rounds: number;
  solved: number;
  avgAttempts: number | null;
  families: { family: string; solved: number; total: number }[];
  dailyStreak: number;
  bestDailyStreak: number;
  bestClassic: number | null;
  bestInfinite: number | null;
};

/** Estatísticas do jogador (função my_stats no banco). */
export function StatsSection({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'pt';
  const [state, setState] = useState<{ id: string; stats: Stats | null; error: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    void supabase.rpc('my_stats').then(({ data, error }) => {
      if (alive) setState({ id: userId, stats: (data as Stats | null) ?? null, error: !!error });
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  const current = state?.id === userId ? state : null;
  if (!current) return <p className="game__status--muted">{t('game.loading')}</p>;
  if (current.error || !current.stats) {
    return <p className="game__status--error">{t('stats.error')}</p>;
  }
  const s = current.stats;
  if (s.rounds === 0) return <p className="stats__empty">{t('stats.empty')}</p>;

  const rate = Math.round((s.solved / s.rounds) * 100);
  const tiles: { label: string; value: string }[] = [
    { label: t('stats.rounds'), value: String(s.rounds) },
    { label: t('stats.rate'), value: `${rate}%` },
    {
      label: t('stats.avgAttempts'),
      value: s.avgAttempts === null ? '—' : displayNumber(s.avgAttempts, lang),
    },
    { label: t('stats.dailyStreak'), value: String(s.dailyStreak) },
    { label: t('stats.bestDailyStreak'), value: String(s.bestDailyStreak) },
    { label: t('stats.bestClassic'), value: s.bestClassic === null ? '—' : String(s.bestClassic) },
    {
      label: t('stats.bestInfinite'),
      value: s.bestInfinite === null ? '—' : String(s.bestInfinite),
    },
  ];

  return (
    <section className="stats" aria-labelledby="stats-title">
      <h2 id="stats-title">{t('stats.title')}</h2>
      <dl className="stats__tiles">
        {tiles.map((tile) => (
          <div key={tile.label} className="stats__tile">
            <dt>{tile.label}</dt>
            <dd>{tile.value}</dd>
          </div>
        ))}
      </dl>

      {s.families.length > 0 && (
        <>
          <h3>{t('stats.byFamily')}</h3>
          <ul className="stats__families">
            {s.families.map((f) => (
              <li key={f.family} className="stats__family">
                <span>{t(`families.${f.family}`, f.family)}</span>
                <span className="stats__bar" aria-hidden="true">
                  <span style={{ width: `${(f.solved / f.total) * 100}%` }} />
                </span>
                <span className="stats__count">
                  {f.solved}/{f.total}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
