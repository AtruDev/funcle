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
