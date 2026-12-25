import * as THREE from 'three';
import { SNOW, box, cyl, cone, ball, blob, ring, pane, disc, part, limb, merge } from './kit.js';
import { TAU, lerp, clamp } from '../utils.js';

const FRONT = Math.PI / 2;
const NIGHT = 0x2a1c44;
const GOLD = 0xf2b64a;

function loft(rings, seg, color, { turn = 0, corner = 1, shape = (j) => (j % 2 ? 1 : corner), at = [] } = {}) {
  const pos = [];
  const point = ([r, y, x = 0, z = 0], j) => {
    const a = turn + (j / seg) * TAU, k = r * shape(j % seg);
    return [x + Math.cos(a) * k, y, z + Math.sin(a) * k];
  };
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = point(rings[i], j), b = point(rings[i], j + 1), c = point(rings[i + 1], j), d = point(rings[i + 1], j + 1);
    if (rings[i][0]) pos.push(...a, ...c, ...b);
    if (rings[i + 1][0]) pos.push(...b, ...c, ...d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return part(geo, color, ...at);
}

function warp(geo, bend) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bend(p.getY(i)));
  geo.computeVertexNormals();
  return geo;
}

const tone = (hex, k) => {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return { colorFn: (x, y, z, base, out) => out.copy(c) };
};
const bright = (p, hex, k) => ({ ...p, ...tone(hex, k) });

const ORANGE = new THREE.Color(1.7, 0.42, 0.05), RUST = new THREE.Color(0.8, 0.16, 0.05);
const pulp = (p) => ({ ...p, colorFn: (x, y, z, base, out) => out.copy(ORANGE) });

const CAPS = [
  { x: 0.05, z: -0.1, y: 2.55, r: 1.3, h: 1.35, seg: 10, stem: 0.32, rows: [0, 0.42, 0.85, 1.22], dots: [[0.5, 0.52, 0.36], [1.8, 0.4, 0.28], [2.9, 0.58, 0.34], [4.1, 0.42, 0.36], [5.3, 0.55, 0.3], [1.3, 1.08, 0.3], [3.9, 1.12, 0.26]], color: 0xd44fd6 },
  { x: 0.92, z: 0.5, y: 1.42, r: 0.78, h: 0.72, seg: 9, stem: 0.21, rows: [0, 0.5, 1.05], dots: [[0.2, 0.55, 0.24], [1.8, 0.5, 0.22], [3.9, 0.9, 0.2], [5.4, 0.6, 0.2]], color: 0xf468b8 },
  { x: -0.78, z: 0.72, y: 0.86, r: 0.6, h: 0.56, seg: 8, stem: 0.17, rows: [0, 0.5, 1.05], dots: [[1.4, 0.6, 0.2], [3.2, 0.6, 0.19], [5.2, 0.8, 0.18]], color: 0xb068e8 },
];

function mushroom({ x, z, y, r, h, seg, stem, rows, dots, color }) {
  const dome = rows.map((e) => [r * Math.cos(e), y + 0.14 + h * Math.sin(e), x, z]);
  return [
    loft([[stem * 1.35, 0, x * 0.72, z * 0.72], [stem * 0.85, y + 0.12, x, z]], 6, 0xf0def4),
    bright(loft([[stem * 0.8, y + 0.16, x, z], [r * 0.95, y - 0.04, x, z]], seg, SNOW), 0x9fe8dc, 2),
    bright(loft([[r * 0.95, y - 0.04, x, z], [r * 1.02, y + 0.14, x, z]], seg, SNOW), 0xb4fff0, 2),
    loft([...dome, [0, y + 0.14 + h, x, z]], seg, color),
    dots.map(([a, e, s]) => {
      const n = new THREE.Vector3((Math.cos(e) / r) * Math.cos(a), Math.sin(e) / h, (Math.cos(e) / r) * Math.sin(a)).normalize();
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x + r * 0.99 * Math.cos(e) * Math.cos(a), y + 0.14 + h * 0.99 * Math.sin(e), z + r * 0.99 * Math.cos(e) * Math.sin(a)),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(1, 1, 1));
      return { geo: new THREE.ConeGeometry(s, 0.09, s > 0.2 ? 6 : 5, 1, true), matrix: m, ...tone(0xc0fff0, 2.1) };
    }),
  ];
}

const grove = () => merge(
  CAPS.map((c) => mushroom(c)),
  loft([[0.85, 0.02, 0.05, 0.1], [0.45, 0.24, 0.05, 0.1], [0, 0.3, 0.05, 0.1]], 6, SNOW),
);

function groveSpots() {
  const spots = [];
  CAPS.forEach(({ x, z, y, r }, i) => {
    const n = [8, 4, 3][i];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + i * 0.8 + 0.3;
      spots.push({ x: x + Math.cos(a) * r * 1.0, y: y - 0.06, z: z + Math.sin(a) * r * 1.0, s: [0.15, 0.13, 0.12][i], c: spots.length });
    }
  });
  return spots;
}

