import { getLang } from './i18n.js';

export const API = 'https://lucas-lima.xyz/api/v1/boo';
export const NICK_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._-]*[\p{L}\p{N}]$/u;
export const GITHUB_PATTERN = /^[A-Za-z0-9](?:-?[A-Za-z0-9])*$/;
const KEYS = { id: 'boomas.player', nick: 'boomas.nick', github: 'boomas.github' };
const BEAT_MS = 15000;
const BOARD_MS = 30000;
const RETRY_MS = 60000;
const SUBMIT_TRIES = 3;
const SUBMIT_BACKOFF_MS = 2500;
const REQUEST_MS = 8000;

function deadline(ms) {
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
  const gate = new AbortController();
  setTimeout(() => gate.abort(), ms);
  return gate.signal;
}

const entries = (list) => (Array.isArray(list) ? list.filter((p) => p && typeof p === 'object') : []);
const people = (list) => entries(list).map((p) => ({ ...p, nick: String(p.nick ?? '') }));

const read = (key) => {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
};

const write = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
};

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

export class Online {
  constructor(snapshot) {
    this.snapshot = snapshot;
    this.id = read(KEYS.id);
    if (!this.id) {
      this.id = newId();
      write(KEYS.id, this.id);
    }
    this.nick = read(KEYS.nick);
    this.github = read(KEYS.github);
    this.tag = '';
    this.ranked = true;
    this.available = true;
    this.players = [];
    this.leaderboard = [];
    this.spots = [];
    this.lastState = '';
    this.listeners = new Set();
    this.timer = 0;
    this.boardTimer = 0;
    this.submitting = null;
    this._tag();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.beat();
    });
  }

  get joined() {
    return !!this.nick;
  }

  on(fn) {
    this.listeners.add(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this);
  }

  async _tag() {
    try {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(this.id));
      this.tag = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
      this._emit();
    } catch {
      this.tag = '';
    }
  }

  start() {
    this.fetchBoard();
    if (this.joined) this.beat();
    clearInterval(this.timer);
    this.timer = setInterval(() => (this.joined ? this.beat() : null), BEAT_MS);
    clearInterval(this.boardTimer);
    this.boardTimer = setInterval(() => (this.joined ? null : this.fetchBoard()), BOARD_MS);
  }

  async _request(path, init) {
    const res = await fetch(`${API}/${path}`, { ...init, mode: 'cors', credentials: 'omit', signal: deadline(REQUEST_MS) });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data: data && typeof data === 'object' ? data : {} };
  }

  _down() {
    if (!this.available) return;
    this.available = false;
    this._emit();
    setTimeout(() => {
      this.available = true;
      this.fetchBoard();
    }, RETRY_MS);
  }

  async fetchBoard(fresh = false) {
    if ((!this.available && !fresh) || document.hidden) return;
    try {
      const res = await this._request(fresh ? `board?t=${Date.now()}` : 'board', { method: 'GET', cache: fresh ? 'no-store' : 'default' });
      if (!res.ok) return this._down();
      this.players = people(res.data.online);
      this.leaderboard = people(res.data.leaderboard);
      this.spots = entries(res.data.map);
      this.available = true;
      this._emit();
    } catch {
      this._down();
    }
  }

  async fetchChallenge(seed, fresh = false) {
    try {
      const query = `challenge?seed=${encodeURIComponent(seed)}${fresh ? `&t=${Date.now()}` : ''}`;
      const res = await this._request(query, { method: 'GET', cache: fresh ? 'no-store' : 'default' });
      if (!res.ok) return null;
      const list = people(res.data.leaderboard);
      return { seed, players: res.data.players || list.length, leaderboard: list };
    } catch {
      return null;
    }
  }

  async beat(force = false, at = null) {
    if (!force && this.submitting) await this.submitting;
    if (!this.joined || (!force && (!this.available || document.hidden))) return { ok: false, error: 'skipped' };
    const now = at || this.snapshot();
    this.lastState = now.state;
    try {
      const res = await this._request('presence', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.id, nick: this.nick, github: this.github || null, lang: getLang(), ...now }),
      });
      if (res.status === 422) return { ok: false, error: res.data.error || 'invalid' };
      if (!res.ok) {
        if (res.status >= 500) this._down();
        return { ok: false, error: res.data.error || 'network' };
      }
      if (Array.isArray(res.data.online)) this.players = people(res.data.online);
      this.available = true;
      this._emit();
      return { ok: true };
    } catch {
      this._down();
      return { ok: false, error: 'network' };
    }
  }

  changed() {
    if (this.joined && this.snapshot().state !== this.lastState) this.beat();
  }

  async setProfile(nick, github) {
    const cleanNick = nick.trim().replace(/\s+/g, ' ');
    const cleanGithub = github.trim().replace(/^@/, '');
    if (cleanNick.length < 2 || cleanNick.length > 20 || !NICK_PATTERN.test(cleanNick)) return { ok: false, error: 'nick' };
    if (cleanGithub && (cleanGithub.length > 39 || !GITHUB_PATTERN.test(cleanGithub))) return { ok: false, error: 'github_not_found' };
    const before = { nick: this.nick, github: this.github };
    this.nick = cleanNick;
    this.github = cleanGithub;
    this.available = true;
    const res = await this.beat(true);
    if (!res.ok) {
      this.nick = before.nick;
      this.github = before.github;
      this._emit();
      return res;
    }
    write(KEYS.nick, cleanNick);
    write(KEYS.github, cleanGithub);
    this.fetchBoard(true);
    return res;
  }

  async submit(result, path = 'score') {
    if (!this.joined) return { status: 'not_joined' };
    if (!this.ranked) return { status: 'unranked' };
    const run = this._submit(result, this.snapshot(), path);
    this.submitting = run;
    try {
      return await run;
    } finally {
      if (this.submitting === run) this.submitting = null;
    }
  }

  async _submit(result, at, path) {
    await this.beat(true, at);
    const body = JSON.stringify({ id: this.id, ...result });
    let data = {};
    let status = 'error';
    for (let attempt = 0; attempt < SUBMIT_TRIES; attempt++) {
      if (attempt) await new Promise((done) => setTimeout(done, SUBMIT_BACKOFF_MS * attempt));
      try {
        const res = await this._request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
        data = res.data;
        status = data.status || (res.ok ? 'ok' : 'error');
        if (res.ok || (res.status !== 429 && res.status < 500)) break;
      } catch {
        status = 'error';
      }
    }
    if (status === 'ok') {
      this.available = true;
      await this.fetchBoard(true);
    }
    return { ...data, status };
  }
}
