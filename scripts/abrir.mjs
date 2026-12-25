import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { styleText } from 'node:util';

const RAIZ = resolve(import.meta.dirname, '..');
const PORTAS = [8000, 8001, 8002, 8003, 8004];
const PARTES = ['', 'src/main.js', 'vendor/three/three.module.js', 'css/style.css'];

const verde = (texto) => styleText('greenBright', String(texto));
const amarelo = (texto) => styleText('yellowBright', texto);
const vermelho = (texto) => styleText('redBright', String(texto));
const forte = (texto) => styleText('bold', texto);
const diga = (texto = '') => process.stdout.write(`${texto}\n`);
const nota = (texto) => diga(`        ${texto}`);
let passo = 0;
const etapa = (texto) => diga(`\n  ${forte(`[${++passo}/3]`)} ${texto}`);

async function falhar(motivo, ...dicas) {
  diga(`\n  ${vermelho('ERRO')}  ${motivo}`);
  for (const dica of dicas) nota(dica);
  if (process.stdin.isTTY) {
    process.stdout.write('\n  Aperte qualquer tecla para fechar. ');
    process.stdin.setRawMode(true).resume();
    await new Promise((pronto) => process.stdin.once('data', pronto));
    diga();
  }
  process.exit(1);
}

const livre = (porta, rede) =>
  new Promise((pronto) => {
    const teste = createServer();
    teste.once('error', () => pronto(0));
    teste.listen(porta, rede, () => {
      const { port } = teste.address();
      teste.close(() => pronto(port));
    });
  });

async function pedir(endereco, prazo = 3000) {
  try {
    const resposta = await fetch(endereco, { signal: AbortSignal.timeout(prazo) });
    return { codigo: resposta.status, texto: await resposta.text() };
  } catch {
    return { codigo: 0, texto: '' };
  }
}

async function escolherPorta() {
  for (const porta of PORTAS) {
    const { codigo, texto } = await pedir(`http://127.0.0.1:${porta}/`, 1500);
    if (/<title>Boo-christmas/i.test(texto)) return { porta, aberto: true };
    if (!codigo && (await livre(porta, '127.0.0.1')) && (await livre(porta, '0.0.0.0'))) return { porta, aberto: false };
    nota(`A porta ${porta} está com outro programa.`);
  }
  return { porta: await livre(0, '0.0.0.0'), aberto: false };
}

function abrirChrome(endereco) {
  if (process.env.BOO_SEM_NAVEGADOR) return nota('Navegador não aberto, porque BOO_SEM_NAVEGADOR está definida.');
  const avisar = (motivo) => nota(amarelo(`${motivo}Abra ${endereco} no seu navegador.`));
  if (process.platform !== 'win32') return avisar('');
  const chrome = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((pasta) => join(pasta, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    .find((caminho) => existsSync(caminho));
  if (!chrome) return avisar('Google Chrome não encontrado. ');
  spawn(chrome, [endereco], { detached: true, stdio: 'ignore' }).on('error', () => avisar('O Google Chrome não abriu. ')).unref();
}

const naRede = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((rede) => rede.family === 'IPv4' && !rede.internal)
    .map((rede) => rede.address);

process.on('uncaughtException', (erro) => falhar('O lançador parou por causa deste erro:', ...String(erro?.message ?? erro).split('\n').slice(0, 6)));

const pedido = (process.argv[2] ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

if (['ajuda', '/?', '-h', '--help'].includes(pedido)) {
  diga(`
  ${forte('Boo-christmas')}: como usar o abrir.cmd

  abrir.cmd           sobe o jogo neste computador e abre no Chrome
  abrir.cmd celular   também deixa abrir de um celular no mesmo Wi-Fi
  abrir.cmd ajuda     mostra esta explicação

  A porta é a 8000. Se ela estiver ocupada, o abrir.cmd usa a próxima livre.
  Com BOO_SEM_NAVEGADOR=1, o jogo sobe sem abrir o Chrome.
`);
  process.exit(0);
}
if (pedido && pedido !== 'celular') await falhar(`Não conheço a opção "${process.argv[2]}".`, 'Para ver as opções: abrir.cmd ajuda');

const celular = pedido === 'celular';
diga(`\n  ${forte('Boo-christmas')}${celular ? ' (computador e celular)' : ''}`);

etapa('Conferindo o Node.js e a porta');
const { porta, aberto } = await escolherPorta();
const endereco = `http://localhost:${porta}`;
if (aberto) {
  diga(`\n  ${verde('OK')}    O jogo já estava aberto em ${forte(endereco)}`);
  nota('Para parar, feche a janela em que ele foi iniciado.');
  abrirChrome(endereco);
  await esperar(process.stdout.isTTY ? 5000 : 0);
  process.exit(0);
}
nota(`Node.js ${process.versions.node}, porta ${porta}.`);

etapa('Subindo o jogo');
let erros = '';
const servidor = spawn(process.execPath, [join(RAIZ, 'scripts', 'serve.mjs'), String(porta), ...(celular ? ['--lan'] : [])], { cwd: RAIZ, stdio: ['ignore', 'ignore', 'pipe'] });
servidor.stderr.setEncoding('utf8').on('data', (texto) => (erros += texto));
process.on('exit', () => servidor.kill());
process.on('SIGINT', () => {
  diga(`\n  ${verde('OK')}    Jogo encerrado.`);
  process.exit(0);
});
let parou = false;
servidor.on('exit', () => (parou = true));
for (let i = 0; i < 40 && !parou; i++) {
  if ((await pedir(`${endereco}/`, 1000)).codigo) break;
  await esperar(250);
}
if (parou) await falhar('O servidor do jogo não subiu.', ...erros.trim().split('\n').slice(-6));
nota('Nada para instalar: o jogo roda direto dos arquivos.');

etapa('Conferindo os endereços');
for (const parte of PARTES) {
  const { codigo } = await pedir(`${endereco}/${parte}`, 10_000);
  nota(`${codigo === 200 ? verde(codigo) : vermelho(codigo || '---')}  ${endereco}/${parte}`);
  if (codigo !== 200) await falhar('Falta uma parte do jogo.', 'Baixe o projeto de novo e extraia tudo antes de abrir.');
}

process.title = `Boo-christmas em ${endereco} (feche para parar)`;
diga(`\n  ${verde('OK')}    Boo-christmas no ar em ${forte(endereco)}`);
if (celular) {
  const enderecos = naRede();
  if (!enderecos.length) nota(amarelo('Não achei uma rede. Ligue o Wi-Fi e abra de novo.'));
  for (const ip of enderecos) nota(`No celular, no mesmo Wi-Fi: ${forte(`http://${ip}:${porta}`)}`);
  if (enderecos.length > 1) nota('Se um não abrir, tente o outro.');
  nota('Enquanto esta janela estiver aberta, quem estiver na sua rede consegue abrir a pasta do jogo.');
}
nota('O ranking online só funciona no endereço publicado.');
nota('Para parar, feche esta janela ou aperte Ctrl+C.');
abrirChrome(endereco);
diga();
servidor.on('exit', async () => {
  await esperar(500);
  await falhar('O servidor do jogo parou.', ...erros.trim().split('\n').filter(Boolean).slice(-6));
});
