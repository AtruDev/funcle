/**
 * Mostra a expressão canônica do jeito do idioma:
 * "−0,5√(x − 3) + 1" em português, "−0.5√(x − 3) + 1" em inglês.
 * O resultado também é aceito como palpite (a normalização entende tudo isso).
 */
export function displayExpression(expression: string, lang: 'pt' | 'en'): string {
  // (?<![a-z]) em vez de \b: em "2sin(x)" não há fronteira de palavra entre 2 e s
  let s = expression
    .replace(/sqrt\(/g, '√(')
    .replace(/(?<![a-z])log\(/g, 'ln(')
    .replace(/(?<![a-z])pi(?![a-z])/g, 'π')
    .replace(/\*/g, '·')
    .replace(/-/g, '−');
  if (lang === 'pt') {
    s = s
      .replace(/(?<![a-z])sin\(/g, 'sen(')
      .replace(/(?<![a-z])tan\(/g, 'tg(')
      .replace(/(\d)\.(\d)/g, '$1,$2');
  }
  return s;
}

/** Número das dicas: até 3 casas, sinal de menos tipográfico, vírgula em português. */
export function displayNumber(value: number, lang: 'pt' | 'en'): string {
  const s = String(Math.round(value * 1000) / 1000 || 0).replace('-', '−');
  return lang === 'pt' ? s.replace('.', ',') : s;
}

/** Data "2026-12-09" no jeito do idioma: "09/12/2026" ou "2026-12-09". */
export function displayDate(date: string, lang: 'pt' | 'en'): string {
  if (lang === 'en') return date;
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** Duração em segundos: "42 s", "3:07", "1:02:09". */
export function displayDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
