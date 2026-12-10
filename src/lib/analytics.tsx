import { Analytics } from '@vercel/analytics/react';
import { useEffect, useState } from 'react';
import { hashToPath } from './paths.ts';

/**
 * Vercel Web Analytics (sem cookies). O jogo navega por #hash, que o script não acompanha:
 * cada tela vira uma página ("/diario", "/ranking"). A URL enviada leva só a origem e essa
 * página, sem query string (a volta do login do Google traz ?code=).
 */
export function PageAnalytics() {
  const [path, setPath] = useState(() => hashToPath(window.location.hash));
  useEffect(() => {
    const onChange = () => setPath(hashToPath(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return (
    <Analytics
      route={path}
      path={path}
      beforeSend={(event) => ({ ...event, url: `${new URL(event.url).origin}${path}` })}
    />
  );
}
