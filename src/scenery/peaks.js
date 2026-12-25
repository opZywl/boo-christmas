import * as THREE from 'three';
import { SNOW, box, cyl, cone, ball, blob, ring, pane, disc, part, limb, gable, merge, topper } from './kit.js';
import { TAU, clamp, lerp, smoothstep } from '../utils.js';

const DEEP = new THREE.Color(0x3468d0), ICE = new THREE.Color(0x8fd4ff);

const SNOWY = new THREE.Color(0xffffff);

const flat = (geo) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
};

const iced = (p, y0, y1, low = DEEP, high = ICE) => ({ ...p, colorFn: (x, y, z, base, out) => out.copy(low).lerp(high, smoothstep(y0, y1, y)) });

const FIR = [
  { y: 0.55, r: 1.08, h: 1.45 },
  { y: 1.3, r: 0.92, h: 1.35 },
  { y: 2.05, r: 0.74, h: 1.25 },
  { y: 2.8, r: 0.55, h: 1.1 },
  { y: 3.5, r: 0.36, h: 1.15 },
];

function bough(r, h, drop) {
  const n = 12, geo = new THREE.ConeGeometry(r, h, n, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
    if (d < 0.001) continue;
    const k = Math.round((Math.atan2(x, z) / TAU) * n + n) % 2;
    p.setXYZ(i, x * (k ? 0.68 : 1.06), p.getY(i) + (k ? drop : -drop * 0.6), z * (k ? 0.68 : 1.06));
  }
  return geo;
}

const FIR_GREENS = [0x2a7fa0, 0x3190ae, 0x3a9fba, 0x47aec5, 0x58bdd0];

const fir = () => merge(
  cyl(0.13, 0.2, 0.9, 6, 0x4a3540, 0, 0.45, 0),
  FIR.map((t, i) => [
    part(bough(t.r, t.h, 0.1), FIR_GREENS[i], 0, t.y + t.h / 2, 0, 0, i * 0.4, 0),
    part(bough(t.r * 0.87, t.h * 0.86, 0.09), 0xffffff, 0, t.y + t.h * 0.57 + 0.06, 0, 0, i * 0.4, 0),
  ]),
);

const firSpots = () => FIR.flatMap((t, i) => Array.from({ length: [4, 4, 3, 3, 1][i] }, (_, k) => {
  const a = i * 0.4 + ((k * [3, 3, 4, 4, 1][i] + i) / 12) * TAU * (i < 4 ? 1 : 0), c = t.r * 0.94;
  return { x: Math.sin(a) * c, y: t.y + 0.06, z: Math.cos(a) * c, s: 0.13, c: k + i * 2 };
}));

const CHALET = { hw: 1.42, D: 2.4, RISE: 3.75, OVZ: 0.34 };
const PITCH = Math.atan2(CHALET.RISE, CHALET.hw), SLOPE = Math.hypot(CHALET.RISE, CHALET.hw);
const TIMBER = [0xe09a68, 0xcb92ac, 0xd98c6c, 0xaea2d8, 0xe6ac74];
const SHINGLE = [0x3f8fe8, 0x9a74ee, 0x35b4c8, 0xdc5f8a, 0x6a86e0];

function onRoof(s, t, up) {
  return [s * (Math.cos(PITCH) * t + Math.sin(PITCH) * up), CHALET.RISE - Math.sin(PITCH) * t + Math.cos(PITCH) * up];
}

function slab(s, t0, t1, up, thick, z, depth, color) {
  const [x, y] = onRoof(s, (t0 + t1) / 2, up + thick / 2);
  return box(t1 - t0, thick, depth, color, x, y, z, 0, 0, -s * PITCH);
}

const DRIPS = [2.35, 2.95, 2.55, 3.1, 2.45];
const SKY = { t: 1.75, z: 0.28 };