function crescent() {
  const pos = [], n = 10;
  const at = (i) => {
    const t = lerp(-2.25, 2.25, i / n), w = 0.5 * Math.sin((i / n) * Math.PI);
    const c = -Math.cos(t), s = Math.sin(t);
    return [[c * 1.25, s * 1.25, 0], [c * (1.25 - w), s * (1.25 - w), w * 0.75], [c * (1.25 - 2 * w), s * (1.25 - 2 * w), 0], [c * (1.25 - w), s * (1.25 - w), -w * 0.75]];
  };
  for (let i = 0; i < n; i++) {
    const a = at(i), b = at(i + 1);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      pos.push(...a[j], ...a[k], ...b[j], ...a[k], ...b[k], ...b[j]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.rotateZ(-0.35).translate(0, 1.0, 0);
  geo.computeVertexNormals();
  return geo;
}

const WALLS = [0xf4b0f4, 0x7be8d8, 0xffaed4, 0xdcb8ff, 0x9df0be];
const HATS = [0x35c4bc, 0xd060e4, 0x3fb0d8, 0xe068c4, 0xb070f8];
const lean = (y) => 0.05 * y + 0.035 * Math.sin(y * 2.1);
const CONE = [[1.16, 2.8], [0.98, 3.2], [0.78, 3.75], [0.56, 4.3, 0.1], [0.38, 4.76, 0.36], [0.22, 4.92, 0.82], [0, 4.62, 1.36]];
const EAVE = 1.52;

const hatRing = (j) => (j % 2 ? 1.16 : 1);

function cottage(v) {
  const wall = WALLS[v % WALLS.length], hat = HATS[v % HATS.length], wood = 0xd090c8, trim = 0xfff0d6;
  const square = { turn: Math.PI / 4 };
  const q = Math.SQRT2;
  return warp(merge(
    bright(loft([[0.98 * q, 0], [0.9 * q, 1.15]], 4, wall, square), wall, 1.5),
    loft([[0.9 * q, 1.12], [1.1 * q, 1.22], [1.1 * q, 1.34]], 4, wood, square),
    bright(loft([[1.06 * q, 1.34], [1.0 * q, 2.7]], 4, wall, square), wall, 1.5),
    [-1, 1].map((sx) => [
      box(0.13, 1.2, 0.13, wood, sx * 0.93, 0.58, 0.93),
      box(0.13, 1.4, 0.13, wood, sx * 1.02, 2.0, 1.02),
      box(0.13, 1.4, 0.13, wood, sx * 1.02, 2.0, -1.02),
    ]),
    loft([[0.9, 2.62], [EAVE, 2.5], [EAVE + 0.06, 2.6]], 8, hat, { shape: hatRing }),
    loft([[EAVE + 0.06, 2.6], [EAVE - 0.08, 2.74], [1.1, 2.86]], 8, SNOW, { shape: hatRing }),
    pulp(loft([[1.2, 2.78], [1.09, 3.08]], 8, SNOW, { turn: Math.PI / 8 })),
    bright(loft(CONE, 8, hat, { turn: Math.PI / 8 }), hat, 1.45),
    blob(0.36, 0, SNOW, 0.42, 4.84, 0, 0, 0, -0.42, 1.35, 0.42, 0.85),
    blob(0.42, 0, SNOW, -0.5, 4.02, -0.42, 0.3, 0.6, 0.9, 1, 0.3, 0.8),
    cyl(0.44, 0.44, 0.8, 10, wall, 0, 3.5, 0.72, Math.PI / 2),
    ring(0.42, 0.07, 10, trim, 0, 3.5, 1.12),
    box(0.5, 0.12, 0.8, SNOW, -0.24, 3.94, 0.72, 0, 0, 0.42),
    box(0.5, 0.12, 0.8, SNOW, 0.24, 3.94, 0.72, 0, 0, -0.42),
    box(0.05, 0.8, 0.05, trim, 0, 3.5, 1.15),
    box(0.8, 0.05, 0.05, trim, 0, 3.5, 1.15),
    cyl(0.36, 0.36, 0.12, 10, wood, 0, 0.82, 0.93, Math.PI / 2),
    box(0.72, 0.82, 0.12, wood, 0, 0.41, 0.94),
    pulp(cyl(0.27, 0.27, 0.12, 10, SNOW, 0, 0.82, 0.96, Math.PI / 2)),
    pulp(box(0.54, 0.8, 0.12, SNOW, 0, 0.42, 0.97)),
    ball(0.05, GOLD, 0.16, 0.6, 1.06, 1, 1, 1, 5, 4),
    box(1.0, 0.14, 0.5, SNOW, 0, 0.05, 1.2),
    box(0.46, 1.0, 0.46, 0xff9ab4, 0.86, 3.1, -0.62, 0, 0, -0.1),
    box(0.42, 0.5, 0.42, 0xff9ab4, 0.92, 3.74, -0.62, 0, 0, 0.12),
    box(0.62, 0.16, 0.62, SNOW, 0.9, 4.02, -0.62, 0, 0, 0.12),
    pulp(loft([[0.2, 0], [0.3, 0.16], [0.2, 0.38], [0, 0.36]], 8, 0xffffff, { corner: 0.86, at: [-0.68, 0.04, 1.3] })),
    limb([0.62, 0.1, 1.22], [0.78, 1.2, 1.0], 0.03, 0.03, 0x9a6a44, 4),
    cone(0.15, 0.42, 6, GOLD, 0.62, 0.22, 1.24),
  ), lean);
}

const cottageWindows = () => warp(merge(
  disc(0.4, 12, 0, 3.5, 1.13),
  disc(0.42, 12, 0, 1.84, 1.1),
  [-1, 1].map((sx) => [disc(0.36, 10, sx * 1.1, 1.92, 0.1, (sx * Math.PI) / 2), pane(0.4, 0.4, sx * 0.99, 0.72, 0.1, (sx * Math.PI) / 2)]),
  disc(0.36, 10, 0, 1.92, -1.1, Math.PI),
  [[Math.PI, 3.5, 0.24], [FRONT, 3.5, 0.24], [-FRONT, 3.5, 0.24]].map(([a, y, r]) => {
    const d = 0.84, geo = new THREE.CircleGeometry(r, 8).rotateX(-0.35).translate(0, 0, d * 0.96).rotateY(a);
    return part(geo, 0xffffff, 0, y, 0);
  }),
), lean);

function cottageSpots() {
  const spots = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU, r = (EAVE + 0.1) * (k % 4 === 2 ? 1.16 : k % 2 ? 1.05 : 1);
    spots.push({ x: Math.cos(a) * r + lean(2.55), y: 2.55, z: Math.sin(a) * r, s: 0.115, c: k });
  }
  for (let k = 0; k < 7; k++) {
    const t = k / 6, a = 0.6 + t * TAU * 1.05, r = lerp(1.0, 0.5, t), y = lerp(3.3, 4.4, t);
    spots.push({ x: Math.cos(a) * r + lean(y) + t * 0.12, y, z: Math.sin(a) * r, s: 0.105, c: k + 2 });
  }
  return spots;
}

const HOOK = [[-0.32, 0, 0], [-0.2, 0.9, 0], [-0.42, 1.75, 0], [-0.34, 2.5, 0], [0.0, 2.98, 0], [0.42, 3.02, 0], [0.68, 2.72, 0]];
const LAMP_X = 0.68;

function hookLamp() {
  const wood = 0xf0a0f4;
  return merge(
    HOOK.slice(1).map((p, i) => limb(HOOK[i], p, 0.12 - i * 0.012, 0.108 - i * 0.012, wood, 5)),
    loft([[0.42, 0, -0.32], [0.26, 0.2, -0.32], [0, 0.26, -0.32]], 6, SNOW),
    limb([-0.26, 2.72, 0], [0.02, 3.09, 0], 0.09, 0.09, SNOW, 5),
    limb([0.0, 3.08, 0], [0.4, 3.12, 0], 0.1, 0.08, SNOW, 5),
    loft([[0.4, 2.38, LAMP_X], [0.34, 2.46, LAMP_X], [0.1, 2.72, LAMP_X], [0, 2.78, LAMP_X]], 6, 0xe884ec),
    loft([[0.34, 2.47, LAMP_X], [0.14, 2.7, LAMP_X], [0, 2.8, LAMP_X]], 6, SNOW, { turn: 0.3 }),
    loft([[0, 1.68, LAMP_X], [0.24, 1.74, LAMP_X], [0.28, 1.84, LAMP_X], [0, 1.86, LAMP_X]], 6, 0xe884ec),
    [0, 1, 2].map((k) => limb([LAMP_X + Math.cos(k * 2.09) * 0.27, 1.8, Math.sin(k * 2.09) * 0.27], [LAMP_X + Math.cos(k * 2.09) * 0.35, 2.42, Math.sin(k * 2.09) * 0.35], 0.03, 0.03, 0xe884ec, 3)),
    loft([[0.07, 0, 0.12, 0.3], [0.06, 0.26, 0.12, 0.3]], 5, 0xe6d8f2),
    loft([[0.22, 0.24, 0.12, 0.3], [0.13, 0.4, 0.12, 0.3], [0, 0.44, 0.12, 0.3]], 7, 0xff9a5a),
  );
}

const GOURD = [[0.8, 0.0], [1.2, 0.26], [1.24, 0.6], [1.0, 1.12], [0.5, 1.5], [0, 1.44]];
const GROOVE = 0.86;
const gourdShape = (j) => (j % 3 ? 1 : GROOVE);

function gourdRadius(a, y) {
  let i = 0;
  while (i < GOURD.length - 2 && GOURD[i + 1][1] < y) i++;
  const [r0, y0] = GOURD[i], [r1, y1] = GOURD[i + 1];
  const f = ((((a / TAU) * 24) % 24) + 24) % 24, j = Math.floor(f);
  return lerp(r0, r1, clamp((y - y0) / (y1 - y0))) * lerp(gourdShape(j), gourdShape((j + 1) % 24), f - j);
}

function onGourd(tris, side, lift, ribbed) {
  const pos = [];
  for (const [u, y] of tris) {
    const a = side + u, r = gourdRadius(ribbed ? a : FRONT / 6, y) + lift;
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return part(geo, 0xffffff);
}

function grin() {
  const tris = [], fan = (pts) => {
    const c = pts.reduce((o, p) => [o[0] + p[0] / pts.length, o[1] + p[1] / pts.length], [0, 0]);
    pts.forEach((p, i) => tris.push(c, pts[(i + 1) % pts.length], p));
  };
  for (const s of [-1, 1]) {
    const eye = [[0.13, 0.98], [0.2, 0.9], [0.44, 0.92], [0.48, 1.02], [0.38, 1.3], [0.24, 1.3]].map(([u, y]) => [s * u, y]);
    fan(s > 0 ? eye : eye.reverse());
  }
  fan([[-0.09, 0.8], [0.09, 0.8], [0, 0.93]]);
  const n = 12, W = 0.7;
  const top = (k) => 0.6 + 0.3 * ((k / n) * 2 - 1) ** 2, low = (k) => top(k) - 0.34 * (1 - ((k / n) * 2 - 1) ** 2) ** 0.7;
  const u = (k) => ((k / n) * 2 - 1) * W;
  for (let k = 0; k < n; k++) {
    const cut = k === 3 || k === 8 ? 0.11 : 0;
    const a = [u(k), top(k) - cut], b = [u(k + 1), top(k + 1) - cut], c = [u(k), low(k)], d = [u(k + 1), low(k + 1)];
    tris.push(a, b, c, b, d, c);
  }
  return tris;
}

function pumpkin() {
  const red = 0xff4a58, tilt = [0.08, 1.42, 0, 0, 0, -0.14, 0.86];
  return merge(
    { ...loft(GOURD, 24, 0xff8f2e, { shape: gourdShape }), colorFn: (x, y, z, base, out) => {
      const deep = Math.hypot(x, z) / (gourdRadius(FRONT / 6, y) || 1);
      out.copy(RUST).lerp(ORANGE, clamp((deep - 0.86) / 0.13));
    } },
    loft([[0.62, -0.06], [0.66, 0.08], [0.56, 0.2], [0.4, 0.16]], 9, SNOW, { at: tilt }),
    loft([[0.56, 0.12], [0.44, 0.46], [0.29, 0.78, 0.1], [0.16, 0.94, 0.36], [0.08, 0.86, 0.62]], 8, red, { at: tilt }),
    blob(0.18, 0, SNOW, 0.73, 2.06, 0),
    limb([-0.5, 1.45, 0.1], [-0.72, 1.66, 0.22], 0.05, 0.03, 0x5cb060, 4),
    loft([[1.4, -0.2], [1.05, 0.2], [0.8, 0.12]], 8, SNOW, { shape: (j) => 1.12 + (j % 3) * 0.07 }),
  );
}

function pumpkinGlow() {
  const strips = [];
  for (let g = 0; g < 8; g++) {
    if (g === 2 || g === 6) continue;
    const full = g % 4 === 0, a = (g / 8) * TAU, w = 0.05;
    const ys = full ? [0.2, 0.6, 1.12, 1.46] : [1.12, 1.46];
    for (let i = 0; i < ys.length - 1; i++) {
      const w0 = i ? w : 0.012, w1 = i < ys.length - 2 ? w : 0.012;
      strips.push([a + w0, ys[i]], [a - w0, ys[i]], [a + w1, ys[i + 1]], [a + w1, ys[i + 1]], [a - w0, ys[i]], [a - w1, ys[i + 1]]);
    }
  }
  return merge(onGourd(strips, 0, 0.02, true), onGourd(grin(), FRONT, 0.045), onGourd(grin(), -FRONT, 0.045));
}

const pumpkinSpots = () => Array.from({ length: 10 }, (_, k) => {
  const a = (k / 10) * TAU + 0.2;
  return { x: Math.cos(a) * 1.5, y: 0.14, z: Math.sin(a) * 1.5, s: 0.11, c: k };
});

const PAPER = [[0.42, 0.14], [0.74, 0.34], [0.9, 0.72], [0.88, 1.0], [0.68, 1.32], [0.36, 1.5]];
const RIBS = 8;

const lanternRest = () => merge(
  blob(0.72, 0, 0x9a94e0, 0, 0.12, 0, 0.3, 0.5, 0, 1, 0.6, 0.95),
  loft([[0.52, 0.36], [0.34, 0.47], [0, 0.48]], 8, SNOW, { shape: (j) => 1 + (j % 3) * 0.1 }),
  blob(0.3, 0, 0x6f78b8, 0.62, 0.05, 0.3, 1, 2, 0),
  blob(0.22, 0, 0x8d92d0, -0.6, 0.04, 0.36, 2, 1, 0),
  loft([[0.06, 0, -0.5, -0.42], [0.05, 0.28, -0.5, -0.42]], 5, 0xe6d8f2),
  loft([[0.2, 0.24, -0.5, -0.42], [0.12, 0.4, -0.5, -0.42], [0, 0.44, -0.5, -0.42]], 7, 0xc06ae0),
);

const shade = (p) => {
  const n = p.geo.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
  return p;
};

function lanternRib(k) {
  const a = (k / RIBS) * TAU, pos = [], w = 0.045;
  for (let i = 0; i < PAPER.length - 1; i++) {
    const [p, q, u, v] = [[i, -1], [i, 1], [i + 1, -1], [i + 1, 1]].map(([j, s]) => {
      const [r, y] = PAPER[j], n = Math.hypot(r + 0.035, w);
      return [Math.cos(a + (s * w) / n) * n, y, Math.sin(a + (s * w) / n) * n];
    });
    pos.push(...p, ...u, ...q, ...q, ...u, ...v);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return shade(part(geo, 0xffffff));
}

const lanternPaper = () => {
  const geo = merge(
    loft(PAPER, RIBS * 2, 0xffffff, { shape: (j) => (j % 2 ? 1 : 0.97) }),
    Array.from({ length: RIBS }, (_, k) => lanternRib(k)),
    shade(loft([[0.42, 1.44], [0.46, 1.5], [0.42, 1.68], [0, 1.7]], 8, 0xffffff)),
    shade(loft([[0, 0], [0.44, 0.0], [0.5, 0.2]], 8, 0xffffff)),
    shade(part(new THREE.TorusGeometry(0.13, 0.04, 3, 7), 0xffffff, 0, 1.82, 0)),
    shade(loft([[0.13, -0.42], [0.05, 0.02]], 4, 0xffffff)),
  );
  return geo.translate(0, 0.48, 0);
};

const lanternSpots = () => Array.from({ length: 6 }, (_, k) => ({ x: Math.cos((k / 6) * TAU) * 0.8, y: 0.12, z: Math.sin((k / 6) * TAU) * 0.8, s: 0.1, c: k }));

const HEAD_Y = 4.1, HEAD_TILT = -0.09, FACE_TILT = 0.2, FACE_R = 1.12;
const sway = (y) => 0.34 * Math.sin(y * 0.78);

function towerBody() {
  const stone = 0xe8b0f8, dark = 0xc070d8, q = Math.SQRT2, square = { turn: Math.PI / 4 };
  return warp(merge(
    loft([[1.72 * q, -0.3], [1.66 * q, 0.42], [1.42 * q, 0.52]], 4, 0xc8a0f0, square),
    loft([[1.36 * q, 0.42], [1.12 * q, 2.2]], 4, stone, square),
    loft([[1.12 * q, 2.1], [1.26 * q, 2.2], [1.26 * q, 2.36], [1.06 * q, 2.44]], 4, dark, square),
    loft([[1.08 * q, 2.36], [1.08 * q, 4.4]], 4, 0x74dcd8, square),
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => [0, 1, 2].map((k) => box(0.42 - (k % 2) * 0.1, 0.26, 0.42 - (k % 2) * 0.1, 0xe6d8ff, sx * (1.24 - k * 0.075), 0.78 + k * 0.52, sz * (1.24 - k * 0.075)))),
    cyl(0.5, 0.5, 0.3, 12, dark, 0, 1.2, 1.28, Math.PI / 2),
    box(1.0, 1.2, 0.3, dark, 0, 0.6, 1.3),
    pulp(cyl(0.38, 0.38, 0.3, 12, SNOW, 0, 1.2, 1.34, Math.PI / 2)),
    pulp(box(0.76, 1.2, 0.3, SNOW, 0, 0.6, 1.36)),
    box(1.5, 0.3, 0.7, SNOW, 0, 0.08, 1.9),
    loft([[2.75, -0.12], [2.3, 0.22], [1.6, 0.34]], 12, SNOW, { shape: (j) => 1 + (j % 3) * 0.07 }),
    [[2.3, 0.3, 0.5], [-2.2, 0.9, 0.42], [-1.6, -1.9, 0.5]].map(([x, z, k]) => littleCap([x, z, k * 1.3, k * 0.9, 0xf07ad8])),
  ), sway);
}

function faceMatrix(k) {
  return new THREE.Matrix4().makeRotationY((k * Math.PI) / 2).multiply(new THREE.Matrix4().makeTranslation(0, 1.42, 1.69)).multiply(new THREE.Matrix4().makeRotationX(-FACE_TILT));
}

const placed = (p, m) => ({ ...p, matrix: m.clone().multiply(p.matrix) });

function towerHead() {
  const q = Math.SQRT2, square = { turn: Math.PI / 4 }, wall = 0xf0a8f8, hat = 0x35b8b4, dark = 0xc070d8;
  return merge(
    loft([[1.08 * q, -0.1], [1.84 * q, 0.2], [1.9 * q, 0.34], [1.42 * q, 2.7]], 4, wall, square),
    loft([[1.1 * q, -0.14], [1.92 * q, 0.16], [1.98 * q, 0.34], [1.86 * q, 0.4]], 4, dark, square),
    [0, 1, 2, 3].map((k) => {
      const m = faceMatrix(k);
      return [
        placed({ ...loft([[FACE_R - 0.06, 0.05], [FACE_R + 0.02, 0.16], [FACE_R + 0.17, -0.05]].reverse(), 16, GOLD), matrix: new THREE.Matrix4().makeRotationX(FRONT) }, m),
        Array.from({ length: 12 }, (_, h) => {
          const a = (h / 12) * TAU, big = h % 3 === 0;
          return placed(pane(big ? 0.13 : 0.07, big ? 0.26 : 0.16, 0, 0, 0, 0, NIGHT), m.clone().multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeTranslation(0, FACE_R - 0.2, 0.06)));
        }),
      ];
    }),
    loft([[1.2, 2.72], [1.78, 2.6], [1.84, 2.72]], 8, hat, { shape: (j) => (j % 2 ? 1.22 : 1) }),
    loft([[1.84, 2.72], [1.7, 2.86], [1.24, 3.0]], 8, SNOW, { shape: (j) => (j % 2 ? 1.22 : 1) }),
    pulp(loft([[1.42, 2.9], [1.28, 3.28]], 8, SNOW)),
    bright(loft([[1.34, 2.9], [1.06, 3.6], [0.78, 4.35, 0.04], [0.52, 5.0, 0.22], [0.32, 5.4, 0.62], [0.18, 5.44, 1.14], [0, 5.12, 1.6]], 8, hat), hat, 1.4),
    blob(0.5, 0, SNOW, 0.62, 5.5, 0, 0, 0, -0.3, 1.35, 0.42, 0.8),
    blob(0.55, 0, SNOW, -0.62, 4.4, 0.4, 0.3, -0.6, 1.0, 1, 0.3, 0.8),
    blob(0.2, 0, GOLD, 1.62, 4.98, 0),
  );
}

const hand = (len, w) => {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.5, -0.16); s.lineTo(w * 0.5, -0.16); s.lineTo(w * 0.5, len * 0.62); s.lineTo(w * 1.5, len * 0.62); s.lineTo(0, len); s.lineTo(-w * 1.5, len * 0.62); s.lineTo(-w * 0.5, len * 0.62);
  s.closePath();
  return merge(part(new THREE.ShapeGeometry(s), NIGHT));
};

