import * as THREE from 'three';
import { box, cyl, cone, ball, blob, pane, disc, part, limb, gable, roofSlabs, merge, eaveSpots, topper } from './kit.js';
import { TAU, lerp, clamp, trs, starGeometry, easeOutBack } from '../utils.js';

const SUGAR = 0xfff4fa;
const PINK = 0xff6fa8;
const MINT = 0x6fe0b4;
const VANILLA = 0xffd768;
const LILAC = 0xb58cff;
const CHOCO = 0x7a4630;
const CANDY = 0xf0405f;
const JELLY = [PINK, MINT, VANILLA, LILAC, 0xff9a4d];

function solid(tris) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  geo.computeVertexNormals();
  return geo;
}

const quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
const tube = (r0, r1, h, seg, color, ...at) => part(new THREE.CylinderGeometry(r1, r0, h, seg, 1, true), color, ...at);
const drop = (r, h, color, x, y, z, seg = 7, rx = 0, rz = 0) => part(new THREE.CylinderGeometry(r * 0.52, r, h * 0.72, seg, 1, true).translate(0, h * 0.36, 0), color, x, y, z, rx, 0, rz);
const cap = (r, h, color, x, y, z, seg = 7, rx = 0, rz = 0) => part(new THREE.ConeGeometry(r * 0.52, h * 0.28, seg, 1, true).translate(0, h * 0.86, 0), color, x, y, z, rx, 0, rz);
const gumdrop = (r, h, color, ...at) => [drop(r, h, color, ...at), cap(r, h, color, ...at)];

function swirl(r, depth, edge, seg, colors, turn, ...at) {
  const rings = [0, 0.36, 0.72, 1], bins = colors.map(() => []);
  const p = (s, i, j) => {
    const t = rings[i], a = (j / seg) * TAU + turn * t;
    return [Math.cos(a) * r * t, Math.sin(a) * r * t, s * lerp(edge, depth, Math.sqrt(1 - t * t))];
  };
  for (let j = 0; j < seg; j++) {
    const out = bins[j % colors.length];
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
      const q = [p(s, i, j), p(s, i + 1, j), p(s, i + 1, j + 1), p(s, i, j + 1)];
      if (s < 0) q.reverse();
      if (i) out.push(...quad(...q));
      else out.push(s > 0 ? [q[0], q[1], q[2]] : [q[3], q[1], q[2]]);
    }
    out.push(...quad(p(1, 3, j), p(-1, 3, j), p(-1, 3, j + 1), p(1, 3, j + 1)));
  }
  return bins.map((tris, i) => part(solid(tris), colors[i], ...at));
}

function straw(from, to, r, n, a, b, seg = 6) {
  const at = (t) => from.map((v, i) => lerp(v, to[i], t));
  return Array.from({ length: n }, (_, i) => {
    const p = limb(at(i / n), at((i + 1) / n), r, r, i % 2 ? b : a, seg);
    const h = p.geo.parameters.height;
    p.geo.dispose();
    p.geo = new THREE.CylinderGeometry(r, r, h, seg, 1, true);
    return p;
  });
}

function hook(points, r, a, b, seg = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const n = Math.round(curve.getLength() / 0.26), bins = [[], []];
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const c = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), u = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3().crossVectors(t, u).normalize();
    return Array.from({ length: seg + 1 }, (_, k) => {
      const w = (k / seg) * TAU, q = c.clone().addScaledVector(v, Math.cos(w) * r).addScaledVector(u, Math.sin(w) * r);
      return [q.x, q.y, q.z];
    });
  });
  for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) bins[i % 2].push(...quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]));
  bins[1].push(...Array.from({ length: seg - 2 }, (_, k) => [rows[n][0], rows[n][k + 1], rows[n][k + 2]]));
  return [part(solid(bins[0]), a), part(solid(bins[1]), b)];
}

const LOLLY = [
  { c: [0, 2.72, 0.42], r: 1.22, el: 0.66, n: 9 },
  { c: [0.62, 1.52, -0.72], r: 0.76, el: Math.PI - 0.72, n: 6 },
];