function chalet(v) {
  const { hw, D, RISE, OVZ } = CHALET, wood = TIMBER[v % 5], tile = SHINGLE[v % 5], dark = 0xc58a72, trim = 0xffe9cf;
  const depth = D + OVZ * 2, front = D / 2;
  return merge(
    gable(hw, RISE, D, wood, 0, 0, 0),
    [-1, 1].map((s) => [
      slab(s, -0.05, SLOPE + 0.25, -0.02, 0.16, 0, depth, tile),
      slab(s, -0.1, SLOPE + 0.3, -0.12, 0.3, depth / 2 + 0.03, 0.12, dark),
      slab(s, -0.1, SLOPE + 0.3, -0.12, 0.3, -depth / 2 - 0.03, 0.12, dark),
      DRIPS.map((t, k) => slab(s, -0.12, s > 0 ? t : DRIPS[4 - k], 0.12, 0.2 + (k % 2) * 0.05, (k - 2) * (depth / 5), depth / 5 + 0.01, SNOW)),
      slab(s, SKY.t - 0.42, SKY.t + 0.42, 0.1, 0.34, SKY.z, 0.86, dark),
      Array.from({ length: 5 }, (_, k) => {
        const [x, y] = onRoof(s, 0.8 + k * 0.64, -0.1), h = [0.5, 0.34, 0.6, 0.36, 0.46][k];
        return iced(cone(0.085, h, 5, 0xffffff, x, y - h / 2, depth / 2 + 0.1, Math.PI), y - h, y, SNOWY, SNOWY);
      }),
      ball(0.5, SNOW, s * 1.62, 0, 0, 0.75, 0.62, 3.0, 8, 5),
      box(0.09, 0.46, 0.09, dark, s * 0.78, 1.62, front + 0.62),
      cyl(0.06, 0.06, 1.35, 5, dark, s * 0.72, 0.68, front + 0.6),
    ]),
    cyl(0.2, 0.2, depth + 0.16, 7, SNOW, 0, RISE + 0.2, 0, Math.PI / 2),
    box(1.76, 0.12, 0.72, dark, 0, 1.38, front + 0.34),
    box(1.76, 0.09, 0.1, tile, 0, 1.84, front + 0.62),
    box(1.8, 0.09, 0.16, SNOW, 0, 1.92, front + 0.62),
    [-0.4, 0, 0.4].map((x) => box(0.08, 0.36, 0.05, tile, x, 1.62, front + 0.62)),
    box(0.6, 1.1, 0.1, tile, 0, 0.55, front + 0.03),
    ball(0.05, 0xffd070, 0.18, 0.55, front + 0.1, 1, 1, 1, 5, 4),
    box(1.1, 0.12, 0.6, SNOW, 0, 0.04, front + 0.3),
    box(0.06, 1.5, 0.06, trim, 0, 2.3, front + 0.04),
    box(0.95, 0.06, 0.06, trim, 0, 2.18, front + 0.04),
    box(0.5, 2.0, 0.5, 0xa3b1dc, 0.74, 2.7, -0.62),
    box(0.64, 0.16, 0.64, SNOW, 0.74, 3.76, -0.62),
  );
}

function chaletWindows() {
  const { D } = CHALET, front = D / 2 + 0.02;
  const tri = (z, ry) => part(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.62, 0), new THREE.Vector2(0.62, 0), new THREE.Vector2(0, 1.7)])), 0xffffff, 0, 1.55, z, 0, ry, 0);
  return merge(
    tri(front, 0),
    tri(-front, Math.PI),
    pane(0.7, 0.62, 0, 0.8, -front, Math.PI),
    [-1, 1].map((s) => {
      const [x, y] = onRoof(s, SKY.t, 0.455);
      return [
        pane(0.36, 0.62, s * 0.62, 0.72, front),
        [-0.18, 0.18].map((dt) => [-0.18, 0.18].map((dz) => {
          const [px, py] = [x + s * Math.cos(PITCH) * dt, y - Math.sin(PITCH) * dt];
          return part(new THREE.PlaneGeometry(0.31, 0.31).rotateX(-Math.PI / 2), 0xffffff, px, py, SKY.z + dz, 0, 0, -s * PITCH);
        })),
      ];
    }),
  );
}

