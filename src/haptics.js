const STORE = 'boomas.buzz';
const GAP_MS = 80;

export const canBuzz = () => typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;

let on = true;
let last = 0;
try {
  on = localStorage.getItem(STORE) !== 'off';
} catch {
  on = true;
}

export const buzzOn = () => on;

export function buzz(pattern) {
  if (!on || !canBuzz()) return;
  const now = performance.now();
  if (now - last < GAP_MS) return;
  last = now;
  navigator.vibrate(pattern);
}

export function toggleBuzz() {
  on = !on;
  try {
    localStorage.setItem(STORE, on ? 'on' : 'off');
  } catch {
    return on;
  }
  if (on) buzz(30);
  return on;
}
