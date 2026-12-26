import { t } from './i18n.js';

const W = 1080;
const H = 1920;
const INK = '#0b1030';
const GOLD = '#ffd257';
const SNOW = '#f4f8ff';
const FAMILY = '"Fredoka", system-ui, sans-serif';
const TAU = Math.PI * 2;
const STAR = new Path2D('M24 3l6.2 13.4 14.6 1.8-10.8 10 2.8 14.4L24 35.4 11.2 42.6 14 28.2 3.2 18.2l14.6-1.8z');
const HAT = new Path2D('M20 66C24 26 62 4 92 16c16 7 22 22 20 40-9-13-22-17-33-13 8 9 11 18 11 26z');

const font = (weight, size) => `${weight} ${size}px ${FAMILY}`;

async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  await Promise.all([font(700, 110), font(600, 44), font(500, 34)].map((f) => document.fonts.load(f))).catch(() => null);
}

function pill(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx, text, weight, size, max) {
  let s = size;
  ctx.font = font(weight, s);
  while (s > 18 && ctx.measureText(text).width > max) {
    s -= 2;
    ctx.font = font(weight, s);
  }
  return s;
}

function outlined(ctx, text, x, y, fill, width) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.shadowColor = 'rgba(5, 8, 30, 0.6)';
  ctx.shadowOffsetY = width * 0.45;
  ctx.strokeText(text, x, y);
  ctx.restore();
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function letters(size) {
  const word = 'CHRISTMAS';
  const pad = Math.ceil(size * 0.3);
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font(700, size);
  const width = Math.ceil(probe.measureText(word).width);
  const c = document.createElement('canvas');
  c.width = width + pad * 2;
  c.height = Math.ceil(size * 1.5);
  const base = Math.round(size * 1.05);
  const g = c.getContext('2d');
  g.font = font(700, size);
  g.textBaseline = 'alphabetic';
  const red = g.createLinearGradient(0, base - size * 0.75, 0, base);
  red.addColorStop(0, '#ff6a80');
  red.addColorStop(0.6, '#ea2f4b');
  red.addColorStop(1, '#b3162f');
  g.fillStyle = red;
  g.fillText(word, pad, base);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = '#fff';
  const line = base - size * 0.6;
  g.fillRect(0, 0, c.width, line);
  const bump = size * 0.11;
  for (let x = 0; x < c.width; x += bump * 1.8) {
    g.beginPath();
    g.arc(x, line, bump, 0, TAU);
    g.fill();
  }
  return { canvas: c, width, pad, base };
}

function logo(ctx, cx, baseline, size) {
  ctx.font = font(700, size);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const wB = ctx.measureText('B').width;
  const eye = size * 0.34;
  const eyeGap = size * 0.07;
  const dashW = size * 0.26;
  const word = letters(size);
  const total = wB + eyeGap + eye * 2 + eyeGap + eye * 2 + eyeGap + dashW + eyeGap + word.width;
  let x = cx - total / 2;

  const white = ctx.createLinearGradient(0, baseline - size * 0.75, 0, baseline);
  white.addColorStop(0.35, '#ffffff');
  white.addColorStop(0.95, '#c9ddff');
  outlined(ctx, 'B', x, baseline, white, size * 0.17);

  const hatScale = (size * 0.6) / 130;
  ctx.save();
  ctx.translate(x - size * 0.17 + size * 0.3, baseline - size * 0.83 + size * 0.23);
  ctx.rotate((-17 * Math.PI) / 180);
  ctx.scale(hatScale, hatScale);
  ctx.translate(-65, -50);
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#ef3b55';
  ctx.stroke(HAT);
  ctx.fill(HAT);
  ctx.fillStyle = '#fff';
  pill(ctx, 8, 58, 92, 27, 13.5);
  ctx.stroke();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(113, 60, 12, 0, TAU);
  ctx.stroke();
  ctx.fill();
  ctx.restore();

  x += wB + eyeGap;
  for (let i = 0; i < 2; i++) {
    const ex = x + eye;
    const ey = baseline - eye * 0.96;
    ctx.beginPath();
    ctx.arc(ex, ey, eye, 0, TAU);
    ctx.lineWidth = size * 0.17;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = SNOW;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + eye * 0.12, ey + eye * 0.18, eye * 0.5, 0, TAU);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - eye * 0.05, ey - eye * 0.05, eye * 0.17, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
    x += eye * 2 + eyeGap;
  }

  const dashH = size * 0.13;
  const dashY = baseline - size * 0.33;
  pill(ctx, x, dashY, dashW, dashH, dashH * 0.45);
  ctx.lineWidth = size * 0.12;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, dashY, dashW, dashH);
  ctx.strokeStyle = '#ef3b55';
  ctx.lineWidth = dashW * 0.11;
  for (let s = -dashW; s < dashW * 2; s += dashW * 0.26) {
    ctx.beginPath();
    ctx.moveTo(x + s, dashY + dashH);
    ctx.lineTo(x + s + dashH, dashY);
    ctx.stroke();
  }
  ctx.restore();
  x += dashW + eyeGap;

  ctx.font = font(700, size);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.17;
  ctx.shadowColor = 'rgba(5, 8, 30, 0.6)';
  ctx.shadowOffsetY = size * 0.08;
  ctx.strokeText('CHRISTMAS', x, baseline);
  ctx.restore();
  ctx.drawImage(word.canvas, x - word.pad, baseline - word.base);
}