function chaletSpots() {
  const spots = [], z = CHALET.D / 2 + CHALET.OVZ + 0.14;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const [x, y] = onRoof(s, 0.45 + k * 0.66, 0.22);
      spots.push({ x, y, z, s: 0.11, c: spots.length });
      if (k % 2) spots.push({ x, y, z: -z, s: 0.11, c: spots.length });
    }
  }
  for (let k = 0; k < 4; k++) spots.push({ x: 0, y: CHALET.RISE + 0.42, z: lerp(z - 0.1, -z + 0.1, k / 3), s: 0.12, c: spots.length });
  return spots;
}

function brazier() {
  const stone = 0x8493c0, iron = 0x5d6896;
  return merge(
    [0, 1, 2].map((k) => {
      const a = (k / 3) * TAU + 0.5;
      return [
        limb([Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62], [Math.sin(a) * 0.2, 1.62, Math.cos(a) * 0.2], 0.075, 0.06, iron, 5),
        cone(0.2, 0.2, 5, SNOW, Math.sin(a) * 0.62, 0.05, Math.cos(a) * 0.62),
      ];
    }),
    part(new THREE.TorusGeometry(0.42, 0.045, 3, 6), iron, 0, 0.75, 0, Math.PI / 2),
    cyl(0.6, 0.3, 0.42, 8, stone, 0, 1.68, 0),
    cyl(0.68, 0.64, 0.16, 8, 0xa9b6dc, 0, 1.95, 0),
    Array.from({ length: 4 }, (_, k) => ball(0.17, SNOW, Math.cos(k * 1.57 + 0.3) * 0.6, 2.03, Math.sin(k * 1.57 + 0.3) * 0.6, 1.15, 0.6, 1.15, 5, 3)),
  );
}

function tongue(r, h) {
  const g = new THREE.CylinderGeometry(0, r, h * 0.68, 5, 1, true).translate(0, h * 0.66, 0);
  const b = new THREE.CylinderGeometry(r, r * 0.55, h * 0.32, 5, 1, true).translate(0, h * 0.16, 0);
  return [g, b].map(flat);
}

const flame = () => merge(
  [[0, 0, 0.32, 1.25, 0, 0], [0.24, 0.1, 0.2, 0.8, 0, -0.28], [-0.2, 0.16, 0.2, 0.72, 0.2, 0.3], [0.02, -0.26, 0.2, 0.86, -0.28, 0]].map(([x, z, r, h, rx, rz], i) => tongue(r, h).map((g) => part(g, 0xffffff, x, 2.0, z, rx, i, rz))),
);

function shard(r, h, a, b) {
  const shoulder = 0.66, rad = (t) => (t < shoulder ? lerp(r * 0.72, r, t / shoulder) : lerp(r, 0, (t - shoulder) / (1 - shoulder)));
  const cuts = [a, shoulder, b].filter((t, i, l) => t >= a && t <= b && l.indexOf(t) === i);
  return cuts.slice(1).map((t, i) => flat(new THREE.CylinderGeometry(rad(t), rad(cuts[i]), (t - cuts[i]) * h, 6, 1, true).translate(0, ((t + cuts[i]) / 2) * h, 0)));
}

const CRYSTALS = [
  [0, 0, 0.6, 4.2, 0.05, 0.08], [0.5, 0.18, 0.44, 3.0, 0.12, -0.42], [-0.46, 0.22, 0.46, 2.7, 0.22, 0.44], [0.08, -0.5, 0.42, 2.5, -0.5, -0.1],
  [0.12, 0.56, 0.36, 1.9, 0.62, -0.12], [-0.55, -0.4, 0.32, 1.7, -0.42, 0.62], [0.72, -0.36, 0.3, 1.5, -0.35, -0.72],
];

