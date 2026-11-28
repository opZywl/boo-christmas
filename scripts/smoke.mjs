import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { STRINGS } from '../src/strings.js';

const EN = STRINGS.en;
const PT = STRINGS['pt-BR'];
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const BOARD = {
  online: [
    { tag: 'aaaaaaaaaa', nick: 'Noelle', github: 'octocat', avatar: 'https://avatars.githubusercontent.com/u/583231?v=4', country: 'BR', lat: -23.5, lng: -46.5, lang: 'pt-BR', state: 'play', night: 3, score: 12500, spirit: 40, best: 20000 },
    { tag: 'bbbbbbbbbb', nick: 'Frosty', github: null, avatar: null, country: 'US', lat: 40.5, lng: -74, lang: 'en', state: 'title', night: 1, score: 0, spirit: 0, best: 0 },
  ],
  leaderboard: [
    { tag: 'aaaaaaaaaa', nick: 'Noelle', github: 'octocat', avatar: 'https://avatars.githubusercontent.com/u/583231?v=4', country: 'BR', score: 20000, night: 4, won: 3, wrapped: 12, online: true },
    { tag: 'cccccccccc', nick: 'Ginger', github: null, avatar: null, country: 'PT', score: 15000, night: 3, won: 2, wrapped: 8, online: false },
  ],
  map: [
    { lat: -23.5, lng: -46.5, players: 3 },
    { lat: 51.5, lng: 0, players: 1 },
  ],
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, 'test-results');
const port = Number(process.env.SMOKE_PORT) || 8123;
const targets = process.argv.slice(2);
if (!targets.length) targets.push('.');

const isUrl = (target) => /^https?:\/\//i.test(target);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(check, ms, message) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await sleep(100);
  }
  throw new Error(message());
}

async function answers(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function startServer() {
  const server = spawn(process.execPath, [join(root, 'scripts', 'serve.mjs'), String(port)], { stdio: ['ignore', 'ignore', 'inherit'] });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`scripts/serve.mjs exited with code ${server.exitCode}`);
    if (await answers(`http://127.0.0.1:${port}/`)) return server;
    await sleep(200);
  }
  server.kill();
  throw new Error(`scripts/serve.mjs did not answer on port ${port}`);
}

