import { CFG } from './config.js';
import { hashStr } from './utils.js';

const KEYS = { run: 'boomas.run', visit: 'boomas.visit' };
const SEEN = 'boomas.seen';
const LAST_NIGHT = 99;
const MAX_SEED = 40;

const mark = (r) => hashStr(['boo', r.seed, r.night, r.score, r.len, r.speed, r.wreath].join('|'));
const within = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

const write = (key, data) => {
  try {
    if (data) localStorage.setItem(key, JSON.stringify(data));
    else localStorage.removeItem(key);
  } catch {
    return false;
  }
  return true;
};

function load(where) {
  const r = read(KEYS[where]);
  if (!r || r.v !== 1 || typeof r.seed !== 'string' || !r.seed || r.seed.length > MAX_SEED || r.sum !== mark(r)) return null;
  const P = CFG.progress;
  const sane = Number.isInteger(r.night) && within(r.night, 2, LAST_NIGHT) && within(r.score, 0, 1e8)
    && within(r.len, CFG.garland.startLen, P.maxStartLen) && within(r.speed, 1, P.maxSpeed);
  return sane ? { seed: r.seed, night: r.night, score: r.score, prog: { len: r.len, speed: r.speed, wreath: r.wreath === true }, sum: r.sum } : null;
}

export const loadRun = () => load('run');

export function loadVisit(seed) {
  const visit = load('visit');
  return visit && visit.seed === seed ? visit : null;
}

export function bestOf(a, b) {
  if (!a) return b;
  const len = Math.max(a.prog.len, b.prog.len), speed = Math.max(a.prog.speed, b.prog.speed);
  return { ...b, score: Math.max(a.score, b.score), prog: { len, speed, wreath: !!(a.prog.wreath || b.prog.wreath) } };
}

export function saveRun({ seed, night, score, prog }, where, known) {
  const r = { v: 1, seed, night: Math.min(LAST_NIGHT, night), score: Math.max(0, Math.round(score)), len: prog.len, speed: prog.speed, wreath: !!prog.wreath };
  r.sum = mark(r);
  const now = load(where);
  const otherTab = now && now.sum !== known && (where === 'run' || now.seed === seed);
  if (otherTab && (now.night > r.night || (now.seed === seed && now.night === r.night && now.score > r.score))) return known;
  return write(KEYS[where], r) ? r.sum : known;
}

export function loadSeen() {
  const seen = read(SEEN);
  return seen && typeof seen === 'object' && !Array.isArray(seen) ? seen : {};
}

export const saveSeen = (seen) => write(SEEN, seen);
