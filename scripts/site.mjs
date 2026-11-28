import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, '_site');
const EXTRA = ['docs/assets/preview.jpg'];

if (!existsSync(join(dist, 'main.js'))) throw new Error('dist/ is missing: run npm run build first');
rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
for (const entry of EXTRA) cpSync(join(root, entry), join(out, entry));
console.log(`_site/  the bundle from dist/  ${EXTRA.join('  ')}`);
