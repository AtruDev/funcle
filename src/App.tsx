import { Suspense, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProfileScreen } from './account/ProfileScreen.tsx';
import { LANGUAGES, type Language } from './i18n';
import { useAuth } from './lib/auth.ts';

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
  const init = useAuth((s) => s.init);
  const user = useAuth((s) => s.user);
  const profile = useAuth((s) => s.profile);

  // sessão anônima na primeira visita (ou a sessão salva)
  useEffect(() => {
    void init();
  }, [init]);

  if (hash === '#perfil') return <ProfileScreen />;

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
        {user && (
          <a href="#perfil" className="home__account">
            {user.is_anonymous ? t('home.signIn') : (profile?.username ?? t('home.profile'))}
          </a>
        )}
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
