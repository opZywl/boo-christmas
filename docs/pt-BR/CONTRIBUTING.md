# Contribuindo

[← README](../../README.pt-BR.md) · [English](../CONTRIBUTING.md)

Relatos de bugs, ideias e pull requests são bem-vindos.

## Antes de abrir um pull request

1. Faça um fork do repositório e crie uma branch a partir da `main`.
2. Prepare as ferramentas como no [WORKSPACE.md](WORKSPACE.md) e rode `npm test` e `npm run test:e2e`.
3. Abra o pull request contra a `main`. O CI roda as mesmas verificações nele.

## Regras da casa

- O código-fonte roda sem bundle: módulos ES puros, sem build para jogar localmente e sem dependências em tempo de
  execução. O site publicado é o bundle do esbuild desse mesmo código, e o CI joga os dois.
- Sem arquivos de imagem ou de áudio. Geometria, texturas e som são gerados em código; a fonte e o three.js são os
  únicos binários.
- `vendor/three` é o three.js r187, sem modificações.
- Os caminhos no `index.html` continuam relativos, porque o site fica em `/boo-christmas/`.
- Todo texto que o jogador vê vai no `src/strings.js`, em inglês **e** em português, com os mesmos `{placeholders}`.
  O `npm test` falha se faltar uma chave em algum idioma ou se uma chave usada não existir.
- As mensagens de commit seguem o [Conventional Commits](https://www.conventionalcommits.org) (`feat: ...`, `fix: ...`).

## CI

Todo push e pull request roda o [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml):

| Job | O que faz |
|---|---|
| **Lint & checks** | ESLint e depois o `scripts/check.mjs`: todo arquivo que a página e os módulos carregam existe, com as mesmas maiúsculas e minúsculas do disco (o Windows perdoa a diferença, o GitHub Pages responde 404); nenhum caminho começando com `/`; todo id de elemento que o código procura existe no `index.html`; inglês e português têm os mesmos textos e placeholders, e toda chave de texto usada pela página e pelo código existe; todo link e imagem dos docs existe. |
| **Build & smoke test** | `npm run site` gera o bundle do esbuild em `_site/`, depois o `scripts/smoke.mjs` joga ele e o código sem bundle no Chromium headless: tela inicial em inglês, troca para português, noite 1 (piloto automático, um Humbug, uma guirlanda), resultado, noite 2 e volta para o inglês no menu de pausa, depois o calendário do Advento num 11 de dezembro (uma porta trancada, uma porta jogada até o fim, a imagem para compartilhar, a volta para a tela inicial) e um link compartilhado, além do painel online contra uma API simulada (entrar, lista de online, ranking, mapa, heartbeats e partida de treino fora do ranking). Falha com qualquer erro na página, `console.error`, request que falhou ou canvas vazio, e guarda os screenshots como artefato do build. |
| **Deploy to GitHub Pages** | só na `main`, depois que os dois jobs passam. |

## Deploy

O site é publicado pelo GitHub Pages com o **GitHub Actions** como origem (Settings → Pages). A cada push na `main`,
quando os dois jobs passam, o job de deploy publica a pasta `_site/` que acabou de ser testada (o `index.html` e o
`main.js` do bundle, `css`, `assets`, as licenças e a imagem de pré-visualização de links) em
<https://opzywl.github.io/boo-christmas/>. Pull requests nunca fazem deploy. Para publicar de novo sem commit, abra
**Actions → CI → Run workflow**.

## Dependabot

Uma vez por mês o Dependabot abre pull requests agrupados para as GitHub Actions e as ferramentas de desenvolvimento.
Pode fazer o merge quando o CI passar.

## Licença

Ao contribuir, você concorda que as suas mudanças são publicadas sob a
[GNU General Public License v3.0 ou posterior](../../LICENSE).
