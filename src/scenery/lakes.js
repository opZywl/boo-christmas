import * as THREE from 'three';
import { SNOW, WARM_ON, GLASS_OFF, box, cyl, cone, ball, blob, ring, pane, disc, part, limb, gable, roofSlabs, merge, eaveSpots, topper } from './kit.js';
import { TAU, lerp, smoothstep } from '../utils.js';
import { penguins } from './penguins.js';

const PUFFS = [[0, 3.05, 0, 0.98], [0.92, 2.42, 0.2, 0.72], [-0.86, 2.5, 0.38, 0.74], [0.12, 2.34, -0.92, 0.7], [-0.16, 2.12, 0.98, 0.6], [0.62, 3.1, 0.62, 0.5]];

function frosted(x, y, z, r) {
  const low = new THREE.Color(0x3f8fbc), high = new THREE.Color(0xf4fcff);
  return { ...blob(r, 1, 0xffffff, x, y, z, x, y, z, 1, 0.86, 1), colorFn: (px, py, pz, base, out) => out.copy(low).lerp(high, smoothstep(-0.75, 0.55, (py - y) / r)) };
}

const hoarTree = () => merge(
  cyl(0.16, 0.32, 1.6, 7, 0x34425f, 0, 0.8, 0),
  limb([0, 1.35, 0], [0.02, 2.9, 0], 0.17, 0.1, 0x34425f),
  PUFFS.slice(1).map(([x, y, z]) => limb([0, 1.3, 0], [x * 0.9, y - 0.15, z * 0.9], 0.12, 0.07, 0x34425f, 5)),
  PUFFS.map((p) => frosted(...p)),
  ball(0.6, SNOW, 0, 0, 0, 1, 0.4, 1, 9, 5),
);

function hoarSpots() {
  const spots = [];
  PUFFS.slice(0, 5).forEach(([x, y, z, r], i) => {
    const out = i ? Math.atan2(z, x) : 0.6;
    for (let k = 0; k < 3; k++) {
      const a = out + (k - 1) * (i ? 1.05 : 2.09), lift = [0.1, 0.42, -0.12][(k + i) % 3], c = Math.sqrt(1 - lift * lift) * (r + 0.05);
      spots.push({ x: x + Math.cos(a) * c, y: y + lift * r * 0.9, z: z + Math.sin(a) * c, s: 0.135, c: spots.length });
    }
  });
  return spots;
}

const CABIN = { W: 2.9, D: 2.7, WH: 1.75, RISE: 1.55, OV: 0.3, OVZ: 0.32 };
const PAINT = [0xc8403a, 0x2f6fa8, 0xe0a83c, 0x3d8f86, 0xf1ece0];

function cabin(v) {
  const H = CABIN, { W, D, WH, RISE, OVZ } = H, hw = W / 2, wall = PAINT[v % PAINT.length], trim = v === 4 ? 0x2f6fa8 : 0xfff6e8;
  return merge(
    box(W, WH, D, wall, 0, WH / 2, 0),
    gable(hw, RISE, D, wall, 0, WH, 0),
    roofSlabs(H, 0.24, 0x2c3f63),
    roofSlabs({ ...H, OV: H.OV - 0.72, OVZ: H.OVZ - 0.06 }, 0.3, SNOW, -0.1),
    cyl(0.16, 0.16, D + OVZ * 2 - 0.1, 7, SNOW, 0, WH + RISE + 0.22, 0, Math.PI / 2),
    [-1, 1].map((sx) => [
      box(0.14, WH, 0.14, trim, sx * hw, WH / 2, D / 2),
      box(0.14, WH, 0.14, trim, sx * hw, WH / 2, -D / 2),
      box(0.7, 0.07, 0.12, trim, sx * 0.88, 0.7, D / 2 + 0.05),
      box(0.7, 0.07, 0.12, trim, sx * 0.88, 1.36, D / 2 + 0.05),
      box(0.05, 0.62, 0.05, trim, sx * 0.88, 1.03, D / 2 + 0.03),
      cyl(0.1, 0.1, 0.5, 6, 0x5b4636, sx * 1.15, 0.2, D / 2 + 0.95),
    ]),
    box(2.7, 0.12, 1.15, 0x8a6a4c, 0, 0.32, D / 2 + 0.6),
    box(2.6, 0.05, 0.5, SNOW, 0, 0.4, D / 2 + 0.85),
    box(0.64, 1.1, 0.1, 0x3a2a22, 0, 0.92, D / 2 + 0.03),
    ring(0.25, 0.085, 14, 0xfff6e8, 0, 1.92, D / 2 + 0.08),
    [0, 1, 2, 3].map((k) => box(0.1, 0.2, 0.2, 0xe8384f, Math.cos((k / 4) * TAU) * 0.25, 1.92 + Math.sin((k / 4) * TAU) * 0.25, D / 2 + 0.09, 0, 0, (k / 4) * TAU)),
    cyl(0.13, 0.13, 1.25, 7, 0x39435a, 0.8, 3.0, -0.6),
    cone(0.24, 0.2, 7, 0x39435a, 0.8, 3.72, -0.6),
    cyl(0.24, 0.28, 0.5, 8, 0x6a4a34, -1.05, 0.63, D / 2 + 0.7),
    cyl(0.25, 0.25, 0.06, 8, SNOW, -1.05, 0.9, D / 2 + 0.7),
  );
}

