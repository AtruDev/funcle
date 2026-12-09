import { Suspense, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, type Language } from './i18n';

// carregada sob demanda: traz o mathjs, que a página inicial não precisa
const GameScreen = lazy(() =>
  import('./game/GameScreen.tsx').then((m) => ({ default: m.GameScreen })),
);

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export default function App() {
  const { t, i18n } = useTranslation();
  const hash = useHash();
  const current = (i18n.resolvedLanguage ?? 'pt') as Language;

  if (hash === '#jogar') {
    return (
      <Suspense fallback={null}>
        <GameScreen />
      </Suspense>
    );
  }

  return (
    <main className="home">
      <header className="home__top">
        <label className="lang">
          <span className="sr-only">{t('language.label')}</span>
          <select
            value={current}
            onChange={(e) => void i18n.changeLanguage(e.target.value)}
            aria-label={t('language.label')}
          >
            {LANGUAGES.map((lng) => (
              <option key={lng} value={lng}>
                {t(`language.${lng}`)}
              </option>
            ))}
          </select>
        </label>
      </header>

      <section className="home__hero">
        <svg className="home__logo" viewBox="0 0 120 60" aria-hidden="true">
          <path d="M6 50 C 34 50, 42 10, 60 10 S 86 50, 114 50" />
        </svg>
        <h1>Funcle</h1>
        <p className="home__tagline">{t('app.tagline')}</p>
        <p className="home__how">{t('home.how')}</p>
        <a href="#jogar" className="btn btn--primary btn--big">
          {t('home.play')}
        </a>
      </section>
    </main>
  );
}
