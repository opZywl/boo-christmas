import { SNOW, WARM_ON, GLASS_OFF, box, cyl, cone, ball, ring, pane, disc, gable, roofSlabs, stripedPole, merge, conifer, coniferSpots, eaveSpots, topper } from './kit.js';
import * as THREE from 'three';

const TIERS = [
  { y: 0.62, r: 1.32, h: 1.85 },
  { y: 1.6, r: 1.04, h: 1.6 },
  { y: 2.5, r: 0.74, h: 1.4 },
];

export const COTTAGE = { W: 3.0, D: 2.6, WH: 1.8, RISE: 1.25, OV: 0.38, OVZ: 0.36 };
const WALLS = [0xd9564a, 0x4fa9c0, 0xf0cc9a, 0x9d7bd6, 0x6cb07a];
const DOORS = [0x4f2e1c, 0x24394a, 0x6d2a2a, 0x2c2440, 0x5a3a20];

function cottage(v) {
  const H = COTTAGE, { W, D, WH, RISE, OVZ } = H, hw = W / 2, trim = 0xfff1dc;
  const wall = WALLS[v % WALLS.length];
  return merge(
    box(W, WH, D, wall, 0, WH / 2, 0),
    gable(hw, RISE, D, wall, 0, WH, 0),
    roofSlabs(H, 0.34, SNOW),
    cyl(0.22, 0.22, D + OVZ * 2, 8, SNOW, 0, WH + RISE + 0.13, 0, Math.PI / 2),
    box(0.52, 1.3, 0.52, 0x8a3c2f, 0.75, 2.775, -0.5),
    box(0.7, 0.17, 0.7, SNOW, 0.75, 3.48, -0.5),
    box(0.66, 1.16, 0.1, DOORS[v % DOORS.length], 0, 0.58, D / 2 + 0.03),
    ball(0.05, 0xe7b84a, 0.2, 0.56, D / 2 + 0.1, 1, 1, 1, 6, 5),
    ring(0.2, 0.07, 12, 0x1f8a55, 0, 1.47, D / 2 + 0.07),
    ball(0.075, 0xe8384f, 0, 1.28, D / 2 + 0.13, 1, 1, 1, 6, 5),
    box(1.0, 0.12, 0.5, SNOW, 0, 0.03, D / 2 + 0.25),
    [-1, 1].map((sx) => [
      box(0.72, 0.08, 0.2, SNOW, sx * 0.9, 0.68, D / 2 + 0.08),
      box(0.05, 0.6, 0.05, trim, sx * 0.9, 1.02, D / 2 + 0.03),
      box(0.58, 0.05, 0.05, trim, sx * 0.9, 1.02, D / 2 + 0.03),
      box(0.05, 0.6, 0.05, trim, sx * (hw + 0.03), 1.02, 0.1),
      box(0.05, 0.05, 0.72, trim, sx * (hw + 0.03), 1.02, 0.1),
    ]),
  );
}

function cottageWindows() {
  const { W, D, WH } = COTTAGE, hw = W / 2;
  return merge(
    [-1, 1].map((sx) => [
      pane(0.58, 0.6, sx * 0.9, 1.02, D / 2 + 0.012),
      pane(0.72, 0.6, sx * (hw + 0.012), 1.02, 0.1, (sx * Math.PI) / 2),
    ]),
    pane(0.7, 0.6, 0, 1.02, -(D / 2 + 0.012), Math.PI),
    disc(0.2, 14, 0, WH + 0.48, D / 2 + 0.012),
  );
}

export function caneLamp() {
  const iron = 0x232733;
  return merge(
    cyl(0.15, 0.21, 0.24, 8, iron, 0, 0.12, 0),
    stripedPole(0.058, 2.08, 0.24, 8, 0xd9303f, 0xf6f2ea),
    cyl(0.11, 0.11, 0.07, 8, iron, 0, 2.35, 0),
    cyl(0.15, 0.1, 0.08, 6, iron, 0, 2.42, 0),
    cone(0.24, 0.22, 6, iron, 0, 2.97, 0),
    ball(0.12, SNOW, 0, 3.06, 0, 1.2, 0.6, 1.2),
  );
}

export default {
  tree: {
    make: () => conifer({ tiers: TIERS, greens: [0x1a6b4b, 0x208059, 0x279668] }),
    spots: () => coniferSpots(TIERS, [6, 5, 4]),
    top: 3.9,
    topper: topper.star,
    pool: { r: 5.2, c: [0.34, 0.24, 0.12] },
  },
  house: {
    variants: WALLS.length,
    make: cottage,
    windows: cottageWindows,
    spots: () => eaveSpots(COTTAGE),
    chimney: [0.75, 3.62, -0.5],
    top: 2.2,
    off: [0.02, 0.03, 0.06],
    on: [3.3, 1.9, 0.6],
    pool: { r: 8.5, c: [0.5, 0.3, 0.1] },
  },
  lamp: {
    make: caneLamp,
    glass: () => new THREE.CylinderGeometry(0.33, 0.16, 0.42, 6).translate(0, 2.65, 0),
    top: 2.7,
    off: GLASS_OFF,
    on: WARM_ON,
    pool: { r: 7, c: [0.55, 0.36, 0.13] },
  },
  great: { greens: [0x15624a, 0x196f51, 0x1e7d59, 0x238b61, 0x299a6a] },
};
