# Contributing

[← README](../README.md) · [Português](pt-BR/CONTRIBUTING.md)

Bug reports, ideas and pull requests are welcome.

## Before opening a pull request

1. Fork the repository and branch from `main`.
2. Set up the dev tools as in [WORKSPACE.md](WORKSPACE.md), then run `npm test` and `npm run test:e2e`.
3. Open the pull request against `main`. CI runs the same checks on it.

## Ground rules

- The source runs unbundled: plain ES modules, no build step needed to play it locally and no runtime dependencies.
  The published site is the esbuild bundle of that same source, and CI plays both.
- No image or audio files. Geometry, textures and sound are generated in code; the font and three.js are the only
  binaries.
- `vendor/three` is three.js r187, unmodified.
- Paths in `index.html` stay relative, because the site lives under `/boo-christmas/`.
- Every text the player sees goes in `src/strings.js`, in English **and** Portuguese, with the same `{placeholders}`.
  `npm test` fails if a key is missing in either language or not used where it should be.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org) (`feat: ...`, `fix: ...`).

## CI

Every push and pull request runs [`.github/workflows/ci.yml`](../.github/workflows/ci.yml):

| Job | What it does |
|---|---|
| **Lint & checks** | ESLint, then `scripts/check.mjs`: every file the page and its modules load exists, with the same letter case as on disk (Windows forgives a wrong case, GitHub Pages answers 404); no root-relative paths; every element id the code looks up is in `index.html`; English and Portuguese have the same texts and placeholders, and every text key the page and the code use exists; every link and image in the docs exists. |
| **Build & smoke test** | `npm run site` builds the esbuild bundle into `_site/`, then `scripts/smoke.mjs` plays it and the unbundled source in headless Chromium: title in English, switch to Portuguese, night 1 (autopilot, a Humbug, a wreath), results, night 2, switch back to English in the pause menu, then the Advent calendar on a December 11 (a locked door, a door played to the end, the shared picture, the way back to the title) and a shared link, plus the online panel against a mocked API (join, online list, ranking, map, heartbeats, practice runs left out of the ranking). It fails on any page error, `console.error`, failed request or blank canvas, and keeps the screenshots as a build artifact. |
| **Deploy to GitHub Pages** | `main` only, after both jobs pass. |

## Deploy

The site is published by GitHub Pages with **GitHub Actions** as its source (Settings → Pages). On every push to `main`,
once both jobs pass, the deploy job publishes the `_site/` folder that was just tested (the bundled `index.html` and
`main.js`, `css`, `assets`, the licenses and the link-preview image) to <https://opzywl.github.io/boo-christmas/>. Pull requests
never deploy. To publish again without a commit, open **Actions → CI → Run workflow**.

## Dependabot

Once a month Dependabot opens grouped pull requests for the GitHub Actions and the dev tools. Merge them once CI passes.

## License

By contributing you agree that your changes are released under the
[GNU General Public License v3.0 or later](../LICENSE).
