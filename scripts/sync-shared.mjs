// Copia shared/*.ts para supabase/functions/_shared/game/.
// As edge functions usam o mesmo gerador e validador que o navegador.
// Rode `npm run sync:shared` depois de mudar algo em shared/ (o teste sync-shared avisa se esqueceu).
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const from = 'shared';
const to = join('supabase', 'functions', '_shared', 'game');

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from).filter((f) => f.endsWith('.ts'))) {
  copyFileSync(join(from, file), join(to, file));
}
console.log(`shared/ -> ${to}`);
