import katex from 'katex';
import 'katex/dist/katex.min.css';
import { create, parseDependencies } from 'mathjs';
import { normalize } from '@shared/index.ts';

const math = create({ parseDependencies: parseDependencies! });

/** LaTeX de como o jogo leu a expressão; null se não der para ler. */
export function toTex(input: string, lang: 'pt' | 'en'): string | null {
  const normalized = normalize(input);
  if (!normalized) return null;
  try {
    let tex = math.parse(normalized).toTex({ parenthesis: 'auto', implicit: 'hide' });
    // o mathjs separa a multiplicação implícita com "~" (espaço): "2~x" vira "2x"
    tex = tex.replace(/~/g, '');
    if (lang === 'pt') tex = tex.replace(/(\d)\.(\d)/g, '$1{,}$2');
    return tex;
  } catch {
    return null;
  }
}

/** HTML do KaTeX para a expressão, ou null. */
export function renderTex(input: string, lang: 'pt' | 'en'): string | null {
  const tex = toTex(input, lang);
  if (tex === null) return null;
  return katex.renderToString(tex, { throwOnError: false, output: 'html' });
}