const lollipops = () => merge(
  straw([0, 0, 0.05], [0, 2.5, 0.35], 0.12, 7, SUGAR, CANDY, 5),
  straw([0.1, 0, -0.3], [0.6, 1.4, -0.66], 0.09, 4, SUGAR, 0x35b98a, 5),
  swirl(1.22, 0.62, 0.2, 12, [PINK, SUGAR], 1.5, ...LOLLY[0].c, -LOLLY[0].el),
  swirl(0.76, 0.42, 0.14, 8, [MINT, SUGAR], 1.5, ...LOLLY[1].c, -LOLLY[1].el),
  gumdrop(0.42, 0.62, VANILLA, 0.62, -0.02, 0.5, 6),
  gumdrop(0.34, 0.5, LILAC, -0.62, -0.02, 0.22, 6),
  ball(0.62, SUGAR, 0, 0, 0, 1, 0.34, 1, 7, 3),
);

function lollySpots() {
  const spots = [], v = new THREE.Vector3();
  LOLLY.forEach(({ c, r, el, n }, i) => {
    const m = trs(...c, -el);
    for (let k = 0; k < n; k++) {
      const a = Math.PI / 2 + ((k + (i ? 0 : 0.5)) / n) * TAU;
      v.set(Math.cos(a) * (r + 0.07), Math.sin(a) * (r + 0.07), 0).applyMatrix4(m);
      spots.push({ x: v.x, y: v.y, z: v.z, s: 0.13, c: spots.length });
    }
  });
  return spots;
}

function wave(w, top, lens, k = 3) {
  const pts = [[w / 2, 0], [-w / 2, 0]], step = w / lens.length;
  lens.forEach((l, i) => {
    for (let j = i ? 1 : 0; j <= k; j++) pts.push([-w / 2 + (i + j / k) * step, -top - l * Math.pow(Math.sin((j / k) * Math.PI), 0.6)]);
  });
  return new THREE.Shape(pts.reverse().map(([x, y]) => new THREE.Vector2(x, y)));
}

const GINGER = { W: 2.9, D: 2.5, WH: 1.6, RISE: 1.6, OV: 0.36, OVZ: 0.34 };
const ICING = [PINK, MINT, VANILLA, 0xdcc2ff, 0xff5c74];
const PITCH = Math.atan2(GINGER.RISE, GINGER.W / 2);

function onRoof(s, u, down, lift) {
  const c = Math.cos(PITCH), n = Math.sin(PITCH);
  return [s * (c * down + n * lift), GINGER.WH + GINGER.RISE - n * down + c * lift, u];
}

function icingSheet(s, w, top, lens, thick, lift, color) {
  const geo = new THREE.ExtrudeGeometry(wave(w, top, lens), { depth: thick, bevelEnabled: false });
  const c = Math.cos(PITCH), n = Math.sin(PITCH), o = onRoof(s, 0, 0, lift);
  const matrix = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -s), new THREE.Vector3(-s * c, n, 0), new THREE.Vector3(s * n, c, 0)).setPosition(...o);
  return { geo, color, matrix };
}