const wisp = () => merge(loft([[0, -0.2], [0.34, -0.44], [0.34, 0], [0.24, 0.3], [0, 0.42]], 9, 0xffffff, { shape: (j) => (j % 3 ? 1 : 0.86) }));

const wispFace = () => merge(
  [-1, 1].map((s) => part(new THREE.CircleGeometry(0.075, 6), NIGHT, s * 0.13, 0.1, 0.345, -0.15, s * 0.3, 0, 1, 1.4, 1)),
  part(new THREE.CircleGeometry(0.055, 6), NIGHT, 0, -0.08, 0.36),
);

const WISPS = 5;

const clocktower = {
  key: 'clocktower',
  r: 4,
  top: 6,
  sink: -0.1,
  reach: 2.6,
  obstacle: 2.5,
  pool: { r: 13, c: [0.5, 0.36, 0.3] },
  build({ group, add, glow, geo, world }) {
    add(geo('body', towerBody));
    const head = new THREE.Group();
    head.position.set(sway(HEAD_Y), HEAD_Y, 0);
    head.rotation.z = HEAD_TILT;
    group.add(head);
    add(geo('head', towerHead), undefined, head);
    const faceMat = glow({ twinkle: 0.03 }), slitMat = glow({ twinkle: 0.08 }), wispMat = glow({ twinkle: 0.12 });
    add(geo('faces', () => merge([0, 1, 2, 3].map((k) => placed(disc(FACE_R, 20, 0, 0, 0.03), faceMatrix(k))))), faceMat, head);
    add(geo('slits', () => warp(merge([0, 1, 2, 3].map((k) => {
      const m = new THREE.Matrix4().makeRotationY((k * Math.PI) / 2);
      return [placed(pane(0.42, 0.7, 0, 3.15, 1.1), m), placed(disc(0.21, 10, 0, 3.5, 1.1), m)];
    })), sway)), slitMat);
    const hands = [0, 1, 2, 3].map((k) => {
      const pin = new THREE.Group();
      pin.applyMatrix4(faceMatrix(k));
      head.add(pin);
      const [hour, minute] = [['hour', 0.62, 0.17, 0.08], ['minute', 0.92, 0.11, 0.1]].map(([name, len, w, z]) => {
        const m = add(geo(name, () => hand(len, w)), undefined, pin);
        m.position.z = z;
        m.castShadow = false;
        return m;
      });
      return { hour, minute };
    });
    const ghosts = Array.from({ length: WISPS }, () => {
      const g = new THREE.Group();
      head.add(g);
      add(geo('wisp', wisp), wispMat, g);
      add(geo('wispFace', wispFace), undefined, g).castShadow = false;
      return g;
    });
    const spots = Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * TAU, r = 1.92 * (k % 4 === 2 ? 1.22 : k % 2 ? 1.07 : 1);
      const p = new THREE.Vector3(Math.cos(a) * r, 2.7, Math.sin(a) * r).applyAxisAngle(new THREE.Vector3(0, 0, 1), HEAD_TILT).add(head.position);
      return { x: p.x, y: p.y, z: p.z, s: 0.135, c: k };
    });
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU, r = 1.32 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      spots.push({ x: Math.cos(a) * r + sway(2.3), y: 2.28, z: Math.sin(a) * r, s: 0.12, c: k + 2 });
    }
    return {
      spots,
      update(dt, time, k) {
        const t = clamp(world?.clock ?? 0);
        for (const h of hands) {
          h.hour.rotation.z = -((9 + 3 * t) / 12) * TAU;
          h.minute.rotation.z = -3 * t * TAU;
        }
        faceMat.uniforms.uColor.value.setRGB(lerp(0.12, 1.85, k), lerp(0.13, 1.08, k), lerp(0.24, 0.27, k));
        slitMat.uniforms.uColor.value.setRGB(lerp(0.03, 3.2, k), lerp(0.03, 1.7, k), lerp(0.07, 0.4, k));
        wispMat.uniforms.uColor.value.setRGB(0.22 * k, 1.35 * k, 1.1 * k);
        ghosts.forEach((g, i) => {
          const a = -time * 0.7 + (i / WISPS) * TAU;
          g.visible = k > 0.01;
          g.scale.setScalar(Math.max(0.001, k * (1.15 + (i % 2) * 0.35)));
          g.position.set(Math.cos(a) * (2.3 + (i % 2) * 0.35), 4.5 + Math.sin(time * 1.3 + i * 2.1) * 0.45 + (i % 3) * 0.3, Math.sin(a) * (2.5 + (i % 2) * 0.35));
          g.rotation.set(0, -a + Math.PI * 0.62, 0.18);
        });
      },
    };
  },
};