function star(ctx, cx, cy, size, on) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 48, size / 48);
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.fillStyle = on ? GOLD : '#2b387f';
  ctx.stroke(STAR);
  ctx.fill(STAR);
  ctx.restore();
}

function lights(ctx) {
  const colors = ['#ff4d63', '#ffd257', '#3fe08a', '#5aa0ff', '#ff7ac0'];
  const swags = 4;
  const w = W / swags;
  const y0 = 96;
  const sag = 56;
  ctx.save();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#0f3a2c';
  ctx.beginPath();
  for (let i = 0; i < swags; i++) {
    ctx.moveTo(i * w, y0);
    ctx.quadraticCurveTo(i * w + w / 2, y0 + sag * 2, (i + 1) * w, y0);
  }
  ctx.stroke();
  let n = 0;
  for (let i = 0; i < swags; i++) {
    for (const k of [0.04, 0.27, 0.5, 0.73, 0.96]) {
      const x = (i + k) * w;
      const y = y0 + 4 * sag * k * (1 - k) + 16;
      ctx.shadowColor = colors[n % colors.length];
      ctx.shadowBlur = 34;
      ctx.fillStyle = colors[n % colors.length];
      ctx.beginPath();
      ctx.ellipse(x, y, 12, 17, 0, 0, TAU);
      ctx.fill();
      n++;
    }
  }
  ctx.restore();
}

function backdrop(ctx, scene) {
  ctx.fillStyle = '#0c1140';
  ctx.fillRect(0, 0, W, H);
  if (!scene || !scene.width || !scene.height) return;
  const k = Math.max(W / scene.width, H / scene.height);
  const dw = scene.width * k;
  const dh = scene.height * k;
  ctx.drawImage(scene, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

function chip(ctx, text, y, h, size) {
  fit(ctx, text, 700, size, W - 200);
  const w = ctx.measureText(text).width + h;
  pill(ctx, W / 2 - w / 2, y, w, h, h / 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, y + h / 2 + size * 0.05);
  ctx.textBaseline = 'alphabetic';
}

export function drawCard(scene, info) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  backdrop(ctx, scene);
  const top = ctx.createLinearGradient(0, 0, 0, 720);
  top.addColorStop(0, 'rgba(6, 9, 34, 0.7)');
  top.addColorStop(0.6, 'rgba(6, 9, 34, 0.32)');
  top.addColorStop(1, 'rgba(6, 9, 34, 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 720);
  const bottom = ctx.createLinearGradient(0, 900, 0, H);
  bottom.addColorStop(0, 'rgba(6, 9, 34, 0)');
  bottom.addColorStop(0.24, 'rgba(6, 9, 34, 0.5)');
  bottom.addColorStop(0.52, 'rgba(6, 9, 34, 0.86)');
  bottom.addColorStop(1, 'rgba(6, 9, 34, 0.96)');
  ctx.fillStyle = bottom;
  ctx.fillRect(0, 900, W, H - 900);

  lights(ctx);
  logo(ctx, W / 2, 440, 120);
  if (info.mode) chip(ctx, info.mode, 494, 78, 42);

  ctx.textAlign = 'center';
  const s = fit(ctx, info.title, 700, 66, W - 120);
  outlined(ctx, info.title, W / 2, 1080, SNOW, s * 0.16);

  const size = 138;
  for (let i = 0; i < 3; i++) star(ctx, W / 2 + (i - 1) * 166, i === 1 ? 1156 : 1172, i === 1 ? size * 1.16 : size, i < info.stars);

  const big = fit(ctx, info.score, 700, 190, W - 220);
  outlined(ctx, info.score, W / 2, 1390, SNOW, big * 0.13);
  ctx.font = font(600, 44);
  ctx.fillStyle = GOLD;
  ctx.fillText(info.pts, W / 2, 1464);
  ctx.fillStyle = 'rgba(219, 230, 255, 0.95)';
  fit(ctx, info.stats, 500, 34, W - 120);
  ctx.fillText(info.stats, W / 2, 1508);

  chip(ctx, info.cta, 1522, 66, 36);
  ctx.fillStyle = SNOW;
  fit(ctx, info.link, 600, 34, W - 120);
  ctx.fillText(info.link, W / 2, 1626);
  ctx.fillStyle = 'rgba(210, 222, 255, 0.8)';
  ctx.font = font(500, 28);
  ctx.fillText(info.by, W / 2, 1672);
  return canvas;
}

export async function makeCard(renderScene, info) {
  await loadFonts();
  const canvas = drawCard(renderScene(720, 1280), info);
  const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.9); });
  if (!blob) throw new Error('toBlob returned nothing');
  return { blob, file: new File([blob], 'boo-christmas.jpg', { type: 'image/jpeg' }), url: URL.createObjectURL(blob) };
}

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function canShareNatively() {
  return !!navigator.share && !!window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
}

