# Arquitetura

[← README](../../README.pt-BR.md) · [English](../ARCHITECTURE.md)

## Estrutura

```
index.html        página + marcação da interface
css/style.css     interface
src/main.js       renderizador, câmera, regras, pontuação, o fluxo de uma noite
src/world.js      o planeta e tudo o que está em cima dele
src/scenery/      as peças de cada bioma: árvores, casas, postes, objetos, o marco e o chão
src/ghost.js      o Boo (shader do corpo, rosto, física do gorro)
src/garland.js    o fio de luzinhas + detecção de laços
src/humbugs.js    os Humbugs, o Rei deles, e os bonecos de neve que jogam bolas de neve neles
src/goals.js      os três pedidos da noite
src/journey.js    a jornada salva no navegador entre uma visita e outra
src/haptics.js    a vibração, nos celulares que têm
src/presents.js   presentes
src/pickups.js    power-ups na neve: estrela cadente, guirlanda, bengala de doce
src/wreath.js     o anel-guia da guirlanda e a força que prende o Boo a ele
src/minimap.js    o globo: o planeta inteiro projetado num canvas 2D
src/fx.js         partículas, ondas de choque, fogos de artifício
src/sky.js        aurora, estrelas, lua, atmosfera, neve caindo
src/audio.js      música sintetizada + efeitos sonoros
src/ui.js         HUD / menus / indicadores na borda da tela
src/input.js      teclado, ponteiro, toque, controle
src/screens.js    qual menu está na frente: foco, e andar por ele com o teclado ou o controle
src/view.js       o tamanho da janela e as áreas seguras do celular
src/strings.js    todo texto que o jogador vê, em inglês e em português do Brasil
src/i18n.js       o idioma: t(), formato dos números, os botões EN / PT
src/modes.js      o desafio do dia e o calendário do Advento: datas, sementes, links, estrelas salvas
src/challenges.js o calendário na tela inicial e o botão do desafio
src/share.js      a imagem do resultado, o menu de compartilhar do celular e o painel
src/online.js     conversa com a API online: presença, ranking, pontuação
src/players.js    o painel de jogadores (Tab): quem está online, o ranking, o mapa-múndi
src/worldmap.js   um mapa-múndi pontilhado desenhado a partir de uma máscara de terra do Natural Earth
vendor/three      three.js r187 (sem modificações) + os dois addons de pós-processamento usados
assets/fonts      a fonte Fredoka da interface
scripts/          serve.mjs, build.mjs, site.mjs, check.mjs, smoke.mjs
docs/             estes documentos, screenshots e a animação do README
.github/          CI + deploy no GitHub Pages, Dependabot
```

## Como funciona

- **Sem imagens nem áudio.** Geometria, texturas, shaders, música e efeitos sonoros são todos gerados em código. Os
  únicos arquivos binários são a fonte da interface e o próprio three.js.
- **O laço vive numa esfera.** O rastro é uma polilinha de vetores unitários. Um laço fecha quando um novo arco de
  círculo máximo cruza um antigo (`arcIntersect` em `src/utils.js`), ou passa perto o bastante para encaixar. A região
  fechada é achatada com uma projeção *gnomônica*, que transforma círculos máximos em retas, então um teste comum de
  ponto-dentro-de-polígono em 2D continua exato, e é triangulada para o preenchimento com glitter.
- **O minimapa não é uma segunda renderização.** Tudo nele é um ponto na esfera unitária, então o `src/minimap.js` só
  projeta esses pontos ortograficamente num canvas 2D, no referencial do próprio Boo (direita da tela, cima da tela,
  para fora do planeta). O Boo fica no centro, e um círculo máximo que passa por ele vira uma reta pelo centro: a
  direção de qualquer ponto é a direção para onde ir, mesmo do outro lado, que você vê através do vidro.
- **A guirlanda faz geometria esférica.** Um círculo de raio angular *a* numa esfera de raio R tem circunferência
  2πR·sen *a*, então o anel que gasta um fio de comprimento L tem a = asen(L / 2πR) (o jogo deixa uma folga para as
  oscilações). O `src/wreath.js` testa duas dúzias desses círculos passando pelo Boo e fica com o que tem mais coisa
  apagada dentro.
- **O tamanho do planeta não é constante.** Cada noite define o raio (30 unidades na primeira, 42 na sexta), então nada
  guarda esse valor; distâncias são unidades do mundo e são divididas pelo raio quando se precisa de um ângulo. Um bioma
  é um punhado de números em `src/config.js`: altura e agitação do ruído do terreno, o que é plantado, e uma paleta para
  neve, gelo, névoa, luzes e aurora.
- **Um bioma também é um kit.** O `src/world.js` decide onde cada coisa fica, a partir da semente; um arquivo em
  `src/scenery/` diz o que ela é naquele lugar: a forma da árvore, da casa, do poste e do boneco de neve, os objetos que
  só existem ali e o marco. Tudo o que é do mesmo tipo é uma malha instanciada só, então um planeta mais rico custa menos
  chamadas de desenho do que a primeira versão. O que os kits acrescentam é colocado por um sorteio próprio, e assim as
  árvores e casas de uma semente antiga continuam exatamente onde estavam.
- **Vento numa esfera precisa girar em volta de algo** (não dá para pentear uma bola cabeluda sem redemoinho), então a
  nevasca sopra em círculos em volta de um eixo perpendicular ao ponto onde a noite começa: força total ali, sumindo
  perto das pontas do eixo. A neve é carregada em volta do mesmo eixo no vertex shader.