function heart(size, x, y, z, color) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5); s.lineTo(-0.5, 0.08); s.lineTo(-0.42, 0.36); s.lineTo(-0.2, 0.42); s.lineTo(0, 0.24); s.lineTo(0.2, 0.42); s.lineTo(0.42, 0.36); s.lineTo(0.5, 0.08);
  s.closePath();
  return part(new THREE.ShapeGeometry(s), color, x, y, z, 0, 0, 0, size);
}

const littleCap = ([x, z, h, r, color]) => [
  loft([[r * 0.34, 0, x, z], [r * 0.26, h, x, z]], 5, 0xe6d8f2),
  loft([[r * 0.3, h - 0.02, x, z], [r, h - 0.02, x, z], [r * 0.72, h + r * 0.55, x, z], [0, h + r * 0.78, x, z]], 6, color),
];

const HEAD_LIFT = 0.13;

function pumpkinHead() {
  const geo = new THREE.SphereGeometry(0.47, 32, 10).rotateY(FRONT);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 0.9 + 0.13 * Math.abs(Math.cos(a * 4)) ** 0.7;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.84, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const ink = 0x3a1420;
  const skin = (a, y, w, h, turn = 0, geo = new THREE.BoxGeometry(1, 1, 1)) => {
    const c = Math.sqrt(Math.max(0, 1 - ((y - HEAD_LIFT) / 0.42) ** 2)) * 0.47 + 0.01;
    return part(geo, ink, Math.sin(a) * c, y, Math.cos(a) * c, -((y - HEAD_LIFT) / 0.4) * 0.8, a, turn, w, h, 0.05);
  };
  const tip = new THREE.Matrix4().makeTranslation(0, HEAD_LIFT, 0).multiply(new THREE.Matrix4().makeRotationX(-0.42)).multiply(new THREE.Matrix4().makeTranslation(0, -HEAD_LIFT, 0));
  return [
    { ...part(geo, 0xffffff, 0, HEAD_LIFT, 0), colorFn: (x, y, z, base, out) => out.copy(ORANGE).multiplyScalar(1.35) },
    [-1, 1].map((s) => skin(s * 0.38, 0.24, 0.12, 0.2, 0, new THREE.CylinderGeometry(0.42, 1, 1, 4).rotateY(Math.PI / 4))),
    skin(0, 0.1, 0.08, 0.06, Math.PI / 4),
    Array.from({ length: 9 }, (_, k) => skin((k - 4) * 0.17, -0.06 + (k - 4) ** 2 * 0.0095, 0.1, k % 3 === 1 ? 0.03 : 0.065, (k - 4) * 0.2)),
  ].flat(2).map((p) => placed(p, tip));
}

