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

const TODAY = '2026-12-11';
const CHALLENGE = {
  players: 7,
  leaderboard: [
    { tag: 'aaaaaaaaaa', nick: 'Noelle', github: 'octocat', avatar: 'https://avatars.githubusercontent.com/u/583231?v=4', country: 'BR', score: 9000, night: 3, stars: 3, online: true },
    { tag: 'dddddddddd', nick: 'Yule', github: null, avatar: null, country: 'US', score: 7000, night: 3, stars: 2, online: false },
    { tag: 'cccccccccc', nick: 'Ginger', github: null, avatar: null, country: 'PT', score: 4000, night: 3, stars: 1, online: false },
  ],
};
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? String(vars[key]) : all));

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
  const api = { board: 0, presence: [], score: [], challenge: [] };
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
    if (path.endsWith('/challenge')) {
      if (req.method() === 'GET') return json(route, { seed: new URL(req.url()).searchParams.get('seed'), ...CHALLENGE });
      api.challenge.push(req.postDataJSON());
      return json(route, { status: 'ok', rank: 1, players: 8 });
    }
    return route.fulfill({ status: 404, headers: cors, body: '{}' });
  });
  await page.route('https://avatars.githubusercontent.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }));

  try {
    await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00`));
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
    await page.click('#btn-online');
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
    await page.click('#tab-today');
    await page.waitForFunction((want) => document.querySelectorAll('#players-today li').length === want, CHALLENGE.leaderboard.length, { timeout: 5000 });
    await page.click('#tab-ranking');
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

    await expectText('#daily-title', fill(PT['mode.todayDoor'], { n: 11 }), 'title on December 11');
    await page.waitForFunction((want) => document.getElementById('daily-sub').textContent === want, fill(PT['mode.playing'], { n: CHALLENGE.players }), { timeout: 5000 });
    await page.click('#btn-advent');
    await page.waitForSelector('#advent:not(.hidden)', { timeout: 5000 });
    const doors = await page.evaluate(() => [document.querySelectorAll('.door.open').length, document.querySelectorAll('.door.locked').length]);
    expect(doors[0] === 11 && doors[1] === 13, `calendar on December 11: expected 11 open and 13 locked doors, got ${doors.join(' and ')}`);
    await page.click('.door[data-door="12"]', { force: true });
    await expectText('#advent-msg', fill(PT['advent.locked'], { n: 12, date: '12/12' }), 'calendar: a door of the future');
    expect((await game()).state === 'title', 'calendar: a locked door must not start a night');
    await shot('1c-advent');

    await page.click('.door[data-door="3"]');
    await page.evaluate(() => window.boo.step(3));
    const door = await page.evaluate(() => ({ state: window.boo.game.state, night: window.boo.game.night, seed: window.boo.game.seed, score: window.boo.game.score }));
    expect(door.state === 'play' && door.night === 2 && door.seed === 'daily-2026-12-03', `door 3: ${JSON.stringify(door)}`);
    await expectText('#banner h3', fill(PT['mode.advent'], { n: 3 }), 'door 3 in Portuguese');
    const old = await page.evaluate(() => {
      const W = window.boo.game.world;
      return { lit: W.landmark.lit, counts: W.lightables.includes(W.landmark), wishes: window.boo.game.goals.list.length };
    });
    expect(old.lit && !old.counts && !old.wishes, `door 3 keeps the rules it was ranked with: ${JSON.stringify(old)}`);
    await page.evaluate(() => {
      window.boo.light(1);
      window.boo.step(9);
    });
    await page.waitForSelector('#results:not(.hidden)', { timeout: 10000 });
    await expectText('#res-mode', fill(PT['mode.advent'], { n: 3 }), 'door 3 results');
    await expectText('#btn-menu', PT['res.calendar'], 'door 3 results');
    expect(await page.isHidden('#btn-next'), 'door 3 results: there is no next night in a challenge');
    expect(api.challenge.length === 0 && api.score.length === 0, 'online: a past door sent a score');
    await page.evaluate(() => window.boo.step(1.5));
    await page.waitForFunction(() => window.boo.game.shareCard, null, { timeout: 30000 });
    await page.click('#btn-share');
    await page.waitForSelector('#share:not(.hidden)', { timeout: 5000 });
    const picture = await page.evaluate(async () => {
      const img = document.getElementById('share-img');
      await img.decode();
      return { size: `${img.naturalWidth}x${img.naturalHeight}`, kb: Math.round(window.boo.game.shareCard.blob.size / 1024), text: window.boo.game.shareInfo.text };
    });
    expect(picture.size === '1080x1920' && picture.kb > 60, `share: the picture is ${picture.size}, ${picture.kb} kB`);
    expect(picture.text.includes('03/12') && picture.text.includes('?daily=2026-12-03&vs='), `share: the text reads "${picture.text}"`);
    await shot('1d-share');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#share', { state: 'hidden', timeout: 5000 });
    await page.click('#btn-menu');
    await page.waitForSelector('#advent:not(.hidden)', { timeout: 5000 });
    expect((await text('.door[data-door="3"] .door-stars')) === '★★★', 'calendar: door 3 should show the 3 stars it earned');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#advent', { state: 'hidden', timeout: 5000 });
    await page.evaluate(() => window.boo.step(2));
    const back = await page.evaluate(() => ({ state: window.boo.game.state, night: window.boo.game.night, seed: window.boo.game.seed }));
    expect(back.state === 'title' && back.night === 1 && back.seed === 'ci-smoke', `back on the title after a door: ${JSON.stringify(back)}`);
    await expectText('#btn-start', PT['title.start'], 'title after a door');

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

    await page.waitForFunction(() => document.activeElement?.id === 'btn-next', null, { timeout: 5000 });
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.boo.step(3));
    now = await game();
    expect(now.state === 'play' && now.night === 2, `after Next night: expected night 2 in play, got ${JSON.stringify(now)}`);

    const midnight = await page.evaluate(() => {
      const g = window.boo.game;
      const { night, score } = g;
      const left = g.world.clusters.reduce((a, b) => (b.members.length > a.members.length ? b : a)).members;
      for (const o of g.world.lightables) if (!left.includes(o)) g.world.setLit(o, true);
      window.boo.step(0.5);
      const middle = left.reduce((sum, o) => sum.add(o.n), left[0].n.clone().set(0, 0, 0)).normalize();
      const side = middle.clone().cross(g.ghost.p).normalize();
      const front = middle.clone().cross(side);
      const reach = 13 / 30;
      const pts = Array.from({ length: 60 }, (_, i) => {
        const turn = (i / 60) * Math.PI * 2;
        return middle.clone().multiplyScalar(Math.cos(reach))
          .addScaledVector(side, Math.sin(reach) * Math.cos(turn))
          .addScaledVector(front, Math.sin(reach) * Math.sin(turn))
          .normalize();
      });
      g.elapsed = g.duration - 0.05;
      g.onLoop({ pts, bulbs: [] });
      window.boo.step(2);
      const lastLoop = { state: g.state, won: g.won };
      window.boo.night(night);
      g.score = score;
      window.boo.step(1);
      g.elapsed = g.duration - 0.05;
      window.boo.step(1);
      const noLoop = { state: g.state, won: g.won };
      window.boo.night(night);
      window.boo.step(3);
      return { lastLoop, noLoop };
    });
    expect(midnight.lastLoop.won === true, `a loop closed just before midnight: ${JSON.stringify(midnight.lastLoop)}`);
    expect(midnight.noLoop.won === false && midnight.noLoop.state !== 'play', `midnight without a loop: ${JSON.stringify(midnight.noLoop)}`);

    const pads = await page.evaluate(() => {
      const g = window.boo.game;
      const real = navigator.getGamepads;
      const pad = (x, y, held = []) => ({ axes: [x, y], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i) })) });
      const use = (list) => {
        navigator.getGamepads = () => list;
        g.input.poll();
      };
      use([pad(0, 0), pad(0.9, 0)]);
      const second = g.input.update(0, 0).x;
      use([pad(0, 0, [14])]);
      const dpad = g.input.update(0, 0).x;
      navigator.getGamepads = real;
      g.input.poll();
      return { second, dpad };
    });
    expect(pads.second > 0.3 && pads.dpad < -0.3, `gamepads: ${JSON.stringify(pads)}`);

    const gift = await page.evaluate(() => {
      const g = window.boo.game;
      const mark = g.world.landmark;
      window.boo.bug();
      window.boo.step(1);
      const before = g.elapsed;
      g._lightUp(mark, 0, 1, 1);
      const given = { lighthouse: g.humbugs.list.some((b) => b.state === 'flipped'), castle: g.humbugs.frozen > 0, cake: g.rush > 0, clocktower: g.elapsed < before };
      window.boo.step(1);
      return { kind: mark.kind, lit: mark.lit, given: given[mark.kind] };
    });
    expect(gift.lit && gift.given, `the landmark of night 2: ${JSON.stringify(gift)}`);

    const boss = await page.evaluate(() => {
      const g = window.boo.game;
      const before = { night: g.night, score: g.score };
      window.boo.night(3);
      window.boo.step(1);
      const W = g.world;
      const loop = (middle, reach) => {
        const side = middle.clone().set(0, 1, 0).cross(middle).normalize();
        const front = middle.clone().cross(side);
        const a = reach / W.params.radius;
        g.onLoop({
          pts: Array.from({ length: 60 }, (_, i) => {
            const turn = (i / 60) * Math.PI * 2;
            return middle.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a) * Math.cos(turn)).addScaledVector(front, Math.sin(a) * Math.sin(turn)).normalize();
          }),
          bulbs: [],
        });
        window.boo.step(1);
      };
      g.humbugs.enabled = false;
      loop(W.burrows[0].n, 4);
      const plugged = W.burrows[0].closed && g.stats.plugged === 1;
      window.boo.king();
      window.boo.step(1);
      const king = g.humbugs.king;
      const hearts = [king.hearts];
      while (g.humbugs.king && hearts.length < 5) {
        loop(king.n.clone(), 4);
        hearts.push(king.hearts);
      }
      window.boo.step(3);
      const shut = W.burrows.every((hole) => hole.closed);
      window.boo.light(0.9);
      const ready = g.treeReady;
      loop(W.pole, 6);
      g.keeps = 'run';
      g.online.ranked = true;
      for (let i = 0; i < 2400 && g.state !== 'results'; i++) g.update(1 / 60, 1 / 60);
      const saved = JSON.parse(localStorage.getItem('boomas.run') || 'null');
      const end = { state: g.state, won: g.won, crowned: g.crowned, bonus: g.bonus, wishes: document.querySelectorAll('#res-goals li').length };
      window.boo.night(before.night);
      g.score = before.score;
      window.boo.step(3);
      return { plugged, hearts, shut, ready, end, saved: saved && { night: saved.night, seed: saved.seed } };
    });
    expect(boss.plugged && boss.shut && boss.hearts.at(-1) === 0, `burrows and the King: ${JSON.stringify(boss)}`);
    expect(boss.ready && boss.end.state === 'results' && boss.end.won && boss.end.crowned && boss.end.bonus > 0 && boss.end.wishes === 3, `a loop round the Great Tree: ${JSON.stringify(boss)}`);
    expect(boss.saved?.night === 4 && boss.saved.seed === 'ci-smoke', `the journey after night 3: ${JSON.stringify(boss)}`);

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

    await page.goto(`${base}?manual&lang=en&daily=${TODAY}&vs=5000`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.boo, null, { timeout: 60000 });
    await expectText('#btn-start', fill(EN['title.playDoor'], { n: 11 }), 'a shared link');
    await expectText('#title-note', fill(EN['mode.beat'], { score: '5,000' }), 'a shared link');

    await page.goto(`${base}?lang=en`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.boo, null, { timeout: 60000 });
    await expectText('#btn-start', fill(EN['title.continue'], { n: 4 }), 'coming back to a saved journey');
    await expectText('#btn-new', EN['title.new'], 'coming back to a saved journey');

    await page.goto(`${base}?lang=en&seed=a-friend`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.boo, null, { timeout: 60000 });
    await expectText('#btn-start', EN['title.start'], "a friend's planet");
    await expectText('#btn-home', fill(EN['title.back'], { n: 4 }), "a friend's planet");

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
const software = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const hardware = { channel: 'chrome', args: ['--ignore-gpu-blocklist'] };
const browser = await chromium.launch(process.env.SMOKE_GPU ? hardware : software);
let failed = 0;
try {
  for (const target of targets) if (!(await smoke(browser, target))) failed++;
} finally {
  await browser.close();
  server?.kill();
}
if (failed) process.exit(1);
