import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRINGS } from '../src/strings.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const fail = (message) => problems.push(message);
const rel = (abs) => relative(root, abs).split(sep).join('/');
const external = (ref) => /^(?:[a-z][a-z0-9+.-]*:|#)/i.test(ref) || ref === '';

function sameCaseOnDisk(abs) {
  let dir = root;
  for (const part of relative(root, abs).split(sep)) {
    if (!readdirSync(dir).includes(part)) return false;
    dir = join(dir, part);
  }
  return true;
}

function expectPath(abs, from, { allowDir = false } = {}) {
  if (abs !== root && !abs.startsWith(root + sep)) return fail(`${from}: "${rel(abs)}" points outside the project`), false;
  if (!existsSync(abs)) return fail(`${from}: "${rel(abs)}" does not exist`), false;
  if (!allowDir && !statSync(abs).isFile()) return fail(`${from}: "${rel(abs)}" is not a file`), false;
  if (abs !== root && !sameCaseOnDisk(abs)) return fail(`${from}: "${rel(abs)}" has different letter case on disk (works on Windows, 404 on GitHub Pages)`), false;
  return true;
}

function expectRelative(ref, from) {
  if (ref.startsWith('/')) {
    fail(`${from}: "${ref}" is root-relative; it breaks under the GitHub Pages subpath /boo-christmas/`);
    return false;
  }
  return true;
}

const html = readFileSync(join(root, 'index.html'), 'utf8');

const htmlRefs = [...html.matchAll(/\s(?:src|href)="([^"]*)"/g)].map((m) => m[1]).filter((ref) => !external(ref));
for (const ref of htmlRefs) {
  if (expectRelative(ref, 'index.html')) expectPath(resolve(root, ref.split(/[?#]/)[0]), 'index.html');
}

const mapBlock = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
const importMap = mapBlock ? JSON.parse(mapBlock[1]).imports || {} : {};
for (const [name, target] of Object.entries(importMap)) {
  if (expectRelative(target, `import map "${name}"`)) expectPath(resolve(root, target), `import map "${name}"`);
}

const importRe = /^\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm;
const entries = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => resolve(root, m[1]));
if (!entries.length) fail('index.html: no <script type="module"> entry point found');
const modules = new Set();
const queue = [...entries];
while (queue.length) {
  const file = queue.shift();
  if (modules.has(file)) continue;
  modules.add(file);
  const code = readFileSync(file, 'utf8');
  for (const [, spec] of code.matchAll(importRe)) {
    let target;
    if (spec.startsWith('./') || spec.startsWith('../')) target = resolve(dirname(file), spec);
    else if (importMap[spec]) target = resolve(root, importMap[spec]);
    else {
      fail(`${rel(file)}: bare import "${spec}" is not in the import map`);
      continue;
    }
    if (expectPath(target, rel(file))) queue.push(target);
  }
}

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const idSet = new Set(ids);
for (const id of ids.filter((id, i) => ids.indexOf(id) !== i)) fail(`index.html: id "${id}" is used more than once`);
const appModules = [...modules].filter((file) => rel(file).startsWith('src/'));
let idRefs = 0;
for (const file of appModules) {
  const code = readFileSync(file, 'utf8');
  for (const [, id] of code.matchAll(/(?:\$|getElementById|click)\(\s*'([\w-]+)'\s*[,)]/g)) {
    idRefs++;
    if (!idSet.has(id)) fail(`${rel(file)}: element #${id} is not in index.html`);
  }
}

const langs = Object.keys(STRINGS);
const base = STRINGS.en;
const holes = (value) => (Array.isArray(value) ? `list of ${value.length}` : [...String(value).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(','));
for (const lang of langs) {
  for (const key of Object.keys(base)) {
    if (!(key in STRINGS[lang])) fail(`src/strings.js: "${key}" has no ${lang} translation`);
    else if (holes(STRINGS[lang][key]) !== holes(base[key])) fail(`src/strings.js: "${key}" in ${lang} has placeholders {${holes(STRINGS[lang][key])}}, en has {${holes(base[key])}}`);
  }
  for (const key of Object.keys(STRINGS[lang])) if (!(key in base)) fail(`src/strings.js: "${key}" exists in ${lang} but not in en`);
}
const usedKeys = new Map();
const useKey = (key, from) => { if (!usedKeys.has(key)) usedKeys.set(key, from); };
for (const [, key] of html.matchAll(/\sdata-i18n(?:-html|-touch|-aria|-title)?="([^"]+)"/g)) useKey(key, 'index.html');
const keyPrefixes = [...new Set(Object.keys(base).map((key) => key.split('.')[0]))].join('|');
const keyRe = new RegExp(`'((?:${keyPrefixes})(?:\\.\\w+)+)'(?!\\s*\\+)`, 'g');
for (const file of appModules) {
  if (rel(file) === 'src/strings.js') continue;
  for (const [, key] of readFileSync(file, 'utf8').matchAll(keyRe)) useKey(key, rel(file));
}
const config = readFileSync(join(root, 'src/config.js'), 'utf8');
const blockKeys = (name) => {
  const block = config.slice(config.indexOf(`export const ${name} = {`), config.indexOf('\n};', config.indexOf(`export const ${name} = {`)));
  return [...block.matchAll(/^ {2}(\w+): \{/gm)].map((m) => m[1]);
};
for (const k of blockKeys('BIOMES')) useKey(`biome.${k}`, 'src/config.js BIOMES');
for (const k of blockKeys('WEATHER')) { useKey(`weather.${k}`, 'src/config.js WEATHER'); useKey(`weatherNote.${k}`, 'src/config.js WEATHER'); }
const buffs = readFileSync(join(root, 'src/ui.js'), 'utf8').match(/const BUFFS = \[([^\]]*)\]/);
for (const [, k] of (buffs ? buffs[1] : '').matchAll(/'(\w+)'/g)) useKey(`buff.${k}`, 'src/ui.js BUFFS');
for (let stars = 0; stars <= 3; stars++) { useKey(`res.title${stars}`, 'src/main.js results'); useKey(`res.sub${stars}`, 'src/main.js results'); }
for (const [key, from] of usedKeys) if (!(key in base)) fail(`${from}: text key "${key}" is not in src/strings.js`);

const docs = readdirSync(join(root, 'docs'), { recursive: true })
  .map((p) => `docs/${String(p).split(sep).join('/')}`)
  .filter((p) => p.endsWith('.md'));
const markdown = ['README.md', 'README.pt-BR.md', ...docs];
let docLinks = 0;
for (const doc of markdown) {
  const abs = join(root, doc);
  if (!existsSync(abs)) {
    fail(`${doc} is missing`);
    continue;
  }
  const text = readFileSync(abs, 'utf8');
  const refs = [
    ...[...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]),
    ...[...text.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]),
  ].filter((ref) => !external(ref));
  for (const ref of refs) {
    docLinks++;
    expectPath(resolve(dirname(abs), decodeURIComponent(ref.split('#')[0])), doc, { allowDir: true });
  }
}

if (problems.length) {
  console.error(`check: ${problems.length} problem(s)\n`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`check: ${htmlRefs.length} page references, ${modules.size} modules, ${idRefs} element lookups, ${Object.keys(base).length} texts in ${langs.join(' + ')} (${usedKeys.size} used), ${docLinks} links in ${markdown.length} docs, all fine`);
