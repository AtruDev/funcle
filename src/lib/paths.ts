/** "#diario" → "/diario"; a tela inicial é "/". */
export function hashToPath(hash: string): string {
  const name = hash.replace(/^#\/?/, '').split(/[?&]/)[0] ?? '';
  return name ? `/${name}` : '/';
}