const crystalParts = (a, b, make) => CRYSTALS.map(([x, z, r, h, rx, rz], i) => shard(r, h, a, b).map((g) => make(part(g, 0xffffff, x, -0.05, z, rx, i * 0.5, rz), h)));

const crystal = () => merge(
  crystalParts(0, 0.36, (p, h) => iced(p, 0, h * 0.36, DEEP, new THREE.Color(0x63a8f4))),
  ball(1.05, SNOW, 0, 0, 0, 1, 0.3, 1, 9, 5),
  [[1.0, 0.5, 0.3], [-1.05, -0.2, 0.26], [-0.2, 1.05, 0.24]].map(([x, z, s]) => blob(s, 0, 0x9fd0ff, x, 0.1, z, s * 9, 0, s * 5)),
);

const crystalGlow = () => merge(crystalParts(0.36, 1, (p) => p));

const crystalSpots = () => Array.from({ length: 10 }, (_, k) => ({ x: Math.cos((k / 10) * TAU) * 1.12, y: 0.24 + (k % 2) * 0.12, z: Math.sin((k / 10) * TAU) * 1.12, s: 0.12, c: k }));

const DOME = 1.42;

const LITBLOCK = (row, k) => (row * 2 + k) % 3 === 1;

function domeBlocks(lit) {
  const pos = [], at = (lat, lon, r) => new THREE.Vector3(Math.sin(lon) * Math.cos(lat) * r, Math.sin(lat) * r * 0.94, Math.cos(lon) * Math.cos(lat) * r);
  const n = new THREE.Vector3(), u = new THREE.Vector3();
  const quad = (a, b, c, d, mid) => {
    n.crossVectors(b.clone().sub(a), u.copy(c).sub(a));
    const q = n.dot(u.copy(a).add(c).multiplyScalar(0.5).sub(mid)) > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of q) pos.push(p.x, p.y, p.z);
  };
  [[0, 0.4, 10], [0.4, 0.8, 9], [0.8, 1.18, 6]].forEach(([l0, l1, count], row) => {
    for (let k = 0; k < count; k++) {
      if (LITBLOCK(row, k) !== lit) continue;
      const s = TAU / count, a = (k + (row % 2) * 0.5) * s, gap = 0.055 / Math.cos((l0 + l1) / 2), g = 0.042;
      const ring4 = (r) => [at(l0 + (row ? g : 0), a + gap, r), at(l0 + (row ? g : 0), a + s - gap, r), at(l1 - g, a + s - gap, r), at(l1 - g, a + gap, r)];
      const o = ring4(DOME), i = ring4(DOME - 0.2), mid = o.concat(i).reduce((m, p) => m.add(p), new THREE.Vector3()).multiplyScalar(1 / 8);
      quad(...o, mid);
      for (let e = row ? 0 : 1; e < 4; e++) quad(o[e], o[(e + 1) % 4], i[(e + 1) % 4], i[e], mid);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return iced(part(geo, 0xffffff), 0, 1.3, new THREE.Color(0xb4d6fb), new THREE.Color(0xf4faff));
}

const igloo = () => merge(
  domeBlocks(false),
  cyl(0.44, 0.6, 0.2, 6, SNOW, 0, DOME * 0.94 - 0.06, 0),
  part(new THREE.CylinderGeometry(0.72, 0.76, 0.85, 9, 1, false).rotateX(Math.PI / 2), 0xc4dffa, 0, 0.12, 1.55),
  part(new THREE.TorusGeometry(0.64, 0.14, 5, 9, Math.PI), SNOW, 0, 0.1, 1.98),
  cyl(0.035, 0.035, 1.0, 5, 0x5a3d44, 0, 1.75, 0),
  box(0.5, 0.3, 0.05, 0xff6f9a, 0.27, 2.08, 0),
  ball(0.6, SNOW, -1.2, 0, 0.7, 1, 0.42, 1, 7, 4),
);

const iglooGlow = () => merge(
  domeBlocks(true),
  part(flat(new THREE.SphereGeometry(DOME - 0.12, 10, 4, 0, TAU, 0, Math.PI / 2).scale(1, 0.94, 1)), 0xffffff),
  disc(0.52, 10, 0, 0.12, 1.99),
);

const iglooSpots = () => [
  ...Array.from({ length: 7 }, (_, k) => ({ x: Math.cos((k / 6) * Math.PI) * 0.72, y: 0.12 + Math.sin((k / 6) * Math.PI) * 0.72, z: 2.04, s: 0.1, c: k })),
  ...Array.from({ length: 6 }, (_, k) => ({ x: Math.cos((k / 6) * TAU) * 0.62, y: DOME * 0.94 + 0.04, z: Math.sin((k / 6) * TAU) * 0.62, s: 0.1, c: k + 2 })),
];

const TOWERS = [
  [0, -0.35, 0.78, 6.0, 3.0], [1.95, -0.55, 0.58, 4.4, 2.3], [-1.95, -0.35, 0.6, 3.6, 2.2], [0.95, -1.95, 0.5, 3.3, 1.9], [-1.05, -1.85, 0.54, 4.9, 2.2],
  [1.3, 1.55, 0.5, 2.5, 1.6], [-1.3, 1.55, 0.5, 2.5, 1.6],
];

function auraMaterial() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { uK: { value: 0 }, uRise: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vTag; varying vec3 vN; varying float vY;
      void main(){ vTag = color; vY = position.y; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uK; uniform float uRise; uniform float uTime; varying vec3 vTag; varying vec3 vN; varying float vY;
      void main(){
        float core = clamp(normalize(vN).z, 0.0, 1.0);
        float shade = mix(0.5, 1.2, core * core);
        float lit = smoothstep(0.0, 0.12, uRise * 1.12 - vTag.r * 0.45 - vY * 0.06) * uK;
        float walk = 0.5 + 0.5 * sin(uTime * 0.9 - vY * 0.7 + vTag.r * 6.2831);
        float pulse = 0.82 + 0.5 * pow(0.5 + 0.5 * sin(uTime * 2.1 - vY * 1.3 - vTag.r * 5.0), 4.0);
        vec3 hue = mix(vec3(0.05, 1.45, 2.6), vec3(0.66, 0.24, 4.2), walk);
        vec3 on = mix(hue, vec3(3.0, 1.6, 0.5), vTag.b) * pulse;
        vec3 off = mix(vec3(0.09, 0.19, 0.5), vec3(0.015, 0.03, 0.09), vTag.g);
        gl_FragColor = vec4(mix(off, on, lit) * shade, 1.0);
      }`,
  });
}

const tagged = (p, order, dark = 0, warm = 0) => ({ ...p, colorFn: (x, y, z, base, out) => out.setRGB(order, dark, warm) });

function arch(w, h, n = 7) {
  const pts = [new THREE.Vector2(-w, 0), new THREE.Vector2(w, 0)];
  for (let k = 0; k <= n; k++) pts.push(new THREE.Vector2(Math.cos((k / n) * Math.PI) * w, h + Math.sin((k / n) * Math.PI) * w * 1.25));
  return new THREE.ShapeGeometry(new THREE.Shape(pts));
}

const castleBody = () => merge(
  cyl(3.05, 3.4, 0.7, 12, SNOW, 0, 0.1, 0),
  iced(cyl(2.55, 2.75, 0.5, 6, 0xffffff, 0, 0.6, 0, 0, Math.PI / 6), 0.3, 0.9, DEEP, new THREE.Color(0x79b6f2)),
  iced(box(2.5, 2.2, 2.9, 0xffffff, 0, 1.7, 0.2), 0.7, 2.9, new THREE.Color(0x6aa2ee), new THREE.Color(0xd2efff)),
  box(2.8, 0.24, 3.2, SNOW, 0, 2.88, 0.2),
  [-1, 1].map((s) => [-0.9, 0, 0.9].map((z) => box(0.3, 0.34, 0.42, 0xd8f0ff, s * 1.22, 3.12, z + 0.2))),
  [-0.8, 0, 0.8].map((x) => box(0.42, 0.34, 0.3, 0xd8f0ff, x, 3.12, 1.62)),
  TOWERS.map(([x, z, r, h], i) => [
    iced(cyl(r * 0.86, r * 1.1, h, 6, 0xffffff, x, 0.4 + h / 2, z, 0, i), 0.4, h + 0.4, new THREE.Color(0x5b93e8), new THREE.Color(0xd2efff)),
    cyl(r * 1.24, r * 0.88, 0.36, 6, 0xc9e9ff, x, h + 0.42, z, 0, i),
    cyl(r * 1.16, r * 1.28, 0.16, 6, SNOW, x, h + 0.68, z, 0, i),
  ]),
  part(new THREE.TorusGeometry(0.72, 0.15, 5, 8, Math.PI), SNOW, 0, 1.75, 1.72, 0, 0, 0, 1, 1.25, 1),
  [-1, 1].map((s) => box(0.28, 1.2, 0.3, SNOW, s * 0.72, 1.2, 1.72)),
  [0, 1, 2].map((k) => box(1.7 + k * 0.3, 0.2, 0.36, k % 2 ? 0xd3ebff : SNOW, 0, 0.72 - k * 0.2, 2.1 + k * 0.34)),
  Array.from({ length: 9 }, (_, k) => {
    const a = (k / 9) * TAU + 0.55, h = 0.8 + ((k * 5) % 4) * 0.26;
    return Math.abs(Math.sin((a - Math.PI / 2) / 2)) < 0.32 ? null : shard(0.26, h, 0, 1).map((g) => iced(part(g, 0xffffff, Math.cos(a) * 2.85, 0.2, Math.sin(a) * 2.85, Math.sin(a) * 0.4, k, -Math.cos(a) * 0.4), 0.2, h));
  }),
);

const castleGlow = () => merge(
  TOWERS.map(([x, z, r, h, tip], i) => {
    const order = [0.95, 0.5, 0.3, 0.42, 0.7, 0.05, 0.12][i];
    return [
      tagged(part(flat(new THREE.CylinderGeometry(0, r * 1.04, tip, 6, 1, true)), 0xffffff, x, h + 0.74 + tip / 2, z, 0, i), order),
      [0, 1, 2, 3, 4, 5].map((k) => {
        const a = i + (k + 0.5) * (TAU / 6), len = Math.min(1.5, h * 0.3), y = h * 0.72 + 0.2, d = lerp(r * 1.1, r * 0.86, 0.72) * 0.866 + 0.03;
        return tagged(pane(r * 0.42, len, x + Math.sin(a) * d, y, z + Math.cos(a) * d, a), order, 0.85);
      }),
    ];
  }),
  tagged(part(arch(0.6, 1.05), 0xffffff, 0, 0.8, 1.68), 0, 1, 1),
  tagged(part(arch(0.4, 0.8), 0xffffff, 0, 1.1, -1.27, 0, Math.PI, 0), 0.1, 1, 1),
  [-1, 1].map((s) => [-0.4, 0.9].map((z) => tagged(part(arch(0.22, 0.7, 5), 0xffffff, s * 1.27, 1.4, z, 0, (s * Math.PI) / 2, 0), 0.1, 1, 1))),
);

const flake = () => merge(Array.from({ length: 6 }, (_, k) => {
  const a = (k / 6) * TAU, at = (r, w) => [Math.cos(a) * r - Math.sin(a) * w, 0, Math.sin(a) * r + Math.cos(a) * w];
  return [
    tagged(limb(at(0.1, 0), at(1.15, 0), 0.09, 0.06, 0, 4), k / 6),
    [-1, 1].map((s) => tagged(limb(at(0.62, 0), at(0.95, s * 0.36), 0.06, 0.05, 0, 4), k / 6)),
  ];
}));

const castle = {
  key: 'castle',
  r: 4,
  top: 8,
  sink: -0.2,
  reach: 2.8,
  obstacle: 2.9,
  pool: { r: 13.5, c: [0.3, 0.3, 0.72] },
  build({ group, add, geo, own }) {
    add(geo('body', castleBody));
    const aura = own(auraMaterial());
    add(geo('glow', castleGlow), aura);
    const crown = new THREE.Group();
    crown.position.set(0, 8.6, -0.35);
    group.add(crown);
    const star = add(geo('flake', flake), aura, crown);
    const orbit = add(geo('orbit', () => merge(Array.from({ length: 9 }, (_, k) => {
      const a = (k / 9) * TAU;
      return tagged(part(flat(new THREE.OctahedronGeometry(k % 3 ? 0.13 : 0.22)), 0, Math.cos(a) * 3, Math.sin(k * 2.1) * 0.3, Math.sin(a) * 3), k / 9);
    }))), aura, group);
    let rise = 0;
    return {
      spots: Array.from({ length: 20 }, (_, k) => {
        const a = (k / 20) * TAU, x = clamp(Math.cos(a) * 2.2, -1.42, 1.42), z = clamp(Math.sin(a) * 2.4, -1.42, 1.62);
        return { x, y: 2.8, z: z + 0.2, s: 0.12, c: k };
      }),
      update(dt, time, k) {
        rise = k > 0 ? Math.min(1, rise + dt * 0.5) : 0;
        aura.uniforms.uK.value = k;
        aura.uniforms.uRise.value = rise;
        aura.uniforms.uTime.value = time;
        const show = smoothstep(0.75, 1, rise) * k;
        star.visible = orbit.visible = show > 0.01;
        if (!star.visible) return;
        crown.position.y = 10.2 + Math.sin(time * 1.1) * 0.16;
        star.rotation.set(0.5, time * 0.5, 0);
        star.scale.setScalar(show * 1.1);
        orbit.position.y = 5.4 + Math.sin(time * 0.7) * 0.4;
        orbit.rotation.set(0.16, -time * 0.45, 0);
        orbit.scale.setScalar(show);
      },
    };
  },
};

export default {
  tree: {
    make: fir,
    spots: firSpots,
    top: 4.62,
    topper: topper.star,
    glow: [0.22, 0.26, 0.32],
    pool: { r: 4.8, c: [0.2, 0.26, 0.46] },
  },
  house: {
    variants: TIMBER.length,
    make: chalet,
    windows: chaletWindows,
    spots: chaletSpots,
    chimney: [0.74, 3.9, -0.62],
    top: 2.6,
    off: [0.03, 0.05, 0.11],
    on: [3.5, 2.0, 0.62],
    pool: { r: 8.5, c: [0.5, 0.3, 0.14] },
  },
  lamp: {
    make: brazier,
    glass: flame,
    top: 2.6,
    twinkle: 0.22,
    off: [0.05, 0.12, 0.27],
    on: [3.9, 1.05, 0.08],
    pool: { r: 7, c: [0.58, 0.32, 0.12] },
  },
  props: {
    crystal: {
      make: crystal, glow: crystalGlow, spots: crystalSpots, top: 2.6, reach: 1.5, obstacle: 0,
      off: [0.12, 0.25, 0.62], on: [1, 1, 1], twinkle: 0.2, tints: [[0.06, 1.5, 2.8], [0.66, 0.24, 4.2], [3.1, 0.62, 2.0]],
      pool: { r: 6, c: [0.26, 0.3, 0.62] },
    },
    igloo: {
      make: igloo, glow: iglooGlow, spots: iglooSpots, top: 1.7, reach: 1.7, obstacle: 0,
      off: [0.03, 0.07, 0.2], on: [2.9, 1.35, 0.32],
      pool: { r: 6, c: [0.46, 0.3, 0.14] },
    },
  },
  loners: ['crystal', null, 'crystal', 'igloo'],
  landmark: castle,
  scatter: [
    { r: 0.8, count: 30, size: [0.6, 1.15], shadow: true, tints: [[1, 1, 1], [0.95, 0.88, 1.1], [0.85, 1.02, 1.05]], make: () => merge(
      [[0, 0, 0.2, 1.15, 0.1, -0.12], [0.24, 0.1, 0.15, 0.75, 0.2, -0.5], [-0.22, 0.12, 0.16, 0.8, 0.25, 0.5], [0.02, -0.24, 0.13, 0.6, -0.55, 0]].map(([x, z, r, h, rx, rz], i) => shard(r, h, 0, 1).map((g) => iced(part(g, 0xffffff, x, 0, z, rx, i, rz), 0, h, new THREE.Color(0x86b6f6), new THREE.Color(0xe8f8ff)))),
      ball(0.42, SNOW, 0, 0, 0, 1, 0.3, 1, 7, 4),
    ) },
    { r: 0.9, count: 26, size: [0.6, 1.35], sink: -0.16, shadow: true, tints: [[1, 1, 1], [0.9, 0.92, 1.1], [1.05, 0.95, 1.08]], make: () => merge(
      [[0, 0, 0.62, 0.4], [0.68, 0.26, 0.36, 1.9]].map(([x, z, r, a]) => [
        blob(r, 0, 0x8390c8, x, r * 0.42, z, 0.2, a, 0, 1.05, 0.95, 1),
        blob(r * 0.96, 0, SNOW, x, r * 0.74, z, 0.2, a, 0, 1.05, 0.88, 1),
      ]),
    ) },
  ],
  snowman: {
    scarf: 0x35b6e6,
    twig: 0x5a3f4a,
    hat: () => [
      part(new THREE.SphereGeometry(0.345, 12, 5, 0, TAU, 0, Math.PI / 2), 0x9d7bff, 0, 0.13, -0.03, -0.12, 0, 0, 1, 1.05, 1),
      ring(0.33, 0.065, 14, 0x8fe3ff, 0, 0.17, -0.02, Math.PI / 2 - 0.12),
      ball(0.12, SNOW, 0, 0.55, -0.08, 1, 1, 1, 7, 5),
      box(0.42, 0.15, 0.09, 0xe9f3ff, 0, 0.27, 0.31, -0.35),
      [-1, 1].map((s) => box(0.17, 0.1, 0.05, 0xff9a2e, s * 0.1, 0.285, 0.355, -0.35)),
    ],
    arm: () => [
      limb([0, 0, 0], [0, 0.62, 0], 0.035, 0.028, 0x5a3f4a, 5),
      ball(0.095, 0x9d7bff, 0, 0.7, 0, 0.9, 1.15, 0.8, 7, 5),
      ball(0.045, 0x9d7bff, 0.09, 0.66, 0, 1, 1.2, 1, 5, 4),
      cyl(0.075, 0.075, 0.05, 7, 0x8fe3ff, 0, 0.6, 0),
    ],
    body: () => [
      ball(0.64, 0xf1f5ff, 0, 0.5, 0, 1, 0.94, 1, 16, 12),
      ball(0.47, 0xf1f5ff, 0, 1.28, 0, 1, 0.96, 1, 16, 12),
      box(0.52, 0.6, 0.3, 0x2f7fc4, 0, 1.22, -0.52),
      box(0.56, 0.16, 0.34, 0x255f9c, 0, 1.52, -0.52),
      part(new THREE.CylinderGeometry(0.12, 0.12, 0.7, 7).rotateZ(Math.PI / 2), 0xffb24a, 0, 1.7, -0.52),
    ],
  },
  great: { greens: [0x2c78a8, 0x3385b3, 0x3b92bd, 0x46a0c8, 0x55afd2] },
};