export default {
  tree: {
    make: grove,
    spots: groveSpots,
    top: 4.05,
    topper: { make: crescent, on: [3.0, 2.6, 1.0] },
    glow: [0.05, 1.9, 1.7],
    tints: [[1, 1, 1], [0.86, 1.12, 1.08], [1.2, 0.95, 0.98]],
    pool: { r: 5.6, c: [0.08, 0.5, 0.44] },
  },
  house: {
    variants: WALLS.length,
    make: cottage,
    windows: cottageWindows,
    spots: cottageSpots,
    chimney: [1.12, 4.15, -0.62],
    top: 2.8,
    off: [0.05, 0.04, 0.1],
    on: [3.5, 1.75, 0.45],
    pool: { r: 8.5, c: [0.5, 0.27, 0.12] },
  },
  lamp: {
    make: hookLamp,
    glass: () => loft([[0, 1.84, LAMP_X], [0.24, 1.86, LAMP_X], [0.32, 2.4, LAMP_X], [0, 2.42, LAMP_X]], 6, 0xffffff).geo,
    top: 2.5,
    off: [0.05, 0.1, 0.13],
    on: [0.7, 3.4, 2.7],
    pool: { r: 7, c: [0.1, 0.52, 0.45] },
  },
  props: {
    pumpkin: {
      make: pumpkin, glow: pumpkinGlow, spots: pumpkinSpots, top: 1.6, reach: 1.45, obstacle: 0,
      off: [0.05, 0.012, 0.03], on: [4.0, 1.7, 0.25], twinkle: 0.18,
      pool: { r: 6, c: [0.62, 0.3, 0.06] },
    },
    lantern: {
      make: lanternRest, glow: lanternPaper, spots: lanternSpots, top: 1.2, reach: 1.2, obstacle: 0, lift: 3.5,
      off: [0.34, 0.13, 0.13], on: [2.0, 0.44, 0.07], twinkle: 0.14, tints: [[1, 1, 1], [0.95, 0.55, 9], [0.9, 2.0, 1.6]],
      pool: { r: 6, c: [0.6, 0.32, 0.14] },
    },
  },
  loners: ['pumpkin', 'lantern', null, 'lantern'],
  landmark: clocktower,
  scatter: [
    { r: 0.6, count: 34, size: [0.7, 1.3], shadow: true, tints: [[1, 1, 1], [0.7, 1.15, 1.1], [1.15, 0.9, 0.9]], make: () => merge([[0, 0, 0.42, 0.34, 0xd44fd6], [0.4, 0.16, 0.24, 0.23, 0xf468b8], [-0.26, 0.32, 0.18, 0.2, 0xb068e8]].map(littleCap)) },
    { r: 0.9, count: 18, size: [0.6, 1.2], shadow: true, make: () => merge(
      blob(0.7, 0, 0x7f86c4, 0, 0.18, 0, 0.4, 0.2, 0, 1.1, 0.75, 0.9),
      blob(0.42, 0, 0x6d9fb8, 0.72, 0.1, 0.3, 1.2, 0.8, 0, 1, 0.8, 1),
      loft([[0.62, 0.46], [0.42, 0.68], [0, 0.74]], 7, SNOW, { shape: (j) => 1 - (j % 3) * 0.12 }),
      loft([[0.36, 0.3, 0.72, 0.3], [0.2, 0.47, 0.72, 0.3], [0, 0.52, 0.72, 0.3]], 6, SNOW),
    ) },
    { r: 0.8, count: 14, size: [0.8, 1.15], shadow: true, make: () => merge(
      bright(box(0.8, 0.62, 0.24, SNOW, 0, 0.28, 0, 0, 0, 0.06), 0xd8c8ff, 1.5),
      bright(cyl(0.4, 0.4, 0.24, 10, SNOW, -0.03, 0.58, 0, Math.PI / 2), 0xd8c8ff, 1.5),
      box(0.62, 0.14, 0.32, SNOW, -0.05, 0.96, 0, 0, 0, 0.06),
      [0, Math.PI].map((a) => bright(placed(heart(0.6, -0.02, 0.52, 0.135, SNOW), new THREE.Matrix4().makeRotationY(a)), 0xff4f8e, 1.8)),
      loft([[0.72, -0.02], [0.4, 0.14], [0, 0.18]], 7, SNOW),
    ) },
  ],
  snowman: {
    scarf: 0xb050f0,
    head: pumpkinHead,
    hat: () => [
      cyl(0.31, 0.33, 0.05, 14, 0xd060e4, 0.03, 0.52, -0.1, -0.24, 0, -0.18),
      cyl(0.2, 0.17, 0.2, 12, 0xd060e4, 0.06, 0.62, -0.12, -0.24, 0, -0.18),
      pulp(cyl(0.195, 0.185, 0.08, 12, SNOW, 0.045, 0.57, -0.11, -0.24, 0, -0.18)),
      cyl(0.25, 0.2, 0.2, 12, 0xd060e4, 0.12, 0.79, -0.16, -0.24, 0, -0.38),
      cyl(0.2, 0.245, 0.06, 12, SNOW, 0.17, 0.9, -0.19, -0.24, 0, -0.38),
    ],
  },
  great: { greens: [0x2a8f96, 0x3288a4, 0x4680b4, 0x6078c4, 0x7f74d0] },
};
