import { num, onLang, t } from './i18n.js';
import { challengeFor } from './modes.js';
import { GITHUB_PATTERN } from './online.js';
import { drawWorld } from './worldmap.js';

const $ = (id) => document.getElementById(id);
const REFRESH_MS = 10000;
const AVATAR = /^https:\/\/(avatars\.githubusercontent\.com|github\.com)\//;

const flag = (code) => (code && /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function avatar(entry) {
  if (entry.avatar && AVATAR.test(entry.avatar)) {
    const img = el('img', 'avatar');
    img.src = entry.avatar;
    img.alt = '';
    img.width = 32;
    img.height = 32;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    return img;
  }
  return el('span', 'avatar initial', (entry.nick || '?').charAt(0).toUpperCase());
}

function who(entry, me) {
  const box = el('span', 'who');
  const name = el('b', 'nick', entry.nick || '?');
  box.appendChild(name);
  if (me) box.appendChild(el('em', 'me', t('online.you')));
  if (entry.github && GITHUB_PATTERN.test(entry.github)) {
    const link = el('a', 'gh', `@${entry.github}`);
    link.href = `https://github.com/${entry.github}`;
    link.target = '_blank';
    link.rel = 'noopener';
    box.appendChild(link);
  }
  return box;
}

export class Players {
  constructor(online, hooks) {
    this.online = online;
    this.hooks = hooks;
    this.screen = $('players');
    this.tab = 'online';
    this.timer = 0;
    this.pill = $('btn-online');
    this.form = $('players-form');
    this.nickInput = $('players-nick');
    this.githubInput = $('players-github');
    this.msg = $('players-msg');
    this.canvas = $('players-map');

    this.pill.addEventListener('click', (e) => { e.currentTarget.blur(); this.toggle(); });
    $('btn-players').addEventListener('click', (e) => { e.currentTarget.blur(); this.open(); });
    $('btn-players-close').addEventListener('click', () => this.close());
    $('tab-online').addEventListener('click', () => this.show('online'));
    $('tab-ranking').addEventListener('click', () => this.show('ranking'));
    $('tab-today').addEventListener('click', () => this.show('today'));
    this.today = null;
    this.screen.addEventListener('click', (e) => { if (e.target === this.screen) this.close(); });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'Tab') {
        if (e.target instanceof Element && e.target.closest('input, textarea, [data-keep-tab]')) return;
        if (document.querySelector('#advent:not(.hidden), #share:not(.hidden)')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle();
      } else if (e.code === 'Escape' && this.isOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
      }
    }, { capture: true });
    this.form.addEventListener('submit', (e) => e.preventDefault());
    $('btn-players-join').addEventListener('click', () => this.join());
    this.form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || !(e.target instanceof HTMLInputElement)) return;
      e.preventDefault();
      this.join();
    });
    window.addEventListener('resize', () => { if (this.isOpen) this.drawMap(); });
    online.on(() => this.render());
    onLang(() => this.render());
    this.render();
  }

  get isOpen() {
    return !this.screen.classList.contains('hidden');
  }

  open() {
    if (this.isOpen) return;
    this.hooks.opening();
    this.nickInput.value = this.online.nick;
    this.githubInput.value = this.online.github;
    this.msg.textContent = '';
    this.screen.classList.remove('hidden');
    this.online.fetchBoard(true);
    if (this.tab === 'today') this.loadToday();
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.online.fetchBoard();
      if (this.tab === 'today') this.loadToday();
    }, REFRESH_MS);
    this.render();
    if (!this.online.joined) setTimeout(() => this.nickInput.focus(), 60);
  }

  close() {
    if (!this.isOpen) return;
    clearInterval(this.timer);
    if (this.screen.contains(document.activeElement)) document.activeElement.blur();
    this.screen.classList.add('hidden');
    this.hooks.closed();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  show(tab) {
    this.tab = tab;
    if (tab === 'today') this.loadToday();
    this.render();
  }

  async loadToday() {
    const board = await this.online.fetchChallenge(challengeFor().seed, true);
    this.todayFailed = !board;
    if (board) this.today = board;
    if (this.isOpen) this.render();
  }

  async join() {
    const button = $('btn-players-join');
    if (button.disabled) return;
    button.disabled = true;
    this.msg.classList.remove('bad');
    this.msg.textContent = '…';
    const res = await this.online.setProfile(this.nickInput.value, this.githubInput.value);
    button.disabled = false;
    const errors = { nick: 'online.errNick', github_not_found: 'online.errGithub', rate_limited: 'online.errBusy' };
    this.msg.textContent = res.ok ? t('online.saved') : t(errors[res.error] || 'online.errNetwork');
    this.msg.classList.toggle('bad', !res.ok);
    if (res.ok) this.hooks.joined();
  }

  status(entry) {
    const vars = { n: entry.night || 1, score: num(entry.score || 0) };
    const key = { title: 'online.state.title', play: 'online.state.play', paused: 'online.state.paused', results: 'online.state.results' }[entry.state] || 'online.state.title';
    return t(key, vars);
  }

  row(entry, rank) {
    const me = !!this.online.tag && entry.tag === this.online.tag;
    const li = el('li', me ? 'mine' : '');
    if (rank) li.appendChild(el('span', 'rank', String(rank)));
    li.appendChild(avatar(entry));
    li.appendChild(who(entry, me));
    const side = el('span', 'side');
    if (rank) {
      side.appendChild(el('b', 'score', num(entry.score || 0)));
      side.appendChild(el('small', '', `${t('online.rankNight', { n: entry.night || 1 })} · ★ ${num(entry.won || 0)}`));
    } else {
      side.appendChild(el('small', '', this.status(entry)));
    }
    const country = flag(entry.country);
    if (country) li.appendChild(el('span', 'flag', country));
    li.appendChild(side);
    return li;
  }

  render() {
    const o = this.online;
    const count = o.players.length;
    $('online-count').textContent = num(count);
    $('online-me').textContent = o.joined ? o.nick : t('online.join');
    this.pill.classList.toggle('down', !o.available);
    if (!this.isOpen) return;

    $('players-online-n').textContent = num(count);
    $('btn-players-join').textContent = t(o.joined ? 'online.update' : 'online.save');
    $('tab-online').classList.toggle('on', this.tab === 'online');
    $('tab-ranking').classList.toggle('on', this.tab === 'ranking');
    $('tab-online').setAttribute('aria-selected', String(this.tab === 'online'));
    $('tab-ranking').setAttribute('aria-selected', String(this.tab === 'ranking'));

    const list = $('players-list');
    const ranking = $('players-ranking');
    list.classList.toggle('hidden', this.tab !== 'online');
    ranking.classList.toggle('hidden', this.tab !== 'ranking');
    list.replaceChildren(...o.players.map((p) => this.row(p, 0)));
    if (!o.available) list.replaceChildren(el('li', 'empty', t('online.offline')));
    else if (!count) list.replaceChildren(el('li', 'empty', t('online.empty')));
    else if (o.joined && o.players.every((p) => p.tag === o.tag)) list.appendChild(el('li', 'empty', t('online.alone')));
    $('tab-today').classList.toggle('on', this.tab === 'today');
    $('tab-today').setAttribute('aria-selected', String(this.tab === 'today'));
    const today = $('players-today');
    today.classList.toggle('hidden', this.tab !== 'today');
    const board = this.today && this.today.seed === challengeFor().seed ? this.today.leaderboard : [];
    today.replaceChildren(...board.map((p, i) => this.row({ ...p, won: p.stars }, i + 1)));
    if (!board.length) today.replaceChildren(el('li', 'empty', t(this.todayFailed && !this.today ? 'online.offline' : 'online.todayEmpty')));
    ranking.replaceChildren(...o.leaderboard.map((p, i) => this.row(p, i + 1)));
    if (!o.leaderboard.length) ranking.replaceChildren(el('li', 'empty', t(o.available ? 'online.rankEmpty' : 'online.offline')));
    this.drawMap();
  }

  drawMap() {
    const players = this.online.players.map((p) => ({ ...p, me: !!this.online.tag && p.tag === this.online.tag }));
    drawWorld(this.canvas, this.online.spots, players);
  }
}