export async function nativeShare(card, text) {
  const files = card && navigator.canShare && navigator.canShare({ files: [card.file] }) ? [card.file] : null;
  const ios = !!files && isIOS();
  let copied = Promise.resolve(false);
  if (ios && navigator.clipboard && navigator.clipboard.writeText) copied = navigator.clipboard.writeText(text).then(() => true, () => false);
  try {
    await navigator.share(ios ? { files } : files ? { files, text } : { text });
    return ios && (await copied) ? 'ios' : 'shared';
  } catch (err) {
    return err && (err.name === 'AbortError' || err.name === 'InvalidStateError') ? 'cancelled' : 'failed';
  }
}

export async function copyImage(card) {
  if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === 'undefined') return false;
  const png = (async () => {
    const img = await createImageBitmap(card.blob);
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return new Promise((done) => c.toBlob(done, 'image/png'));
  })();
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

const $ = (id) => document.getElementById(id);

export class SharePanel {
  constructor(hooks) {
    this.hooks = hooks;
    this.screen = $('share');
    this.info = null;
    this.card = null;
    $('btn-share-close').addEventListener('click', () => this.close());
    this.screen.addEventListener('click', (e) => { if (e.target === this.screen) this.close(); });
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || !this.isOpen) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }, { capture: true });
    $('btn-share-text').addEventListener('click', () => this.copyText());
    $('btn-share-image').addEventListener('click', () => this.copyPicture());
    $('btn-share-image').hidden = !(navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined');
  }

  get isOpen() {
    return !this.screen.classList.contains('hidden');
  }

  open(card, info, pending = false) {
    this.info = info;
    $('btn-share-wa').href = `https://wa.me/?text=${encodeURIComponent(info.text)}`;
    $('btn-share-save').download = `${info.name}.jpg`;
    this.update(card);
    this.say(card || !pending ? '' : t('share.making'));
    this.screen.classList.remove('hidden');
    setTimeout(() => { if (this.isOpen) $('btn-share-close').focus({ preventScroll: true }); }, 60);
  }

  update(card) {
    this.card = card;
    const img = $('share-img');
    const save = $('btn-share-save');
    img.hidden = !card;
    if (!card) {
      if (this.isOpen) this.say('');
      img.removeAttribute('src');
      save.removeAttribute('href');
      save.setAttribute('aria-disabled', 'true');
      return;
    }
    img.src = card.url;
    img.alt = this.info ? this.info.text.split('\n')[0] : '';
    save.href = card.url;
    save.removeAttribute('aria-disabled');
    if (this.isOpen) this.say('');
  }

  close() {
    if (!this.isOpen) return;
    if (this.screen.contains(document.activeElement)) document.activeElement.blur();
    this.screen.classList.add('hidden');
  }

  say(text) {
    $('share-msg').textContent = text;
  }

  async copyText() {
    if (!this.info) return;
    try {
      await navigator.clipboard.writeText(this.info.text);
      this.say(t('res.copied'));
    } catch {
      window.prompt(t('res.copyPrompt'), this.info.text);
    }
  }

  async copyPicture() {
    if (!this.card) return this.say(t('share.making'));
    this.say((await copyImage(this.card)) ? t('res.copied') : t('share.copyFailed'));
  }
}
