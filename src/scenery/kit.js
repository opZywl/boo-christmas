import * as THREE from 'three';
import { mergeColored, starGeometry, trs, lerp, TAU } from '../utils.js';

export const SNOW = 0xf0f5ff;
export const WARM_ON = [3.6, 2.2, 0.7];
export const GLASS_OFF = [0.03, 0.04, 0.07];

export const part = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => ({ geo, color, matrix: trs(x, y, z, rx, ry, rz, sx, sy, sz) });
export const box = (w, h, d, color, ...at) => part(new THREE.BoxGeometry(w, h, d), color, ...at);
export const cyl = (top, bottom, h, seg, color, ...at) => part(new THREE.CylinderGeometry(top, bottom, h, seg), color, ...at);
export const cone = (r, h, seg, color, ...at) => part(new THREE.ConeGeometry(r, h, seg, 1), color, ...at);
export const ball = (r, color, x, y, z, sx, sy, sz, ws = 8, hs = 6) => part(new THREE.SphereGeometry(r, ws, hs), color, x, y, z, 0, 0, 0, sx, sy, sz);
export const blob = (r, detail, color, ...at) => part(new THREE.IcosahedronGeometry(r, detail), color, ...at);
export const ring = (r, tube, seg, color, ...at) => part(new THREE.TorusGeometry(r, tube, 6, seg), color, ...at);
export const pane = (w, h, x, y, z, ry = 0, color = 0xffffff) => part(new THREE.PlaneGeometry(w, h), color, x, y, z, 0, ry, 0);
export const disc = (r, seg, x, y, z, ry = 0, color = 0xffffff) => part(new THREE.CircleGeometry(r, seg), color, x, y, z, 0, ry, 0);

export function limb(from, to, r0, r1, color, seg = 6) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a), len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const matrix = new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  return { geo: new THREE.CylinderGeometry(r1, r0, len, seg), color, matrix };
}

export function gable(hw, rise, depth, color, ...at) {
  const z = depth / 2;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-hw, 0, z, hw, 0, z, 0, rise, z, hw, 0, -z, -hw, 0, -z, 0, rise, -z], 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3));
  return part(geo, color, ...at);
}

export function roofSlabs({ W, D, WH, RISE, OV, OVZ }, thick, color, sink = 0.06) {
  const hw = W / 2, al = Math.atan2(RISE, hw), len = (hw + OV) / Math.cos(al) + 0.1;
  const along = len / 2 - 0.05, off = thick / 2 - sink;
  const x = Math.cos(al) * along + Math.sin(al) * off;
  const y = WH + RISE - Math.sin(al) * along + Math.cos(al) * off;
  return [1, -1].map((s) => box(len, thick, D + OVZ * 2, color, s * x, y, 0, 0, 0, -s * al));
}

export function stripedPole(r, h, y, n, a, b, x = 0, z = 0, seg = 7) {
  const step = h / n;
  return Array.from({ length: n }, (_, i) => cyl(r, r, step, seg, i % 2 ? b : a, x, y + step * (i + 0.5), z));
}

export const merge = (...parts) => mergeColored(parts.flat(Infinity).filter(Boolean));

export function conifer({ tiers, greens, snow = SNOW, trunk = 0x4a2e20, trunkR = 0.24, trunkH = 0.9, seg = 9, cap = 0.62 }) {
  const parts = [cyl(trunkR * 0.7, trunkR, trunkH, 7, trunk, 0, trunkH / 2, 0)];
  tiers.forEach((t, i) => {
    const rot = i * 0.7;
    parts.push(cone(t.r, t.h, seg, greens[Math.min(i, greens.length - 1)], 0, t.y + t.h / 2, 0, 0, rot, 0));
    parts.push(cone(t.r * cap, t.h * cap, seg, snow, 0, t.y + t.h + 0.05 - (t.h * cap) / 2, 0, 0, rot, 0));
  });
  return merge(parts);
}

export function coniferSpots(tiers, counts, size = 0.135) {
  const spots = [];
  tiers.forEach((tier, ti) => {
    const cnt = counts[ti], r = tier.r * 0.86 + 0.07, y = tier.y + tier.h * 0.14;
    for (let k = 0; k < cnt; k++) {
      const a = ti * 0.9 + (k / cnt) * TAU;
      spots.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, s: size, c: k + ti * 2 });
    }
  });
  return spots;
}

export function eaveSpots({ W, D, WH, RISE, OV, OVZ }, { gableAt = [0.14, 0.34, 0.54, 0.74, 0.94], eaveAt = [0.15, 0.4, 0.65, 0.9], size = 0.11 } = {}) {
  const hw = W / 2, eaveY = WH - (OV * RISE) / hw, z = D / 2 + OVZ + 0.03;
  const spots = [];
  for (const sx of [-1, 1]) {
    for (const t of gableAt) spots.push({ x: lerp(0, sx * (hw + OV + 0.04), t), y: lerp(WH + RISE - 0.02, eaveY - 0.06, t), z });
    for (const t of eaveAt) spots.push({ x: sx * (hw + OV + 0.06), y: eaveY - 0.1, z: lerp(z, -z, t) });
  }
  spots.push({ x: 0, y: WH + RISE - 0.08, z });
  return spots.map((p, i) => ({ ...p, s: size, c: i }));
}

export const topper = {
  star: { make: () => starGeometry(1, 0.46, 0.3), on: [3.8, 2.5, 0.5] },
};

export const GREAT = {
  tiers: [
    { y: 1.7, r: 4.7, h: 4.6 },
    { y: 4.3, r: 3.9, h: 4.1 },
    { y: 6.7, r: 3.1, h: 3.6 },
    { y: 8.9, r: 2.3, h: 3.1 },
    { y: 10.8, r: 1.5, h: 2.7 },
  ],
  top: 13.5,
  bulbs: [16, 14, 12, 10, 7],
};