function gingerHouse(v) {
  const { W, D, WH, RISE, OVZ } = GINGER, hw = W / 2, biscuit = 0xf2b272, ice = ICING[v % ICING.length], z = D / 2;
  const sweets = JELLY.filter((c) => c !== ice), len = D + OVZ * 2;
  const drips = [[0.34, 0.16, 0.5, 0.24, 0.4], [0.2, 0.48, 0.26, 0.42, 0.16]];
  return merge(
    box(W, WH, D, biscuit, 0, WH / 2, 0),
    gable(hw, RISE, D, biscuit, 0, WH, 0),
    roofSlabs(GINGER, 0.2, 0xb8713c),
    [1, -1].map((s, i) => [
      icingSheet(s, len + 0.04, 1.98, drips[i], 0.14, 0.13, ice),
      icingSheet(s, len + 0.1, 0.4, [0.18, 0.32, 0.14, 0.28, 0.2], 0.1, 0.26, SUGAR),
      [[1.12, -1.0], [1.12, 0], [1.12, 1.0], [1.72, -0.52], [1.72, 0.52]].map(([down, u], k) => gumdrop(0.2, 0.3, sweets[(k + i * 2) % sweets.length], ...onRoof(s, u, down, 0.22), 5, 0, -s * PITCH)),
    ]),
    cyl(0.3, 0.3, len + 0.1, 8, SUGAR, 0, WH + RISE + 0.25, 0, Math.PI / 2),
    [1, -1].map((s) => part(new THREE.ShapeGeometry(wave(2.4, 0.08, [0.16, 0.22, 0.14, 0.2], 4)), SUGAR, s * 0.9, WH + RISE - 0.92, z + OVZ + 0.02, 0, 0, -s * PITCH)),
    [-1, 1].map((s) => straw([s * hw, 0, z + 0.06], [s * hw, WH + 0.1, z + 0.06], 0.13, 5, SUGAR, CANDY, 5)),
    box(0.58, 1.15, 0.7, 0xb06a38, 0.78, 2.9, -0.5),
    box(0.72, 0.18, 0.84, SUGAR, 0.78, 3.5, -0.5),
    box(0.66, 1.1, 0.1, CHOCO, 0, 0.6, z + 0.03),
    cyl(0.33, 0.33, 0.1, 8, CHOCO, 0, 1.14, z + 0.03, Math.PI / 2),
    [[-0.15, 0.42], [0.15, 0.42], [-0.15, 0.82], [0.15, 0.82]].map(([x, y]) => pane(0.2, 0.28, x, y, z + 0.09, 0, 0xa8633f)),
    blob(0.07, 0, VANILLA, 0.24, 0.62, z + 0.13),
    box(1.1, 0.12, 0.5, SUGAR, 0, 0.05, z + 0.25),
    [-1, 1].map((s) => [
      box(0.72, 0.1, 0.16, SUGAR, s * 0.86, 0.66, z + 0.06),
      box(0.05, 0.6, 0.05, SUGAR, s * 0.86, 1.0, z + 0.03),
      box(0.58, 0.05, 0.05, SUGAR, s * 0.86, 1.0, z + 0.03),
      box(0.05, 0.05, 0.72, SUGAR, s * (hw + 0.03), 1.0, 0),
      box(0.16, 0.1, 0.9, SUGAR, s * (hw + 0.06), 0.66, 0),
      gumdrop(0.24, 0.36, sweets[s > 0 ? 1 : 2], s * 1.5, 0.02, z + 0.42, 6),
    ]),
  );
}

function gingerWindows() {
  const { W, D, WH } = GINGER, hw = W / 2;
  return merge(
    [-1, 1].map((s) => [
      pane(0.56, 0.6, s * 0.86, 1.0, D / 2 + 0.012),
      pane(0.76, 0.6, s * (hw + 0.012), 1.0, 0, (s * Math.PI) / 2),
    ]),
    pane(0.8, 0.6, 0, 1.0, -(D / 2 + 0.012), Math.PI),
    disc(0.22, 12, 0, WH + 0.42, D / 2 + 0.012),
    disc(0.22, 12, 0, WH + 0.42, -(D / 2 + 0.012), Math.PI),
  );
}

const caneLamp = () => merge(
  hook([[-0.34, 0, 0], [-0.34, 0.9, 0], [-0.34, 1.8, 0], [-0.3, 2.5, 0], [-0.02, 2.92, 0], [0.34, 2.96, 0], [0.62, 2.66, 0], [0.64, 2.42, 0]], 0.13, SUGAR, CANDY),
  cyl(0.02, 0.02, 0.2, 4, CHOCO, 0.64, 2.34, 0),
  ball(0.17, SUGAR, 0.16, 3.05, 0, 1.7, 0.5, 1, 7, 4),
  ball(0.46, SUGAR, -0.34, 0, 0, 1, 0.42, 1, 8, 4),
  gumdrop(0.2, 0.3, MINT, 0.06, 0, 0.18, 6),
  gumdrop(0.17, 0.26, VANILLA, -0.52, 0.02, 0.38, 6),
);

