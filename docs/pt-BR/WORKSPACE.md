# Montando o ambiente

[← README](../../README.pt-BR.md) · [English](../WORKSPACE.md)

O jogo é feito só de módulos ES, sem etapa de build e sem dependências em tempo de execução. O Node.js só é necessário
para o servidor local e as ferramentas de desenvolvimento.

## Requisitos

- [Node.js](https://nodejs.org) 20.19 ou mais novo (o CI usa o 24)
- Git
- Um navegador com WebGL 2

## Rodando o jogo

```sh
git clone https://github.com/opZywl/boo-christmas.git
cd boo-christmas
npm start
```

No Windows, o `.\abrir.cmd` faz isso por você: confere o Node.js, liga o servidor, espera ele responder e abre o jogo
no Chrome. O `.\abrir.cmd celular` deixa também um celular no mesmo Wi-Fi entrar.

Nos outros sistemas, abra <http://localhost:8000>. Qualquer servidor estático também serve (`python3 -m http.server 8000`). Abrir o
`index.html` direto do disco não funciona: os navegadores bloqueiam imports de módulos vindos de `file://`.

Para jogar no celular, conecte-o no mesmo Wi-Fi e rode `npm run start:lan`; ele mostra o endereço para abrir. Enquanto
estiver rodando, qualquer aparelho da sua rede consegue ler a pasta do jogo.

## Ferramentas de desenvolvimento

```sh
npm ci                              # ESLint, esbuild e Playwright
npx playwright install chromium     # uma vez, para o teste no navegador
```

| Comando | O que faz |
|---|---|
| `npm start` | servidor local na porta 8000 (`npm run start:lan` para acessar pelo celular) |
| `npm test` | ESLint e depois `scripts/check.mjs` (arquivos, imports, maiúsculas e minúsculas, ids de elementos, links dos docs) |
| `npm run test:e2e` | joga uma noite no Chromium headless, com screenshots em `test-results/` |
| `npm run build` | bundle com esbuild em `dist/`: um arquivo minificado em vez de 47 módulos (271 kB compactado em vez de 619 kB) |
| `npm run site` | gera o bundle e copia exatamente o que o GitHub Pages publica para `_site/` |
| `npm run test:e2e -- _site .` | o teste no navegador no bundle publicado e no código sem bundle, do jeito que o CI roda |
| `SMOKE_GPU=1` antes dele | o mesmo teste no seu Chrome com a placa de vídeo: segundos em vez de minutos |

## A API do console

Abra as ferramentas de desenvolvedor na página do jogo e experimente:

| | |
|---|---|
| `boo.light(0.5)` | acende metade do planeta (`boo.light(1)` vence a noite) |
| `boo.bug()` | faz aparecer um Humbug |
| `boo.king()` | acorda o Rei Humbug |
| `boo.pickup('wreath')` | solta um power-up: `'star'`, `'wreath'` ou `'cane'` |
| `boo.autopilot()` | deixa o Boo jogar sozinho |
| `boo.night(3)` | pula para a noite 3 |
| `boo.step(1)` | com `?manual` no endereço, avança o jogo em um segundo |

O `?manual` para o loop de quadros para que um teste conduza o jogo com `boo.step(segundos)`. É assim que o
[`scripts/smoke.mjs`](../../scripts/smoke.mjs) joga sem tela: carrega a página, avança a simulação e tira um screenshot.
