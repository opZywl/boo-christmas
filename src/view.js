export const view = { w: 1, h: 1, safe: { t: 0, r: 0, b: 0, l: 0 } };

const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:var(--safe-t,0px) var(--safe-r,0px) var(--safe-b,0px) var(--safe-l,0px)';
document.body.appendChild(probe);

export function measure() {
  const css = getComputedStyle(probe);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  view.safe.t = parseFloat(css.paddingTop) || 0;
  view.safe.r = parseFloat(css.paddingRight) || 0;
  view.safe.b = parseFloat(css.paddingBottom) || 0;
  view.safe.l = parseFloat(css.paddingLeft) || 0;
}

export function resetZoom() {
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta || !window.visualViewport || window.visualViewport.scale < 1.02) return;
  const keep = meta.content;
  meta.content = `${keep}, maximum-scale=1`;
  setTimeout(() => { meta.content = keep; }, 350);
}

window.addEventListener('resize', measure);
window.addEventListener('orientationchange', () => setTimeout(measure, 300));
measure();
