import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('cópia do código compartilhado nas edge functions', () => {
  const files = readdirSync('shared').filter((f) => f.endsWith('.ts'));

  it.each(files)(
    '%s está igual em supabase/functions/_shared/game (rode npm run sync:shared)',
    (file) => {
      const original = readFileSync(join('shared', file), 'utf8');
      const copy = readFileSync(join('supabase', 'functions', '_shared', 'game', file), 'utf8');
      expect(copy).toBe(original);
    },
  );
});
