# Setting up a Workspace

[← README](../README.md) · [Português](pt-BR/WORKSPACE.md)

The game is plain ES modules with no build step and no runtime dependencies. Node.js is only needed for the local
server and the dev tools.

## Requirements

- [Node.js](https://nodejs.org) 20.19 or newer (CI uses 24)
- Git
- A browser with WebGL 2

## Running the game

```sh
git clone https://github.com/opZywl/boo-christmas.git
cd boo-christmas
npm start
```

On Windows, `.\abrir.cmd` does it for you: it checks Node.js, starts the server, waits until it answers and opens the
game in Chrome. `.\abrir.cmd celular` also lets a phone on the same Wi-Fi in.

Otherwise open <http://localhost:8000>. Any static server works too (`python3 -m http.server 8000`). Opening `index.html`
straight from disk does not: browsers block module imports from `file://`.

To play on a phone, connect it to the same Wi-Fi and run `npm run start:lan`; it prints the address to open. While it
runs, anything on your network can read the game folder.

## Dev tools

```sh
npm ci                              # ESLint, esbuild and Playwright
npx playwright install chromium     # once, for the browser test
```

| Command | What it does |
|---|---|
| `npm start` | local server on port 8000 (`npm run start:lan` to reach it from a phone) |
| `npm test` | ESLint, then `scripts/check.mjs` (files, imports, letter case, element ids, doc links) |
| `npm run test:e2e` | plays a night in headless Chromium, screenshots in `test-results/` |
| `npm run build` | esbuild bundle in `dist/`: one minified file instead of 47 modules (271 kB gzipped instead of 619 kB) |
| `npm run site` | builds the bundle and copies exactly what GitHub Pages serves into `_site/` |
| `npm run test:e2e -- _site .` | the browser test on the published bundle and on the unbundled source, as CI runs it |
| `SMOKE_GPU=1` before it | the same test in your own Chrome with the graphics card: seconds instead of minutes |

## The console API

Open the dev tools on the game page and try:

| | |
|---|---|
| `boo.light(0.5)` | light half the planet (`boo.light(1)` wins the night) |
| `boo.bug()` | spawn a Humbug |
| `boo.king()` | wake the King Humbug |
| `boo.pickup('wreath')` | drop a power-up: `'star'`, `'wreath'` or `'cane'` |
| `boo.autopilot()` | let Boo play by himself |
| `boo.night(3)` | jump to night 3 |
| `boo.step(1)` | with `?manual` in the address, advance the game by one second |

`?manual` stops the frame loop so a test can drive the game with `boo.step(seconds)`. That is how
[`scripts/smoke.mjs`](../scripts/smoke.mjs) plays it headlessly: load the page, step the simulation, take a screenshot.