function pleated(r0, r1, y0, y1, n, deep, odd) {
  const tris = [], p = (r, y, k) => {
    const a = (k / (n * 2)) * TAU, q = r - (k % 2 ? deep : 0);
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  };
  for (let k = odd; k < n * 2; k += 2) tris.push(...quad(p(r0, y0, k), p(r1, y1, k), p(r1, y1, k + 1), p(r0, y0, k + 1)));
  return solid(tris);
}

function whipped(turns, per, r, y0, y1, fat, colors, seg = 5) {
  const n = turns * per, bins = colors.map(() => []);
  const row = (i) => {
    const t = i / n, a = t * turns * TAU, R = r * (1 - t * 0.94), f = fat * (1 - t * 0.62) * Math.min(1, (i + 0.1) / 3), y = lerp(y0, y1, Math.pow(t, 0.85));
    return Array.from({ length: seg + 1 }, (_, k) => {
      const w = (k / seg) * TAU, q = R + Math.cos(w) * f;
      return [Math.cos(a) * q, y + Math.sin(w) * f, Math.sin(a) * q];
    });
  };
  for (let i = 0; i < n; i++) {
    const a = row(i), b = row(i + 1);
    for (let k = 0; k < seg; k++) bins[k ? 0 : 1].push(...quad(a[k], a[k + 1], b[k + 1], b[k]));
  }
  return bins.map((tris, i) => part(solid(tris), colors[i]));
}

const cupcake = () => merge(
  part(pleated(0.9, 1.14, 0, 1.24, 10, 0.12, 1), 0xfff0d6),
  whipped(3, 8, 0.78, 1.42, 2.26, 0.4, [0xff8dba, SUGAR]),
  tube(1.17, 0.62, 0.5, 10, 0xff9cc4, 0, 1.45, 0),
  ball(0.32, 0xf02c48, 0, 2.62, 0, 1, 0.95, 1, 7, 5),
  limb([0, 2.86, 0], [0.16, 3.18, 0.06], 0.03, 0.025, 0x4f8a3c, 4),
  straw([-0.42, 1.9, 0.34], [-0.48, 2.78, 0.4], 0.085, 3, 0x4fc3e8, SUGAR, 5),
  ball(1.05, SUGAR, 0, 0, 0, 1.1, 0.16, 1.1, 9, 3),
);

const cupcakeGlow = () => merge(
  part(pleated(0.9, 1.14, 0, 1.24, 10, 0.12, 0), 0xffffff),
  part(new THREE.LatheGeometry([[0, 0], [0.16, 0.16], [0.11, 0.36], [0, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)), 6), 0xffffff, -0.485, 2.7, 0.405),
);

function sprinkles() {
  return Array.from({ length: 13 }, (_, k) => {
    const t = k / 12, a = k * 2.4, r = lerp(1.2, 0.46, t);
    return { x: Math.cos(a) * r, y: lerp(1.42, 2.26, t), z: Math.sin(a) * r, s: 0.11, c: k };
  });
}

const DOME = [[1.24, 0], [1.28, 0.3], [1.04, 1.36], [0.86, 1.8], [0.5, 2.06], [0, 2.12]];
function jelly() {
  const geo = new THREE.LatheGeometry(DOME.map(([x, y]) => new THREE.Vector2(x, y)), 10).toNonIndexed();
  geo.computeVertexNormals();
  return geo;
}

const gumdropBody = () => merge(
  part(jelly(), 0xd46a9c, 0, 0, 0, 0, 0, 0, 0.94),
  ball(0.56, SUGAR, 0.14, 2.08, -0.08, 1, 0.34, 0.9, 8, 5),
  blob(0.2, 0, SUGAR, 0.64, 1.84, 0.2, 1, 1, 0, 1, 0.6, 1),
  gumdrop(0.5, 0.74, MINT, 1.12, -0.02, 0.72),
  gumdrop(0.4, 0.58, VANILLA, -1.2, -0.02, 0.62),
  Array.from({ length: 7 }, (_, k) => blob(0.4 + (k % 3) * 0.1, 0, SUGAR, Math.cos((k / 7) * TAU + 0.3) * 1.2, 0, Math.sin((k / 7) * TAU + 0.3) * 1.2, k, k, 0, 1, 0.62, 1)),
);

