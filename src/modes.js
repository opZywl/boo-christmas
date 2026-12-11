const STORE = 'boomas.daily';
const KEEP_DAYS = 120;
const DAY_MS = 86400000;
export const ADVENT_DAYS = 24;

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

export const dayKey = (d = new Date()) => keyOf(d.getFullYear(), d.getMonth() + 1, d.getDate());

function parts(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return dayKey(new Date(y, mo - 1, d)) === key ? { y, m: mo, d } : null;
}

export const validDay = (key) => !!parts(key);

export function nightFor(key) {
  const p = parts(key);
  if (!p) return 2;
  if (p.m === 12 && p.d <= ADVENT_DAYS) return 2 + Math.floor((p.d - 1) / 6);
  return 2 + (p.d % 2);
}

export function challengeFor(key = dayKey()) {
  const p = parts(key);
  return { key, seed: `daily-${key}`, night: nightFor(key), door: p && p.m === 12 && p.d <= ADVENT_DAYS ? p.d : 0 };
}

export function season(now = new Date()) {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const on = (m === 11 && d >= 24) || m === 12 || (m === 1 && d <= 6);
  const year = m === 1 ? now.getFullYear() - 1 : now.getFullYear();
  const today = dayKey(now);
  const first = keyOf(year, 12, 1);
  let opened = 0;
  for (let n = 1; n <= ADVENT_DAYS; n++) if (keyOf(year, 12, n) <= today) opened = n;
  return {
    on, year, opened,
    door: m === 12 && d <= ADVENT_DAYS ? d : 0,
    startsIn: today < first ? Math.round((new Date(year, 11, 1) - new Date(now.getFullYear(), m - 1, d)) / DAY_MS) : 0,
  };
}

export const doorKey = (n, year = season().year) => keyOf(year, 12, n);
export const isOpen = (key, now = new Date()) => key <= dayKey(now);

export function fromUrl(search = location.search, now = new Date()) {
  const q = new URLSearchParams(search);
  const vs = /^\d{1,7}$/.test(q.get('vs') || '') ? Number(q.get('vs')) : 0;
  let key;
  if (q.has('daily')) key = validDay(q.get('daily')) ? q.get('daily') : dayKey(now);
  else if (q.has('advent')) {
    const n = Number(q.get('advent'));
    if (!Number.isInteger(n) || n < 1 || n > ADVENT_DAYS) return null;
    key = doorKey(n, season(now).year);
  } else return null;
  return { ...challengeFor(key), vs, locked: !isOpen(key, now) };
}

export function linkTo(challenge, score = 0, base = `${location.origin}${location.pathname}`) {
  return `${base}?daily=${challenge.key}${score > 0 ? `&vs=${score}` : ''}`;
}

const read = () => {
  try {
    const data = JSON.parse(localStorage.getItem(STORE) || '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
};

const write = (data) => {
  try {
    localStorage.setItem(STORE, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
};

const clean = (r) => (r && Number.isFinite(r.score) ? { score: Math.max(0, r.score), stars: Math.min(3, Math.max(0, r.stars | 0)) } : null);

export const recordOf = (key) => clean(read()[key]);

export function saveRecord(key, { score, stars }) {
  const data = read();
  const before = clean(data[key]);
  data[key] = { score: Math.max(before?.score || 0, score), stars: Math.max(before?.stars || 0, stars) };
  const keys = Object.keys(data).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete data[old];
  write(data);
  return { ...data[key], first: !before, isBest: !before || score > before.score };
}

export function doorStars(year = season().year) {
  const data = read();
  const out = {};
  for (let n = 1; n <= ADVENT_DAYS; n++) {
    const r = clean(data[doorKey(n, year)]);
    if (r) out[n] = r.stars;
  }
  return out;
}