function colourVariety(page) {
  return page.evaluate(() => {
    window.boo.step(1 / 60);
    const gl = document.getElementById('game').getContext('webgl2');
    const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    if (bound) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const px = new Uint8Array(4);
    const seen = new Set();
    for (let i = 1; i < 10; i++) {
      for (let j = 1; j < 10; j++) {
        gl.readPixels(Math.floor((w * i) / 10), Math.floor((h * j) / 10), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        seen.add(px.join(','));
      }
    }
    if (bound) gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
    return seen.size;
  });
}

async function smoke(browser, target) {
  const dir = target.replace(/\\/g, '/').replace(/^\.\/?/, '').replace(/\/+$/, '');
  const base = isUrl(target) ? target : `http://127.0.0.1:${port}/${dir ? `${dir}/` : ''}`;
  const name = isUrl(target) ? new URL(target).hostname : dir || 'root';
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(`page error: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console error: ${msg.text()}`);
  });
  page.on('requestfailed', (req) => errors.push(`request failed: ${req.url()} (${req.failure()?.errorText})`));
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
  });

  const shot = (step) => page.screenshot({ path: join(shots, `${name}-${step}.png`), animations: 'disabled', timeout: 120000 });
  const game = () => page.evaluate(() => ({ state: window.boo.game.state, night: window.boo.game.night }));
  const expect = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const text = async (selector) => ((await page.textContent(selector)) || '').trim();
  const expectText = async (selector, want, when) => {
    const got = await text(selector);
    expect(got === want, `${when}: expected ${selector} to read "${want}", got "${got}"`);
  };
  const expectLang = async (want, when) => {
    const got = await page.evaluate(() => ({ html: document.documentElement.lang, saved: localStorage.getItem('boomas.lang') }));
    expect(got.html === want && got.saved === want, `${when}: expected language ${want}, got ${JSON.stringify(got)}`);
  };
  const plain = (html) => html.replace(/<[^>]+>/g, '');
  const api = { board: 0, presence: [], score: [] };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
  const json = (route, data) => route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(data) });
  await page.route('https://lucas-lima.xyz/api/v1/boo/**', (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(req.url()).pathname;
    if (path.endsWith('/board')) {
      api.board++;
      return json(route, BOARD);
    }
    if (path.endsWith('/presence')) {
      api.presence.push(req.postDataJSON());
      return json(route, { online: BOARD.online });
    }
    if (path.endsWith('/score')) {
      api.score.push(req.postDataJSON());
      return json(route, { status: 'ok' });
    }
    return route.fulfill({ status: 404, headers: cors, body: '{}' });
  });
  await page.route('https://avatars.githubusercontent.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }));

  try {
    await page.goto(`${base}?manual&seed=ci-smoke&lang=en`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.boo || /couldn.t/.test(document.getElementById('fade')?.textContent || ''), null, { timeout: 60000 });
    expect(await page.evaluate(() => !!window.boo), `the game did not start: ${(await page.textContent('#fade'))?.trim()}`);

    await page.evaluate(() => window.boo.step(0.5));
    await page.waitForFunction(() => !document.getElementById('fade').classList.contains('on'), null, { timeout: 15000 });
    const titleColours = await colourVariety(page);
    expect(titleColours >= 6, `the title screen looks blank (${titleColours} distinct colours)`);
    await expectText('#btn-start', EN['title.start'], 'title in English');
    await shot('1-title');

    await page.waitForFunction(() => document.getElementById('online-count').textContent === '2', null, { timeout: 10000 });
    await page.keyboard.press('Tab');
    await page.waitForSelector('#players:not(.hidden)', { timeout: 5000 });
    expect((await page.locator('#players-list li').count()) === 2, 'players: the online list should show the 2 players from the board');
    await page.fill('#players-nick', 'Smoke Test');
    await page.fill('#players-github', 'opZywl');
    await page.click('#btn-players-join');
    await page.waitForFunction((want) => document.getElementById('players-msg').textContent === want, EN['online.saved'], { timeout: 5000 });
    const joinedAs = api.presence.at(-1) || {};
    expect(joinedAs.nick === 'Smoke Test' && joinedAs.github === 'opZywl' && joinedAs.state === 'title', `players: join sent ${JSON.stringify(joinedAs)}`);
    await page.click('#tab-ranking');
    expect((await page.locator('#players-ranking li').count()) === BOARD.leaderboard.length, 'players: the ranking should list the leaderboard');
    const mapInk = await page.evaluate(() => {
      const c = document.getElementById('players-map');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return n;
    });
    expect(mapInk > 500, `players: the world map looks empty (${mapInk} pixels)`);
    await shot('1a-players');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#players', { state: 'hidden', timeout: 5000 });
    await expectText('#online-me', 'Smoke Test', 'title after joining');

    await page.click('#title [data-lang="pt-BR"]');
    await expectLang('pt-BR', 'after choosing PT on the title screen');
    await expectText('#btn-start', PT['title.start'], 'title in Portuguese');
    await expectText('#title .tagline', plain(PT['title.tagline']), 'title in Portuguese');
    expect((await page.title()) === PT['doc.title'], `title in Portuguese: document title is "${await page.title()}"`);
    await shot('1b-title-pt');

    await page.click('#btn-start', { force: true });
    await page.evaluate(() => window.boo.step(3));
    let now = await game();
    expect(now.state === 'play' && now.night === 1, `after Start: expected night 1 in play, got ${JSON.stringify(now)}`);
    await expectText('#banner h3', PT['night.title'].replace('{n}', '1'), 'night 1 in Portuguese');
    await until(() => api.presence.some((p) => p.state === 'play' && p.night === 1 && p.lang === 'pt-BR'), 5000, () => `online: no heartbeat for night 1 in play (${JSON.stringify(api.presence.map((p) => p.state))})`);

    await page.evaluate(() => {
      window.boo.autopilot(true);
      window.boo.bug();
      window.boo.pickup('wreath');
      window.boo.step(8);
    });
    const playColours = await colourVariety(page);
    expect(playColours >= 6, `the night looks blank (${playColours} distinct colours)`);
    await shot('2-play');

    await page.evaluate(() => {
      window.boo.light(1);
      window.boo.step(9);
    });
    now = await game();
    expect(now.state === 'results', `after lighting everything: expected the results card, got ${JSON.stringify(now)}`);
    await page.waitForSelector('#results:not(.hidden)', { timeout: 10000 });
    await expectText('#btn-next', PT['res.next'].replace('{n}', '2'), 'results in Portuguese');
    await expectText('#res-online', PT['online.unranked'], 'results: a run driven from the console is practice');
    expect(api.score.length === 0, `online: a practice run sent a score (${JSON.stringify(api.score)})`);
    await expectText('#res-title', PT['res.title3'], 'results in Portuguese');
    await shot('3-results');

    await page.click('#btn-next');
    await page.evaluate(() => window.boo.step(3));
    now = await game();
    expect(now.state === 'play' && now.night === 2, `after Next night: expected night 2 in play, got ${JSON.stringify(now)}`);

    await page.evaluate(() => window.boo.game.togglePause(true));
    await page.waitForSelector('#pause:not(.hidden)', { timeout: 10000 });
    expect((await text('#pause-info')).startsWith(PT['night.title'].replace('{n}', '2')), `pause in Portuguese: info reads "${await text('#pause-info')}"`);
    await page.click('#pause [data-lang="en"]');
    await expectLang('en', 'after choosing EN in the pause menu');
    await expectText('#pause h2', EN['pause.title'], 'pause in English');
    expect((await text('#pause-info')).startsWith(EN['night.title'].replace('{n}', '2')), `pause in English: info reads "${await text('#pause-info')}"`);
    await shot('4-pause-en');
    await page.click('#btn-resume');
    await page.evaluate(() => window.boo.step(2));
    now = await game();
    expect(now.state === 'play' && now.night === 2, `after resuming: expected night 2 in play, got ${JSON.stringify(now)}`);
    await shot('5-night-2');

    expect(!errors.length, `the page reported problems:\n    ${errors.join('\n    ')}`);
    console.log(`smoke ${name}: ok  (title ${titleColours} colours, night ${playColours} colours)  ${base}`);
    return true;
  } catch (err) {
    await shot('failed').catch(() => {});
    console.error(`smoke ${name}: FAILED  ${base}\n  ${err.message}`);
    if (errors.length) console.error(`  also seen:\n    ${errors.join('\n    ')}`);
    return false;
  } finally {
    await page.close();
  }
}

mkdirSync(shots, { recursive: true });
const server = targets.some((t) => !isUrl(t)) ? await startServer() : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
try {
  for (const target of targets) if (!(await smoke(browser, target))) failed++;
} finally {
  await browser.close();
  server?.kill();
}
if (failed) process.exit(1);
