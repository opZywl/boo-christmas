# Política de segurança

[← README](../../README.pt-BR.md) · [English](../SECURITY.md)

## Versões com suporte

Não há versões numeradas para acompanhar. As correções de segurança vão para a `main`, que é a versão que está no ar.

## Como avisar de uma falha

Não abra uma issue pública. Use um destes canais privados:

- o botão **Report a vulnerability**, na aba [Security](https://github.com/opZywl/boo-christmas/security/advisories/new) do
  repositório;
- ou o e-mail contato@lucas-lima.dev.

Diga o que acontece, como reproduzir e qual é o impacto. Uma pessoa só cuida do jogo, então não há prazo fixo para a
resposta.

Teste na sua cópia, com `abrir.cmd` ou `npm start`. Não rode varreduras nem testes de carga no jogo publicado ou no
ranking, e não mande pontuação inventada para ele.

## O que entra

| Parte | Como funciona | O que seria uma falha |
|---|---|---|
| A página | Um site estático: HTML, CSS e um script, todos servidos do mesmo endereço | Código de outra pessoa rodando na página |
| Texto de outros jogadores | Apelidos e usuários do GitHub chegam do ranking e são escritos como texto | Um apelido que vira HTML ou script na tela de outra pessoa |
| Links de um planeta | `?seed`, `?daily`, `?advent`, `?vs` e as outras opções do endereço | Um link que mude ou leia os dados do jogo de quem abriu |
| O ranking | Uma API pequena, que só aceita pontuação vinda do endereço do jogo | Escrever como outro jogador, ou ler algo que não está no painel de jogadores |

Uma chave que apareça no código ou no histórico do git também entra.

## O que acontece com os seus dados

- **Jogando:** a sua jornada, o seu recorde, as suas estrelas, o idioma, o som e a vibração ficam no seu navegador, no
  `localStorage`. A página
  pergunta ao ranking quem está online, para mostrar o número na tela inicial, e não manda nada sobre você nem sobre a sua
  noite.
- **Jogando online, só se você entrar:** o jogo manda o seu apelido, o seu GitHub, se você digitou um, o idioma, a noite e
  a pontuação, a cada 15 segundos, enquanto a aba está visível. Quem joga vê o seu apelido, o seu GitHub, o seu país e um
  ponto no mapa, arredondado para uns 50 km. As fotos dos jogadores vêm do GitHub.
- **Rastreamento:** não há analytics, anúncio nem cookie de rastreamento.

Para apagar o que está no seu computador, limpe os dados do site no navegador. Para sair do ranking, escreva para o e-mail
acima.

## O que não entra

- Falhas do GitHub, da Vercel ou do Supabase. Avise cada serviço.
- Pontuação feita pelo console: essas partidas contam como treino e não vão para o ranking.
- Derrubar o jogo com pedidos demais.
- Ataques que dependem de alguém que já controla o seu computador ou navegador.
