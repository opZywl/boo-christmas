import { dateLabel, num, onLang, t } from './i18n.js';
import { ADVENT_DAYS, challengeFor, dayKey, doorKey, doorStars, isOpen, recordOf, season } from './modes.js';

const $ = (id) => document.getElementById(id);
const REFRESH_MS = 60000;

export const starRow = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
export const modeLabel = (ch) => (ch.door ? t('mode.advent', { n: ch.door }) : t('mode.daily', { date: dateLabel(ch.key) }));

export class Challenges {
  constructor(hooks) {
    this.hooks = hooks;
    this.screen = $('advent');
    this.msg = $('advent-msg');
    this.playing = 0;
    this.day = '';
    this.doors = [];
    const grid = $('advent-grid');
    for (let n = 1; n <= ADVENT_DAYS; n++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `door tint-${(n * 7) % 5}`;
      b.dataset.door = String(n);
      b.innerHTML = '<b class="door-n"></b><span class="door-stars" aria-hidden="true"></span><i class="door-lock" aria-hidden="true"></i>';
      b.firstChild.textContent = String(n);
      b.addEventListener('click', () => this.pick(n, b));
      grid.appendChild(b);
      this.doors.push(b);
    }
    $('btn-daily').addEventListener('click', (e) => { e.currentTarget.blur(); hooks.play(challengeFor()); });
    $('btn-advent').addEventListener('click', (e) => { e.currentTarget.blur(); this.open(); });
    $('btn-advent-close').addEventListener('click', () => this.close());
    this.screen.addEventListener('click', (e) => { if (e.target === this.screen) this.close(); });
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || !this.isOpen) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }, { capture: true });
    const refresh = () => { if (!document.hidden) this.render(); };
    document.addEventListener('visibilitychange', refresh);
    setInterval(refresh, REFRESH_MS);
    onLang(() => this.render());
    this.render();
  }

  get isOpen() {
    return !this.screen.classList.contains('hidden');
  }

  open(message = '') {
    this.msg.textContent = message;
    this.render();
    this.screen.classList.remove('hidden');
    const focus = this.doors[Math.max(0, (season().door || 1) - 1)];
    setTimeout(() => focus.focus({ preventScroll: true }), 60);
  }

  close() {
    if (!this.isOpen) return;
    if (this.screen.contains(document.activeElement)) document.activeElement.blur();
    this.screen.classList.add('hidden');
  }

  lockedMessage(key) {
    return t('advent.locked', { n: Number(key.slice(8)), date: dateLabel(key) });
  }

  pick(n, button) {
    const key = doorKey(n);
    if (!isOpen(key)) {
      this.msg.textContent = this.lockedMessage(key);
      button.classList.remove('nope');
      void button.offsetWidth;
      button.classList.add('nope');
      this.hooks.sound('click');
      return;
    }
    this.close();
    this.hooks.play(challengeFor(key));
  }

  render() {
    const now = new Date();
    const s = season(now);
    const today = challengeFor(dayKey(now));
    if (today.key !== this.day) {
      this.day = today.key;
      this.playing = 0;
      Promise.resolve(this.hooks.board(today.seed)).then((board) => {
        if (!board || this.day !== today.key) return;
        this.playing = board.players;
        this.render();
      }, () => {});
    }
    const record = recordOf(today.key);
    $('daily-title').textContent = today.door ? t('mode.todayDoor', { n: today.door }) : t('mode.today');
    $('daily-sub').textContent = record
      ? t('mode.dailyDone', { score: num(record.score), stars: starRow(record.stars) })
      : this.playing > 0 ? t('mode.playing', { n: num(this.playing) }) : t('mode.dailySub');

    $('btn-advent').hidden = !s.on;
    const stars = doorStars(s.year);
    const total = Object.values(stars).reduce((a, b) => a + b, 0);
    $('advent-sub').textContent = s.startsIn > 1 ? t('mode.startsIn', { n: s.startsIn }) : s.startsIn === 1 ? t('mode.startsTomorrow') : t('mode.adventSub', { open: s.opened, stars: total });
    for (const b of this.doors) {
      const n = Number(b.dataset.door);
      const key = doorKey(n, s.year);
      const open = isOpen(key, now);
      const played = n in stars;
      b.classList.toggle('open', open);
      b.classList.toggle('locked', !open);
      b.classList.toggle('today', n === s.door);
      b.classList.toggle('played', played);
      b.querySelector('.door-stars').textContent = played ? starRow(stars[n]) : '';
      const parts = [t('advent.door', { n })];
      if (n === s.door) parts.push(t('advent.today'));
      if (!open) parts.push(this.lockedMessage(key));
      else if (played) parts.push(starRow(stars[n]));
      b.setAttribute('aria-label', parts.join(', '));
      b.setAttribute('aria-disabled', String(!open));
    }
  }
}
