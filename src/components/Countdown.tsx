import { useEffect, useState } from 'react';
import { nextDailyAt } from '@shared/daily.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** Tempo até o próximo desafio do dia, atualizado a cada segundo: "05:12:33". */
export function Countdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((nextDailyAt(new Date(now)).getTime() - now) / 1000));
  const text = `${pad(Math.floor(left / 3600))}:${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
  return <time className="countdown">{text}</time>;
}
