import { Suspense, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProfileScreen } from './account/ProfileScreen.tsx';
import { HowToPlay } from './HowToPlay.tsx';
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
  if (hash === '#como-jogar') return <HowToPlay />;

  // #jogar ficou do começo do projeto: vale como clássico
  const mode =
    hash === '#infinito'
      ? 'infinite'
      : hash === '#classico' || hash === '#jogar'
        ? 'classic'
        : null;
  if (mode) {
    return (
      <Suspense fallback={null}>
        <GameScreen mode={mode} />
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
      </section>

      <nav className="modes" aria-label={t('home.modes')}>
        <a href="#classico" className="modes__item modes__item--primary">
          <span className="modes__name">{t('modes.classic')}</span>
          <span className="modes__text">{t('modes.classicText')}</span>
        </a>
        <a href="#infinito" className="modes__item">
          <span className="modes__name">{t('modes.infinite')}</span>
          <span className="modes__text">{t('modes.infiniteText')}</span>
        </a>
        <span className="modes__item modes__item--soon" aria-disabled="true">
          <span className="modes__name">{t('modes.daily')}</span>
          <span className="modes__text">{t('modes.soon')}</span>
        </span>
      </nav>

      <a href="#como-jogar" className="home__link">
        {t('home.howToPlay')}
      </a>
    </main>
  );
}
