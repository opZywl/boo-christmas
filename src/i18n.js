import { STRINGS } from './strings.js';

export const LANGS = ['en', 'pt-BR'];
const LOCALES = { en: 'en-US', 'pt-BR': 'pt-BR' };
const STORE = 'boomas.lang';
const listeners = [];

let lang = LANGS.includes(document.documentElement.lang) ? document.documentElement.lang : 'en';

export const getLang = () => lang;

function lookup(key) {
  const own = STRINGS[lang][key];
  if (own !== undefined) return own;
  console.error(`i18n: "${key}" is missing in ${lang}`);
  return STRINGS.en[key] ?? key;
}

export function t(key, vars) {
  const text = lookup(key);
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? String(vars[name]) : whole));
}

export const list = (key) => lookup(key);

export const num = (n, digits = 0) => n.toLocaleString(LOCALES[lang], { maximumFractionDigits: digits });

export const times = (k) => '×' + num(k, 2);

export const clock24 = () => lang !== 'en';

export function dateLabel(key) {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return lang === 'en' ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function remember(value) {
  try {
    localStorage.setItem(STORE, value);
    return true;
  } catch {
    return false;
  }
}

export function applyStatic(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  const touch = !!window.matchMedia && window.matchMedia('(hover: none)').matches;
  for (const el of root.querySelectorAll('[data-i18n-html]')) el.innerHTML = t((touch && el.dataset.i18nTouch) || el.dataset.i18nHtml);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.setAttribute('title', t(el.dataset.i18nTitle));
  for (const el of root.querySelectorAll('[data-lang]')) {
    const on = el.dataset.lang === lang;
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', String(on));
  }
  document.documentElement.lang = lang;
  document.title = t('doc.title');
}

export function setLang(next) {
  if (!LANGS.includes(next) || next === lang) return;
  lang = next;
  remember(next);
  applyStatic();
  for (const fn of listeners) fn(next);
}

export const onLang = (fn) => listeners.push(fn);
