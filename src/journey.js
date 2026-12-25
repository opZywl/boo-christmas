import { CFG } from './config.js';
import { hashStr } from './utils.js';

const RUN = 'boomas.run';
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

export function loadRun() {
  const r = read(RUN);
  if (!r || r.v !== 1 || typeof r.seed !== 'string' || !r.seed || r.seed.length > MAX_SEED || r.sum !== mark(r)) return null;
  const P = CFG.progress;
  const sane = Number.isInteger(r.night) && within(r.night, 2, LAST_NIGHT) && within(r.score, 0, 1e8)
    && within(r.len, CFG.garland.startLen, P.maxStartLen) && within(r.speed, 1, P.maxSpeed);
  return sane ? { seed: r.seed, night: r.night, score: r.score, prog: { len: r.len, speed: r.speed, wreath: r.wreath === true } } : null;
}

export function saveRun({ seed, night, score, prog }) {
  const r = { v: 1, seed, night: Math.min(LAST_NIGHT, night), score: Math.max(0, Math.round(score)), len: prog.len, speed: prog.speed, wreath: !!prog.wreath };
  r.sum = mark(r);
  return write(RUN, r);
}

export const clearRun = () => write(RUN, null);

export function loadSeen() {
  const seen = read(SEEN);
  return seen && typeof seen === 'object' && !Array.isArray(seen) ? seen : {};
}

export const saveSeen = (seen) => write(SEEN, seen);
