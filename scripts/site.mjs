import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '_site');
const SITE = ['index.html', 'css', 'src', 'vendor', 'assets', 'docs/assets/title.jpg', 'LICENSE'];

rmSync(out, { recursive: true, force: true });
for (const entry of SITE) cpSync(join(root, entry), join(out, entry), { recursive: true });
console.log(`_site/  ${SITE.join('  ')}`);