function gumdropSpots() {
  return Array.from({ length: 14 }, (_, k) => {
    const y = [0.5, 1.05, 1.6][k % 3], a = k * 2.4, r = 1.34 - y * 0.18;
    return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, s: 0.12, c: k };
  });
}

function dripBand(r, top, lens, color, per = 4) {
  const n = lens.length * per, tris = [];
  const p = (i, lo) => {
    const a = (i / n) * TAU, l = lens[Math.floor(i / per) % lens.length], f = (i % per) / per;
    const y = lo ? top - 0.22 - l * Math.pow(Math.sin(f * Math.PI), 0.6) : top;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  for (let i = 0; i < n; i++) tris.push(...quad(p(i, 1), p(i, 0), p(i + 1, 0), p(i + 1, 1)));
  return part(solid(tris), color);
}

const iceTop = (r, y, seg, color) => [
  part(new THREE.CylinderGeometry(r - 0.12, r, 0.14, seg, 1, true), color, 0, y + 0.07, 0),
  part(new THREE.CircleGeometry(r - 0.12, seg).rotateX(-Math.PI / 2), color, 0, y + 0.14, 0),
];

const FLOORS = [
  { r: 2.75, y: 0.36, h: 1.9 },
  { r: 1.98, y: 2.26, h: 1.6 },
  { r: 1.24, y: 3.86, h: 1.15 },
];
const WICKS = [
  ...Array.from({ length: 7 }, (_, k) => [Math.cos((k / 7) * TAU) * 2.38, 2.4, Math.sin((k / 7) * TAU) * 2.38, 0.9]),
  ...Array.from({ length: 5 }, (_, k) => [Math.cos(((k + 0.5) / 5) * TAU) * 1.6, 4.0, Math.sin(((k + 0.5) / 5) * TAU) * 1.6, 0.8]),
];

function cookie() {
  const dough = 0xe59c58, icing = SUGAR;
  const slab = (r, x, py, sx = 1, sy = 1) => part(new THREE.CylinderGeometry(r, r, 0.36, 8).rotateX(Math.PI / 2), dough, x, py, 0, 0, 0, 0, sx, sy, 1);
  return [
    slab(0.46, 0, 1.72),
    slab(0.42, 0, 0.88, 1, 1.25),
    [-1, 1].map((s) => [
      limb([s * 0.2, 1.05, 0], [s * 0.82, 1.5, 0], 0.19, 0.19, dough, 5),
      limb([s * 0.16, 0.6, 0], [s * 0.42, 0.05, 0], 0.2, 0.2, dough, 5),
      box(0.44, 0.09, 0.42, icing, s * 0.66, 1.38, 0, 0, 0, -s * 0.94),
      box(0.46, 0.09, 0.44, icing, s * 0.35, 0.22, 0, 0, 0, s * 0.44),
    ]),
    [1, -1].map((s) => [s, s * 0.19]).map(([side, z]) => [
      [-1, 1].map((s) => disc(0.1, 6, s * 0.17, 1.82, z * 1.02, side < 0 ? Math.PI : 0, icing)),
      [-1, 0, 1].map((k) => pane(0.17, 0.08, k * 0.13, 1.56 + Math.abs(k) * 0.05, z * 1.02, side < 0 ? Math.PI : 0, icing)),
      [0, 1, 2].map((k) => part(new THREE.OctahedronGeometry(0.11), [CANDY, MINT, VANILLA][k], 0, 0.6 + k * 0.27, z, 0, 0, 0, 1, 1, 0.6)),
    ]),
  ];
}

const cake = {
  key: 'cake',
  r: 4.2,
  top: 6.4,
  sink: -0.08,
  reach: 2.9,
  obstacle: 3.1,
  pool: { r: 12.5, c: [0.62, 0.32, 0.36] },
  build({ group, add, glow, geo, own }) {
    const [A, B, C] = FLOORS;
    add(geo('cake', () => merge(
      cyl(3.3, 2.9, 0.4, 18, 0xffe7a6, 0, 0.16, 0),
      tube(A.r, A.r, A.h, 20, 0xffa6c8, 0, A.y + A.h / 2, 0),
      dripBand(A.r + 0.07, A.y + A.h, [0.5, 0.9, 0.35, 0.7, 0.45, 1.0, 0.4, 0.75, 0.55], SUGAR),
      iceTop(A.r + 0.07, A.y + A.h, 20, SUGAR),
      tube(B.r, B.r, B.h, 16, 0xffe3a8, 0, B.y + B.h / 2, 0),
      dripBand(B.r + 0.06, B.y + B.h, [0.6, 0.3, 0.8, 0.4, 0.55, 0.3, 0.7], 0xa8633f),
      iceTop(B.r + 0.06, B.y + B.h, 16, 0xa8633f),
      Array.from({ length: 15 }, (_, k) => part(new THREE.OctahedronGeometry(0.3), SUGAR, Math.cos((k / 15) * TAU) * (A.r + 0.1), A.y + 0.14, Math.sin((k / 15) * TAU) * (A.r + 0.1), 0.4, k, 0.4)),
      Array.from({ length: 11 }, (_, k) => part(new THREE.OctahedronGeometry(0.26), PINK, Math.cos((k / 11) * TAU) * (B.r + 0.08), B.y + 0.26, Math.sin((k / 11) * TAU) * (B.r + 0.08), 0.4, k, 0.4)),
      WICKS.map(([x, y, z, h], k) => [straw([x, y, z], [x, y + h, z], 0.15, 3, JELLY[k % 4], SUGAR, 4), part(new THREE.CircleGeometry(0.15, 4).rotateX(-Math.PI / 2), SUGAR, x, y + h, z)]),
    )));
    const sweetMat = glow({ twinkle: 0.12 });
    add(geo('sweets', () => merge(
      Array.from({ length: 8 }, (_, k) => ball(0.27, 0xffffff, Math.cos(((k + 0.5) / 8) * TAU) * (A.r + 0.02), A.y + 0.72, Math.sin(((k + 0.5) / 8) * TAU) * (A.r + 0.02), 1, 1, 1, 5, 3)),
    )), sweetMat);
    const spin = new THREE.Group();
    group.add(spin);
    add(geo('crown', () => merge(
      [0, 1].map((o) => part(solid(Array.from({ length: 8 }, (_, k) => {
        const a = ((k * 2 + o) / 16) * TAU, b = ((k * 2 + o + 1) / 16) * TAU, p = (w, y) => [Math.cos(w) * C.r, y, Math.sin(w) * C.r];
        return quad(p(a, C.y), p(a, C.y + C.h), p(b, C.y + C.h), p(b, C.y));
      }).flat()), o ? SUGAR : MINT)),
      dripBand(C.r + 0.06, C.y + C.h, [0.25, 0.4, 0.2, 0.36, 0.28, 0.42], PINK, 3),
      iceTop(C.r + 0.06, C.y + C.h, 16, PINK),
      cookie().flat(Infinity).map((p) => ({ ...p, matrix: trs(0, C.y + C.h + 0.1, 0, 0, 0, 0, 1.45).multiply(p.matrix) })),
    )), undefined, spin);
    const starMat = glow({ twinkle: 0.15 });
    const star = add(geo('star', () => starGeometry(0.62, 0.3, 0.26)), starMat, spin);
    star.position.y = C.y + C.h + 3.95;
    const fireMat = glow({ twinkle: 0.2 });
    const fire = own(new THREE.InstancedMesh(geo('flame', () => new THREE.SphereGeometry(0.21, 5, 3).scale(1, 1.75, 1)), fireMat, WICKS.length));
    fire.frustumCulled = false;
    group.add(fire);
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion();
    const burn = (time, k, clock) => {
      WICKS.forEach(([x, y, z, h], i) => {
        const t = clamp((clock - 0.25 - i * 0.2) / 0.25), b = t <= 0 ? 0 : easeOutBack(t, 2.6) * clamp(k * 1.6), f = 1 + Math.sin(time * 9 + i * 2.1) * 0.12;
        fire.setMatrixAt(i, m.compose(p.set(x, y + h + 0.26 * b, z), q, s.set(b * (2 - f), b * f, b * (2 - f))));
      });
      fire.instanceMatrix.needsUpdate = true;
    };
    fireMat.uniforms.uColor.value.setRGB(4.2, 2.1, 0.55);
    burn(0, 0, 0);
    let clock = 0;
    const spots = [];
    for (let k = 0; k < 18; k++) spots.push({ x: Math.cos((k / 18) * TAU) * 2.86, y: A.y + A.h + 0.05, z: Math.sin((k / 18) * TAU) * 2.86, s: 0.14, c: k });
    for (let k = 0; k < 13; k++) spots.push({ x: Math.cos((k / 13) * TAU) * 2.08, y: B.y + B.h + 0.04, z: Math.sin((k / 13) * TAU) * 2.08, s: 0.13, c: k + 2 });
    return {
      spots,
      update(dt, time, k) {
        sweetMat.uniforms.uColor.value.setRGB(lerp(0.24, 3.8, k), lerp(0.03, 0.8, k), lerp(0.08, 1.3, k));
        starMat.uniforms.uColor.value.setRGB(lerp(0.34, 3.4, k), lerp(0.24, 2.1, k), lerp(0.1, 0.5, k));
        spin.rotation.y += dt * 0.7 * k;
        spin.position.y = Math.sin(time * 1.6) * 0.05 * k;
        star.rotation.y -= dt * 0.4 * k;
        const before = clock;
        clock = clamp(clock + dt * (k > 0.12 ? 1 : -8), 0, 3.2);
        if (clock > 0 || before > 0) burn(time, k, clock);
      },
    };
  },
};

function marshmallow(r, h, color, y, seg = 18) {
  const e = Math.min(r, h) * 0.34, pts = [[0, 0]];
  for (let k = 0; k <= 3; k++) pts.push([r - e + Math.sin((k / 6) * Math.PI) * e, e - Math.cos((k / 6) * Math.PI) * e]);
  for (let k = 0; k <= 3; k++) pts.push([r - e + Math.cos((k / 6) * Math.PI) * e, h - e + Math.sin((k / 6) * Math.PI) * e]);
  pts.push([0, h]);
  return part(new THREE.LatheGeometry(pts.map(([x, py]) => new THREE.Vector2(x, py)), seg), color, 0, y, 0);
}

function marshHead() {
  const coal = 0x15151c, front = (x) => Math.sqrt(0.37 * 0.37 - x * x);
  return [
    marshmallow(0.37, 0.6, 0xfff3f6, -0.3),
    cone(0.07, 0.36, 6, 0xff8a2b, 0, 0, 0.52, Math.PI / 2),
    [-1, 1].map((s) => [ball(0.05, coal, s * 0.13, 0.1, front(0.13), 1, 1, 1, 6, 5), ball(0.055, 0xff9dbb, s * 0.23, -0.05, front(0.23) - 0.01, 1, 0.7, 0.6, 6, 5)]),
    Array.from({ length: 5 }, (_, k) => {
      const x = (k - 2) * 0.05;
      return ball(0.026, coal, x, -0.16 + Math.abs(k - 2) * 0.026, front(x), 1, 1, 1, 6, 5);
    }),
  ];
}

const SPOT = [[1, 1, 1], [1.2, 1.25, 0.5], [0.95, 0.95, 1.05], [0.72, 0.95, 1.5]];
const HUES = [[1.2, 0.12, 0.4], [0.1, 0.95, 0.42], [1.25, 0.62, 0.06], [0.5, 0.12, 1.4], [1.3, 0.3, 0.06]];

export default {
  tree: {
    make: lollipops,
    spots: lollySpots,
    top: 3.75,
    topper: topper.star,
    glow: [0.4, 0.34, 0.3],
    pool: { r: 5.2, c: [0.46, 0.2, 0.32] },
    tints: SPOT,
  },
  house: {
    variants: ICING.length,
    make: gingerHouse,
    windows: gingerWindows,
    spots: () => eaveSpots(GINGER),
    chimney: [0.78, 3.65, -0.5],
    top: 2.2,
    off: [0.05, 0.03, 0.07],
    on: [3.5, 2.0, 0.65],
    pool: { r: 8.5, c: [0.54, 0.3, 0.16] },
  },
  lamp: {
    make: caneLamp,
    glass: () => merge(gumdrop(0.36, 0.62, 0xffffff, 0.64, 1.66, 0, 9), part(new THREE.CircleGeometry(0.36, 9).rotateX(Math.PI / 2), 0xffffff, 0.64, 1.66, 0)),
    top: 2.7,
    off: [0.24, 0.06, 0.15],
    on: [3.2, 0.95, 1.05],
    pool: { r: 7, c: [0.58, 0.28, 0.26] },
  },
  props: {
    cupcake: {
      make: cupcake, glow: cupcakeGlow, spots: sprinkles, top: 2.0, reach: 1.5, obstacle: 1.2, scale: 1.12,
      off: [0.3, 0.06, 0.15], on: [2.6, 0.85, 1.0], twinkle: 0.08,
      pool: { r: 6, c: [0.54, 0.26, 0.3] },
    },
    gumdrop: {
      make: gumdropBody, glow: jelly, spots: gumdropSpots, top: 1.6, reach: 1.6, obstacle: 1.2,
      off: [0.2, 0.2, 0.22], on: [1.3, 1.3, 1.3], tints: HUES, tintOff: true, twinkle: 0.12,
      pool: { r: 6, c: [0.46, 0.3, 0.42] }, pools: HUES.map((c) => c.map((v) => v * 0.42 + 0.05)),
    },
  },
  loners: ['cupcake', null, 'gumdrop'],
  landmark: cake,
  scatter: [
    { r: 0.6, count: 26, size: [0.7, 1.15], shadow: true, tints: [[1, 1, 1], [1.1, 1.1, 0.6], [0.7, 0.85, 1.3]], make: () => merge(
      swirl(0.42, 0.34, 0.2, 8, [PINK, SUGAR], 0.6, 0, 0.32, 0, -Math.PI / 2 + 0.25),
      [-1, 1].map((s) => cone(0.32, 0.4, 5, PINK, s * 0.6, 0.32, 0, 0, 0, s * (Math.PI / 2))),
    ) },
    { r: 0.8, count: 24, size: [0.7, 1.2], shadow: true, tints: [[1, 1, 1], [0.8, 1, 1.25]], make: () => merge([[0, 0, 0.32], [0.62, 0.22, 0.24], [0.1, 0.58, 0.2]].map(([x, z, r], k) => gumdrop(r, r * 1.5, [MINT, PINK, VANILLA][k], x, 0, z, 7))) },
    { r: 0.8, count: 14, size: [0.8, 1.3], shadow: true, make: () => merge(
      hook([[-0.5, 0.14, 0.1], [-0.1, 0.16, 0.1], [0.3, 0.3, 0.1]], 0.12, SUGAR, CANDY, 5),
      hook([[0.5, 0, -0.3], [0.52, 0.5, -0.3], [0.72, 0.72, -0.3], [0.94, 0.5, -0.3]], 0.12, SUGAR, CANDY, 5),
    ) },
  ],
  snowman: {
    scarf: 0x35c795,
    body: () => [marshmallow(0.62, 0.86, 0xffc9dc, 0), marshmallow(0.44, 0.78, 0xfff3f6, 0.82)],
    head: marshHead,
    hat: () => [ball(0.27, 0xffb3cf, 0, 0.33, 0, 1, 0.5, 1, 9, 6), ball(0.17, 0xf02c48, 0, 0.56, 0, 1, 1, 1, 10, 8), limb([0, 0.7, 0], [0.09, 0.9, 0.02], 0.018, 0.016, 0x4f8a3c, 4)],
    arm: () => hook([[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0], [0.09, 0.78, 0], [0.22, 0.72, 0]], 0.05, SUGAR, CANDY),
  },
  great: { greens: [0xe8588f, 0xf07aa8, 0xf59bbf, 0xf9b9d0, 0xfcd2de], snow: 0xfff3dc },
};
