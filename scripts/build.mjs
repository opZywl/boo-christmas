import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2020',
  legalComments: 'linked',
  alias: { three: './vendor/three/three.module.js' },
  outfile: 'dist/main.js',
  logLevel: 'warning',
});

const source = readFileSync(join(root, 'index.html'), 'utf8');
const html = source
  .replace(/<script type="importmap">[\s\S]*?<\/script>\r?\n?/, '')
  .replace('src="src/main.js"', 'src="main.js"');
if (html.includes('type="importmap"') || !html.includes('src="main.js"')) {
  throw new Error('index.html changed shape: could not point it at the bundle');
}
writeFileSync(join(dist, 'index.html'), html);
cpSync(join(root, 'css'), join(dist, 'css'), { recursive: true });
cpSync(join(root, 'assets'), join(dist, 'assets'), { recursive: true });
cpSync(join(root, 'LICENSE'), join(dist, 'LICENSE'));
cpSync(join(root, 'vendor/three/LICENSE'), join(dist, 'vendor/three/LICENSE'));

const js = readFileSync(join(dist, 'main.js'));
const kb = (n) => (n / 1024).toFixed(0);
console.log(`dist/main.js  ${kb(statSync(join(dist, 'main.js')).size)} kB  (${kb(gzipSync(js).length)} kB gzipped)`);
