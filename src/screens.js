const PANELS = ['players', 'advent', 'share'];
const CARDS = ['pause', 'results', 'title'];
const FOCUSABLE = 'button, a[href], input';
const FOCUS_DELAY_MS = { pause: 60, results: 700 };
const FIRST = { pause: '#btn-resume', results: '#btn-next:not([hidden]), #btn-retry', players: '#btn-players-close', share: '#btn-share-close' };

const $ = (id) => document.getElementById(id);
const shown = (el) => !el.classList.contains('hidden');

export function topScreen() {
  for (const id of [...PANELS, ...CARDS]) {
    const el = $(id);
    if (el && shown(el)) return el;
  }
  return null;
}

const usable = (el) => !el.disabled && !el.hidden && el.getAttribute('aria-disabled') !== 'true' && el.getClientRects().length > 0;

export class Screens {
  constructor() {
    this.all = ['hud', ...CARDS, ...PANELS].map($).filter(Boolean);
    this.top = undefined;
    this.keyboard = false;
    this.openedAt = 0;
    this.last = new Map();
    this.timer = 0;
    window.addEventListener('keydown', () => { this.keyboard = true; }, { capture: true });
    window.addEventListener('pointerdown', () => { this.keyboard = false; }, { capture: true });
    document.addEventListener('focusin', (e) => {
      const home = e.target instanceof Element && e.target.closest('.screen');
      if (home) this.last.set(home, e.target);
    });
    const watch = new MutationObserver(() => this.settle());
    for (const el of this.all) watch.observe(el, { attributes: true, attributeFilter: ['class'] });
    this.settle();
  }

  settle() {
    const top = topScreen();
    for (const el of this.all) {
      const off = top ? el !== top : !shown(el);
      if (el.inert !== off) el.inert = off;
    }
    if (top === this.top) return;
    const before = this.top;
    this.top = top;
    this.openedAt = performance.now();
    clearTimeout(this.timer);
    if (!top) return;
    const back = before && !shown(before) && this.keyboard ? this.last.get(top) : null;
    const first = back && usable(back) ? back : FIRST[top.id] && top.querySelector(FIRST[top.id]);
    if (!first) return;
    const aim = (tries) => {
      if (this.top !== top || top.contains(document.activeElement)) return;
      first.focus({ preventScroll: true });
      if (tries && document.activeElement !== first) this.timer = setTimeout(aim, 80, tries - 1);
    };
    this.timer = setTimeout(aim, back ? 60 : FOCUS_DELAY_MS[top.id] || 60, 12);
  }

  get age() {
    return performance.now() - this.openedAt;
  }

  move(dx, dy) {
    if (!this.top) return false;
    const list = [...this.top.querySelectorAll(FOCUSABLE)].filter(usable);
    if (!list.length) return false;
    const now = document.activeElement;
    if (!list.includes(now)) {
      const first = (FIRST[this.top.id] && this.top.querySelector(FIRST[this.top.id])) || this.top.querySelector('#btn-start') || list[0];
      first.focus();
      return true;
    }
    const mid = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const from = mid(now);
    let best = null;
    let cost = Infinity;
    for (const el of list) {
      if (el === now) continue;
      const to = mid(el);
      const ahead = (to.x - from.x) * dx + (to.y - from.y) * dy;
      const aside = Math.abs((to.x - from.x) * dy) + Math.abs((to.y - from.y) * dx);
      if (ahead < 6) continue;
      const c = ahead + aside * 2.5;
      if (c < cost) { cost = c; best = el; }
    }
    if (!best) return false;
    best.focus();
    best.scrollIntoView({ block: 'nearest' });
    return true;
  }

  press() {
    if (!this.top) return false;
    const now = document.activeElement;
    if (now && this.top.contains(now) && now.matches('button, a[href]') && usable(now)) {
      now.click();
      return true;
    }
    const first = FIRST[this.top.id] && this.top.querySelector(FIRST[this.top.id]);
    if (!first || !usable(first)) return false;
    first.click();
    return true;
  }

  back() {
    const close = { players: '#btn-players-close', advent: '#btn-advent-close', share: '#btn-share-close', pause: '#btn-resume' }[this.top && this.top.id];
    if (!close) return false;
    this.top.querySelector(close).click();
    return true;
  }
}
