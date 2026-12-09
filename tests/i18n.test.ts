import { describe, expect, it } from 'vitest';
import en from '../src/locales/en.json';
import pt from '../src/locales/pt.json';

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('traduções', () => {
  it('português e inglês têm as mesmas chaves', () => {
    expect(keys(en).sort()).toEqual(keys(pt).sort());
  });
});