function cabinWindows() {
  const { W, D, WH } = CABIN, hw = W / 2;
  return merge(
    [-1, 1].map((sx) => [pane(0.56, 0.6, sx * 0.88, 1.03, D / 2 + 0.012), pane(0.8, 0.6, sx * (hw + 0.012), 1.05, 0, (sx * Math.PI) / 2)]),
    pane(0.8, 0.6, 0, 1.05, -(D / 2 + 0.012), Math.PI),
    disc(0.17, 14, 0, WH + 0.17, D / 2 + 0.02),
    disc(0.17, 12, 0, WH + 0.6, -(D / 2 + 0.012), Math.PI),
  );
}

function buoy() {
  const red = 0xe2483f, white = 0xf7f3ea, iron = 0x2a3346;
  return merge(
    cyl(0.62, 0.74, 0.3, 10, red, 0, 0.15, 0),
    cyl(0.5, 0.62, 0.32, 10, white, 0, 0.46, 0),
    cyl(0.36, 0.5, 0.34, 10, red, 0, 0.79, 0),
    ring(0.72, 0.12, 14, 0x2f5f8f, 0, 0.12, 0, Math.PI / 2),
    [0, 1, 2, 3].map((k) => limb([Math.cos((k / 4) * TAU + 0.4) * 0.34, 0.94, Math.sin((k / 4) * TAU + 0.4) * 0.34], [Math.cos((k / 4) * TAU + 0.4) * 0.2, 1.8, Math.sin((k / 4) * TAU + 0.4) * 0.2], 0.045, 0.035, iron, 5)),
    cyl(0.26, 0.26, 0.07, 8, iron, 0, 1.82, 0),
    cone(0.36, 0.3, 8, red, 0, 2.52, 0),
    ball(0.17, SNOW, 0, 2.62, 0, 1.2, 0.6, 1.2),
  );
}

function hullShape(l, w, top, y, taper) {
  const geo = new THREE.CylinderGeometry(1, taper, 1, 12, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), up = p.getY(i) > 0;
    const nose = Math.max(0, z);
    p.setXYZ(i, x * w * (1 - nose * nose * 0.75), up ? top + nose * nose * 0.42 : 0, z * l * (up ? 1 : 0.92));
  }
  geo.translate(0, y, 0);
  geo.computeVertexNormals();
  return geo;
}

const sailPoints = [[0.0, 0.95, 0.42], [0.0, 4.15, 0.34], [0.0, 1.1, -1.75]];

