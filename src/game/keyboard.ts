/** Estado do campo de texto: conteúdo e seleção. */
export type Field = { text: string; start: number; end: number };

export type KeyAction =
  | { kind: 'insert'; text: string }
  | { kind: 'backspace' }
  | { kind: 'left' }
  | { kind: 'right' }
  | { kind: 'clear' };

/** Tokens apagados de uma vez pelo ⌫ (função com o parêntese aberto). */
const FUNCTION_TOKENS = [
  'sqrt(',
  'raiz(',
  'sen(',
  'sin(',
  'cos(',
  'tan(',
  'abs(',
  'tg(',
  'ln(',
  '√(',
];

/** Aplica uma tecla do teclado na tela ao campo. Função pura, testada no Vitest. */
export function applyKey(field: Field, action: KeyAction): Field {
  const { text } = field;
  const start = Math.min(field.start, field.end);
  const end = Math.max(field.start, field.end);
  const hasSelection = start !== end;

  switch (action.kind) {
    case 'insert': {
      const next = text.slice(0, start) + action.text + text.slice(end);
      const caret = start + action.text.length;
      return { text: next, start: caret, end: caret };
    }
    case 'backspace': {
      if (hasSelection) return { text: text.slice(0, start) + text.slice(end), start, end: start };
      if (start === 0) return { text, start, end: start };
      const before = text.slice(0, start);
      const token = FUNCTION_TOKENS.find((t) => before.endsWith(t));
      // não apaga "sen(" inteiro se for o final de outra palavra, como "xsen(" — tudo bem também
      const cut = token ? token.length : 1;
      const caret = start - cut;
      return { text: text.slice(0, caret) + text.slice(start), start: caret, end: caret };
    }
    case 'left': {
      const caret = hasSelection ? start : Math.max(0, start - 1);
      return { text, start: caret, end: caret };
    }
    case 'right': {
      const caret = hasSelection ? end : Math.min(text.length, end + 1);
      return { text, start: caret, end: caret };
    }
    case 'clear':
      return { text: '', start: 0, end: 0 };
  }
}

export type KeyDef = {
  label: string;
  action: KeyAction;
  aria?: string;
  wide?: boolean;
  kind?: 'fn' | 'op' | 'num' | 'ctl';
};

/** Layout do teclado. Os textos inseridos são os que a normalização entende. */
export function keyboardLayout(lang: 'pt' | 'en'): KeyDef[][] {
  const ins = (label: string, text = label, kind: KeyDef['kind'] = 'num'): KeyDef => ({
    label,
    action: { kind: 'insert', text },
    kind,
  });
  const fn = (label: string) => ins(label, `${label}(`, 'fn');
  const pt = lang === 'pt';
  return [
    [
      ins('x', 'x', 'op'),
      ins('^', '^', 'op'),
      ins('(', '(', 'op'),
      ins(')', ')', 'op'),
      ins('√', '√(', 'fn'),
      ins('π', 'π', 'op'),
    ],
    [ins('7'), ins('8'), ins('9'), ins('÷', '÷', 'op'), fn(pt ? 'sen' : 'sin'), fn('cos')],
    [ins('4'), ins('5'), ins('6'), ins('×', '×', 'op'), fn(pt ? 'tg' : 'tan'), fn('ln')],
    [ins('1'), ins('2'), ins('3'), ins('−', '−', 'op'), fn('abs'), ins('e', 'e', 'op')],
    [
      ins('0'),
      ins(pt ? ',' : '.'),
      ins('+', '+', 'op'),
      { label: '←', action: { kind: 'left' }, aria: 'left', kind: 'ctl' },
      { label: '→', action: { kind: 'right' }, aria: 'right', kind: 'ctl' },
      { label: '⌫', action: { kind: 'backspace' }, aria: 'backspace', kind: 'ctl' },
    ],
  ];
}