- **Os indicadores da borda conhecem o horizonte.** Algo do outro lado do planeta ainda projeta um ponto na tela,
  atravessando o planeta, o que não faz sentido. Para esses, a seta aponta pela tangente que você seguiria.
- **Música adaptativa.** O `src/audio.js` é um pequeno sequenciador WebAudio tocando uma canção de caixinha de música
  original. Ela começa esparsa e em tom menor; conforme o espírito do planeta sobe, ganha baixo, arpejos, sinos de trenó
  e andamento, e aos 50% modula para o maior paralelo no início de um compasso. Os sininhos que tocam quando algo acende
  são quantizados para o tom em que a música está.
- **É um fantasma.** Ele não tem colisão nenhuma. Quando algo sólido está na frente, você o vê *através* da coisa (uma
  segunda passada da mesma malha com o teste de profundidade invertido). Ele não faz sombra, mas o gorro faz.
- **Os Humbugs** são besouros listrados como bala de hortelã. Desculpa. Quatro tipos dividem o mesmo corpo e uma pequena
  máquina de estados (sair, passear, procurar, roer, perseguir, fugir, virado, tonto…); um tipo é uma linha de números em
  `src/config.js` mais um material. O que sai do chão, e quando um power-up cai, é sorteado pela semente do planeta,
  então todo mundo que joga o desafio do dia encontra os mesmos.
- **As regras com que um ranking foi feito ficam.** `nightParams().classic` é verdadeiro nos desafios até o Natal de 2026,
  e tudo o que veio depois (marcos, tocas, o Rei, os pedidos, o laço na Grande Árvore) consulta isso.
- **A renderização** usa o pipeline de saída HDR embutido do three.js r187 (`outputBufferType` +
  `renderer.setEffects`): a cena é renderizada num alvo half-float com multisample, o bloom só pega valores acima de 1.0
  (então só brilha o que está realmente *aceso*), e depois vem o tone-mapping ACES.
- **As poças de luz** na neve são discos aditivos desenhados logo depois do terreno, sem teste de profundidade, então
  acompanham os morros sem z-fighting e todo o resto é desenhado por cima.
- **Dois idiomas.** Todo texto que o jogador vê é uma chave em `src/strings.js`, em inglês e em português do Brasil. A
  marcação estática usa atributos `data-i18n`; o código chama `t('chave', { valores })`. Um script curto dentro do
  `index.html` escolhe o idioma antes de tudo carregar (o endereço, a escolha salva e por último o navegador), então a
  tela de carregamento já aparece no idioma certo. Os números e o relógio também seguem o idioma: `6,825` e relógio
  de 12 horas (9:00 PM) em inglês, `6.825` e relógio de 24 horas (21:00) em português.
- **Online, sem servidor de jogo.** O jogo continua sendo um site estático. A parte online é uma API pequena no
  portfólio do autor (`lucas-lima.xyz/api/v1/boo`, Next.js na Vercel) com o Supabase por trás. Cada jogador ganha um id
  aleatório guardado no navegador; a cada 15 segundos, e só com a aba visível, o jogo informa nick, noite e pontuação e
  recebe quem mais está online. A chave secreta fica no servidor, que só aceita escrita vinda do endereço do jogo, limita
  requisições por IP, confere o usuário na API do GitHub e arredonda a localização em meio grau. Uma pontuação só entra
  no ranking se o servidor viu a noite rodando por pelo menos 25 segundos. Se a API não responder, o jogo roda offline
  como antes.
- **Um planeta por dia, sem servidor.** O desafio de uma data é só a semente `daily-AAAA-MM-DD` e um número de noite
  calculado a partir da mesma data (`src/modes.js`), então cada navegador monta o mesmo planeta sozinho. A porta N do
  calendário do Advento é o desafio do dia N de dezembro. Um desafio começa sem pontos e com o fio e a velocidade que o
  jogo esperaria naquela noite, guarda a partida normal e a devolve no fim. A pontuação vai para `/challenge` na API,
  que só aceita uma data enquanto for aquele dia em algum lugar do mundo, e nunca conta para o ranking geral.
- **A imagem compartilhada é o próprio jogo.** Quando a noite acaba, o renderizador desenha um quadro extra de 720×1280
  com a mesma câmera em órbita, copiado para um canvas 2D na mesma tarefa (por isso o WebGL não precisa de
  `preserveDrawingBuffer`), e por cima vão as estrelas, a pontuação e o logo, tudo desenhado em código. Ela fica pronta
  antes do toque em Compartilhar, porque o celular só abre o menu direto de um toque.
- **O planeta é procedural e tem semente:** terreno com ruído Perlin numa esfera-cubo, vilas, bosques e lagos
  posicionados por amostragem com rejeição.

## Terceiros

| | Licença | |
|---|---|---|
| [three.js](https://threejs.org) r187 | MIT | [`vendor/three/LICENSE`](../../vendor/three/LICENSE) |
| Fonte [Fredoka](https://fonts.google.com/specimen/Fredoka) | SIL Open Font License 1.1 | [`assets/fonts/OFL.txt`](../../assets/fonts/OFL.txt) |
| [Natural Earth](https://www.naturalearthdata.com) 1:110m (terra) | Domínio público | a máscara de terra em `src/worldmap.js` |