function sail(points, bulge) {
  const [a, b, c] = points.map((p) => new THREE.Vector3(...p)), n = 4;
  const pos = [], at = (i, j) => {
    const u = i / n, v = j / n, w = 1 - u - v;
    const q = new THREE.Vector3().addScaledVector(a, w).addScaledVector(b, u).addScaledVector(c, v);
    q.x += bulge * 27 * u * v * w * 0.34;
    return q;
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    const tri = [[at(i, j), at(i + 1, j), at(i, j + 1)]];
    if (i + j < n - 1) tri.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    for (const t of tri) for (const p of [t[0], t[1], t[2], t[0], t[2], t[1]]) pos.push(p.x, p.y, p.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

function boat() {
  return merge(
    part(hullShape(1.75, 0.78, 0.72, 0, 0.62), 0xb8452f, 0, 0, 0),
    part(hullShape(1.79, 0.82, 0.16, 0.6, 1), 0xf4ead8, 0, 0, 0),
    part(hullShape(1.6, 0.64, 0.05, 0.74, 1), 0x7a5236, 0, 0, 0),
    box(0.62, 0.42, 0.72, 0xf4ead8, 0, 0.98, -0.72),
    box(0.74, 0.1, 0.86, SNOW, 0, 1.22, -0.72),
    cyl(0.05, 0.075, 3.9, 6, 0x6a4a34, 0, 2.6, 0.38),
    limb([0, 1.0, 0.38], [0, 1.02, -1.8], 0.045, 0.04, 0x6a4a34, 5),
    ball(0.8, SNOW, 0.75, 0, 0.5, 0.6, 0.28, 1.3, 9, 5),
    ball(0.8, SNOW, -0.8, 0, -0.5, 0.6, 0.26, 1.5, 9, 5),
  );
}

const boatGlow = () => merge(
  { ...part(sail(sailPoints, 1), 0xffffff), colorFn: (x, y, z, base, out) => out.set(Math.floor(y * 1.5) % 2 ? 0xff7d62 : 0xfff2dc) },
  part(sail([[0, 1.0, 0.5], [0, 3.7, 0.46], [0, 0.98, 1.95]], -0.8), 0xff9a78),
  pane(0.4, 0.22, 0, 1.0, -0.35, 0),
);

function boatSpots() {
  const spots = [];
  for (let k = 0; k < 7; k++) spots.push({ x: 0, y: lerp(4.5, 1.25, k / 6), z: lerp(0.4, 2.1, k / 6), s: 0.11, c: k });
  for (let k = 0; k < 7; k++) spots.push({ x: 0, y: lerp(4.4, 1.35, k / 6), z: lerp(0.36, -1.95, k / 6), s: 0.11, c: k + 3 });
  return spots;
}

const HUT = { W: 1.7, D: 1.6, WH: 1.25, RISE: 0.55, OV: 0.16, OVZ: 0.14 };

function hut() {
  const { W, D, WH, RISE } = HUT, n = 6;
  return merge(
    Array.from({ length: n }, (_, k) => box(W / n + 0.005, WH, D, k % 2 ? 0xf6efe0 : 0x3f9fb8, -W / 2 + (W / n) * (k + 0.5), 0.2 + WH / 2, 0)),
    gable(W / 2, RISE, D, 0x3f9fb8, 0, 0.2 + WH, 0),
    roofSlabs({ ...HUT, WH: WH + 0.2 }, 0.22, SNOW),
    [-1, 1].map((sx) => box(0.12, 0.14, 2.3, 0x7a5236, sx * 0.62, 0.1, 0.1)),
    cyl(0.07, 0.07, 0.8, 6, 0x39435a, 0.5, 2.0, -0.35),
    cone(0.15, 0.14, 6, 0x39435a, 0.5, 2.46, -0.35),
    part(new THREE.CircleGeometry(0.42, 14).rotateX(-Math.PI / 2), 0x12304f, 0, 0.09, 1.75),
    part(new THREE.TorusGeometry(0.44, 0.09, 5, 12).rotateX(Math.PI / 2), SNOW, 0, 0.07, 1.75),
    limb([0.42, 0.1, 1.2], [0.1, 1.15, 1.72], 0.035, 0.02, 0x8a5a3a, 4),
  );
}

const hutGlow = () => merge(pane(0.62, 0.86, 0, 0.7, HUT.D / 2 + 0.012), pane(0.7, 0.4, 0, 0.95, -(HUT.D / 2 + 0.012), Math.PI), pane(0.6, 0.4, HUT.W / 2 + 0.012, 0.95, 0, Math.PI / 2), pane(0.6, 0.4, -(HUT.W / 2 + 0.012), 0.95, 0, -Math.PI / 2));

const BEAM = 19;

function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uGain: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uGain; varying vec2 vUv;
      void main(){ float f = pow(max(0.0, 1.0 - vUv.y), 1.7); gl_FragColor = vec4(vec3(1.0, 0.86, 0.52) * f * uGain, 1.0); }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}

const lighthouse = {
  key: 'lighthouse',
  onIce: true,
  r: 4,
  top: 8.2,
  sink: -0.1,
  reach: 2.6,
  obstacle: 2.6,
  pool: { r: 13, c: [0.6, 0.44, 0.2] },
  build({ group, add, glow, geo, own }) {
    const red = 0xd8413a, white = 0xf6f1e6, iron = 0x26314a;
    add(geo('tower', () => merge(
      Array.from({ length: 9 }, (_, k) => {
        const a = (k / 9) * TAU, r = 1.75 + (k % 3) * 0.3;
        return blob(0.75 + (k % 2) * 0.25, 0, k % 2 ? 0x55688c : 0x6d80a4, Math.cos(a) * r, 0.1, Math.sin(a) * r, k, k * 2, 0, 1, 0.75, 1);
      }),
      cyl(2.0, 2.5, 0.9, 11, SNOW, 0, 0.35, 0),
      [[1.5, 1.34, 1.7, red], [1.34, 1.18, 1.7, white], [1.18, 1.04, 1.6, red], [1.04, 0.92, 1.4, white]].reduce((out, [b, t, h, c]) => {
        out.parts.push(cyl(t, b, h, 14, c, 0, out.y + h / 2, 0));
        out.y += h;
        return out;
      }, { y: 0.7, parts: [] }).parts,
      cyl(1.32, 1.1, 0.22, 14, iron, 0, 7.2, 0),
      ring(1.28, 0.05, 20, iron, 0, 7.75, 0, Math.PI / 2),
      Array.from({ length: 8 }, (_, k) => cyl(0.035, 0.035, 0.5, 4, iron, Math.cos((k / 8) * TAU) * 1.28, 7.52, Math.sin((k / 8) * TAU) * 1.28)),
      cyl(0.62, 0.62, 0.14, 10, iron, 0, 7.36, 0),
      cone(1.02, 0.95, 12, red, 0, 9.05, 0),
      cone(0.62, 0.58, 12, SNOW, 0, 9.3, 0),
      ball(0.13, 0xf2c14e, 0, 9.66, 0),
      box(0.72, 1.2, 0.2, 0x4f2e1c, 0, 1.35, 1.42),
      box(0.9, 0.14, 0.3, SNOW, 0, 2.02, 1.42),
      Array.from({ length: 6 }, (_, k) => limb([Math.cos((k / 6) * TAU) * 0.62, 7.4, Math.sin((k / 6) * TAU) * 0.62], [Math.cos((k / 6) * TAU) * 0.62, 8.62, Math.sin((k / 6) * TAU) * 0.62], 0.04, 0.04, iron, 4)),
    )));
    const lampMat = glow({ twinkle: 0.04 });
    add(geo('lamp', () => merge(
      cyl(0.52, 0.52, 1.1, 12, 0xffffff, 0, 8.0, 0),
      [[2.55, 0.5], [4.2, 2.4], [5.8, 4.4]].map(([y, a]) => {
        const r = 1.52 - y * 0.082;
        return part(new THREE.BoxGeometry(0.42, 0.55, 0.12), 0xffd9a0, Math.sin(a) * r, y, Math.cos(a) * r, 0, a, 0);
      }),
    )), lampMat);
    const beam = own(beamMaterial());
    const head = new THREE.Group();
    head.position.y = 8.0;
    group.add(head);
    const shaft = geo('beam', () => new THREE.CylinderGeometry(2.7, 0.34, BEAM, 18, 1, true).translate(0, BEAM / 2, 0).rotateX(Math.PI / 2 + 0.16));
    const beams = [0, Math.PI].map((r) => {
      const m = add(shaft, beam, head);
      m.rotation.y = r;
      m.renderOrder = 12;
      m.frustumCulled = false;
      return m;
    });
    const spots = Array.from({ length: 16 }, (_, k) => ({ x: Math.cos((k / 16) * TAU) * 1.36, y: 7.28, z: Math.sin((k / 16) * TAU) * 1.36, s: 0.13, c: k }));
    for (let k = 0; k < 18; k++) {
      const t = k / 17, a = t * TAU * 2.2, r = lerp(1.6, 1.1, t);
      spots.push({ x: Math.cos(a) * r, y: lerp(1.0, 6.7, t), z: Math.sin(a) * r, s: 0.12, c: k + 1 });
    }
    return {
      spots,
      update(dt, time, k) {
        lampMat.uniforms.uColor.value.setRGB(lerp(0.05, 5.2, k), lerp(0.06, 3.7, k), lerp(0.1, 1.4, k));
        head.rotation.y += dt * 0.75 * k;
        beam.uniforms.uGain.value = 0.27 * k;
        for (const m of beams) m.visible = k > 0.01;
      },
    };
  },
};

export default {
  tree: {
    make: hoarTree,
    spots: hoarSpots,
    top: 3.92,
    topper: topper.star,
    glow: [0.3, 0.26, 0.2],
    pool: { r: 5.2, c: [0.16, 0.36, 0.42] },
  },
  house: {
    variants: PAINT.length,
    make: cabin,
    windows: cabinWindows,
    spots: () => eaveSpots(CABIN),
    chimney: [0.8, 3.85, -0.6],
    top: 2.2,
    off: [0.02, 0.03, 0.06],
    on: [3.4, 2.0, 0.65],
    pool: { r: 8.5, c: [0.5, 0.32, 0.13] },
  },
  lamp: {
    make: buoy,
    glass: () => new THREE.CylinderGeometry(0.24, 0.24, 0.52, 8).translate(0, 2.1, 0),
    top: 2.2,
    off: GLASS_OFF,
    on: WARM_ON,
    pool: { r: 7, c: [0.55, 0.36, 0.13] },
  },
  props: {
    boat: {
      make: boat, glow: boatGlow, spots: boatSpots, top: 2.6, reach: 1.7, obstacle: 1.6, big: true,
      off: [0.24, 0.3, 0.4], on: [1.7, 1.12, 0.62], twinkle: 0.05,
      pool: { r: 6.5, c: [0.5, 0.33, 0.18] },
    },
    hut: {
      make: hut, glow: hutGlow, spots: () => eaveSpots({ ...HUT, WH: HUT.WH + 0.2 }, { gableAt: [0.3, 0.65, 1], eaveAt: [0.35, 0.9], size: 0.1 }), top: 1.7, reach: 1.7, obstacle: 0,
      off: [0.02, 0.03, 0.06], on: [3.4, 2.1, 0.7],
      pool: { r: 5.4, c: [0.45, 0.3, 0.13] },
    },
  },
  loners: [null, 'hut'],
  onIce: 'boat',
  landmark: lighthouse,
  scatter: [
    { r: 0.8, count: 26, size: [0.7, 1.25], shadow: true, make: () => merge(Array.from({ length: 9 }, (_, k) => {
      const a = k * 2.4, r = 0.1 + (k % 3) * 0.12, lean = 0.22 + (k % 4) * 0.07;
      return [limb([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * (r + lean), 0.8 + (k % 3) * 0.28, Math.sin(a) * (r + lean)], 0.035, 0.02, 0x9c8a5e, 4), blob(0.07, 0, 0x6e4a2e, Math.cos(a) * (r + lean), 0.86 + (k % 3) * 0.28, Math.sin(a) * (r + lean), 0, 0, 0, 1, 2.6, 1)];
    })) },
    { r: 0.9, count: 20, size: [0.45, 1.05], shadow: true, tints: [[0.75, 0.95, 1.1], [0.9, 1, 1.05], [0.6, 0.85, 1.05]], make: () => merge([[0, 0, 0.9, 0.5], [0.62, 0.3, 0.55, 1.4], [-0.45, 0.5, 0.42, 2.3]].map(([x, z, s, a]) => box(s, s * 0.9, s, 0xb9e6fb, x, s * 0.3, z, 0.25, a, 0.18))) },
  ],
  snowman: { scarf: 0x2f8fc8, hat: () => [ball(0.3, 0xf2c230, 0, 0.26, -0.06, 1, 0.8, 1, 10, 6), cyl(0.32, 0.44, 0.06, 12, 0xf2c230, 0, 0.27, -0.12, -0.32)] },
  great: { greens: [0x14555e, 0x18656c, 0x1c757a, 0x228688, 0x2a9896] },
  life: penguins,
};
