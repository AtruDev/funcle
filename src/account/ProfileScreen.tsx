import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { USERNAME_PATTERN, useAuth } from '../lib/auth.ts';
import { supabase } from '../lib/supabase.ts';
import { StatsSection } from './Stats.tsx';

export function ProfileScreen() {
  const { t } = useTranslation();
  const { ready, user, profile, linkGoogle, saveUsername, signOut } = useAuth();
  const [name, setName] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!supabase) {
    return (
      <main className="profile">
        <p>{t('profile.offline')}</p>
        <a href="#" className="btn btn--ghost">
          {t('result.home')}
        </a>
      </main>
    );
  }
  if (!ready || !user) {
    return (
      <main className="profile">
        <p className="game__status--muted">{t('game.loading')}</p>
      </main>
    );
  }

  const anonymous = user.is_anonymous ?? false;
  const value = name ?? profile?.username ?? '';
  const valid = USERNAME_PATTERN.test(value);

  const onLink = async () => {
    setBusy(true);
    try {
      await linkGoogle(); // redireciona para o Google
    } catch {
      setStatus({ tone: 'error', text: t('profile.linkError') });
      setBusy(false);
    }
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const err = await saveUsername(value);
    setBusy(false);
    setStatus(
      err
        ? { tone: 'error', text: t(`profile.errors.${err}`) }
        : { tone: 'ok', text: t('profile.saved') },
    );
    if (!err) setName(null);
  };

  return (
    <main className="profile">
      <a href="#" className="game__back">
        ← Funcle
      </a>
      <h1>{t('profile.title')}</h1>

      {anonymous ? (
        <section className="profile__card">
          <p>{t('profile.anonymous')}</p>
          <button type="button" className="btn btn--primary" onClick={onLink} disabled={busy}>
            {t('profile.linkGoogle')}
          </button>
        </section>
      ) : (
        <section className="profile__card">
          <p className="profile__email">{user.email}</p>
          <form className="profile__form" onSubmit={onSave}>
            <label htmlFor="username">{t('profile.username')}</label>
            <input
              id="username"
              value={value}
              onChange={(e) => {
                setName(e.target.value);
                setStatus(null);
              }}
              maxLength={20}
              autoComplete="nickname"
              aria-describedby="username-hint"
            />
            <small id="username-hint">{t('profile.usernameHint')}</small>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={busy || !valid || value === profile?.username}
            >
              {t('profile.save')}
            </button>
          </form>
          <button type="button" className="btn btn--ghost" onClick={() => void signOut()}>
            {t('profile.signOut')}
          </button>
        </section>
      )}

      {status && (
        <p className={`game__status game__status--${status.tone}`} aria-live="polite">
          {status.text}
        </p>
      )}

      <StatsSection userId={user.id} />
    </main>
  );
}
