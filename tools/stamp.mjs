// Gives the offline copy a version based on the files' contents. Run before every publish.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
export function version() {
  const sw = readFileSync(new URL('sw.js', root), 'utf8').replace(/const VERSION = '.*';/, ''), hash = createHash('sha256').update(sw);
  const files = [...sw.match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
  for (const f of files) hash.update(readFileSync(new URL(f, root)));
  return hash.digest('hex').slice(0, 10);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = new URL('sw.js', root); writeFileSync(p, readFileSync(p, 'utf8').replace(/const VERSION = '.*';/, `const VERSION = '${version()}';`)); console.log('Stamped', version());
}
