// The tiny planet: procedural terrain, everything standing on it, and the lit/unlit state of it all.
import * as THREE from 'three';
import { CFG, nightParams } from './config.js';
import { U, glowMaterial, poolMaterial, poolGeometry, RENDER_ORDER } from './materials.js';
import {
  RNG, makeNoise3D, mulberry32, hashStr, fbm, anyTangent, offsetOnSphere, quatFromUpYaw, quatFromUpForward,
  clamp, smoothstep, lerp, TAU, starGeometry, easeOutBack, easeInOutCubic, tangentToward, canvasTexture,
} from './utils.js';
import { KITS } from './scenery/index.js';
import { makePresent } from './presents.js';
import { groundMaterial } from './scenery/ground.js';
import { GREAT, conifer } from './scenery/kit.js';
import { snowmanGeometry } from './scenery/snowman.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const IDENT_Q = new THREE.Quaternion();

// ------------------------------------------------------------------ shared geometry (built once)

export const GT_THRESHOLDS = [0.16, 0.34, 0.52, 0.7, 0.88];

const TREE_GLOW = [0.75, 0.6, 0.3];
const WAVE_SPEED = 1.35;
const WAVE_END = 3.7;
const GEO = {};

function caneGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.95, 0), new THREE.Vector3(0.05, 1.22, 0),
    new THREE.Vector3(0.24, 1.36, 0), new THREE.Vector3(0.43, 1.24, 0), new THREE.Vector3(0.47, 1.05, 0),
  ]);
  return new THREE.TubeGeometry(curve, 26, 0.075, 7, false);
}

function geo(name, make) {
  return GEO[name] || (GEO[name] = make());
}

// ------------------------------------------------------------------ world

export class World {
  constructor(scene, seed, night = 1) {
    this.scene = scene;
    this.seed = String(seed);
    this.night = night;
    this.params = nightParams(night, this.seed);
    this.biome = this.params.biome;
    this.biomeKey = this.params.biomeKey;
    this.kit = KITS[this.biomeKey];
    // The planet is a different size each night. Everything else reads CFG.R when it needs it, so
    // making a world is what sets it. (There is only ever one world at a time.)
    CFG.R = this.params.radius;
    this.rng = new RNG(this.seed + ':layout:' + night);
    this.noise = makeNoise3D(mulberry32(hashStr(this.seed + ':terrain:' + night)));
    this.noiseOff = (hashStr(this.seed + ':off:' + night) % 1000) / 10;

    this.group = new THREE.Group();
    scene.add(this.group);
    this.disposables = [];

    this.lightables = [];
    this.decor = [];
    this.active = new Set();
    this.litCount = 0;
    this.flats = [];
    this.ponds = [];
    this.placed = [];
    this.obstacles = [];
    this.burrows = [];
    this.smoke = []; // lit houses puff from here; the game spawns the particles

    this.onGreatTier = null; // (tierIndex) => void

    this._layout();
    this._buildTerrain();
    this._buildObjects();
    this._cluster();
  }

  /**
   * Group the things that can be lit into neighbourhoods (a village, a grove, a lone snowman), so
   * the screen-edge pointers can say "five dark things over there" rather than point at each one.
   */
  _cluster() {
    const L = this.lightables;
    const link = Math.cos(6.2 / CFG.R), reach = Math.cos(10.5 / CFG.R);
    this.clusters = [];
    for (const o of L) o.cluster = -1;
    for (let i = 0; i < L.length; i++) {
      if (L[i].cluster >= 0) continue;
      const id = this.clusters.length, seed = L[i].n, members = [L[i]];
      L[i].cluster = id;
      // grow outward through near neighbours, without straying too far from where we started
      for (let k = 0; k < members.length; k++) {
        const a = members[k].n;
        for (const o of L) {
          if (o.cluster >= 0 || o.n.dot(a) < link || o.n.dot(seed) < reach) continue;
          o.cluster = id;
          members.push(o);
        }
      }
      this.clusters.push({ id, members, unlit: 0, un: new THREE.Vector3(), dot: 0, near: false });
    }
  }

  get spirit() {
    return this.lightables.length ? this.litCount / this.lightables.length : 0;
  }

  get shown() {
    return this.params.classic ? this.spirit : Math.round(this.spirit * 100) / 100;
  }

  // ---------------------------------------------------------------- heights

  baseHeight(n) {
    const o = this.noiseOff, T = this.biome.terrain;
    // hills stay the same size on the ground however big the planet is; the biome sets how tall and how busy
    const f = (CFG.R / 30) * T.freq, f1 = 1.55 * f, f2 = 5.5 * f;
    let h = fbm(this.noise, n.x * f1 + o, n.y * f1 + 1.3, n.z * f1 + 9.1, 3) * 3.4 * T.amp;
    h += fbm(this.noise, n.x * f2 + 3.3, n.y * f2 + o, n.z * f2, 2) * 0.55 * Math.sqrt(T.amp);
    return h;
  }

  heightAt(n) {
    let h = this.baseHeight(n);
    for (let i = 0; i < this.flats.length; i++) {
      const f = this.flats[i];
      const dot = n.dot(f.n);
      if (dot < f.cosMax) continue;
      const d = Math.acos(Math.min(1, dot)) * CFG.R;
      const w = 1 - smoothstep(f.r, f.r + f.blend, d);
      h = lerp(h, f.level, w);
    }
    return h;
  }

  /** World position on the snow at unit direction n, lifted by `lift`. */
  surface(n, lift = 0, out = new THREE.Vector3()) {
    return out.copy(n).multiplyScalar(CFG.R + this.heightAt(n) + lift);
  }

  // ---------------------------------------------------------------- layout

  _reserve(n, r) {
    this.placed.push({ n: n.clone(), r });
  }

  _free(n, r) {
    for (let i = 0; i < this.placed.length; i++) {
      const p = this.placed[i];
      if (Math.acos(clamp(n.dot(p.n), -1, 1)) * CFG.R < r + p.r) return false;
    }
    return true;
  }

  _findFree(r, { minPole = 0, minStart = 0 } = {}, tries = 260) {
    const n = new THREE.Vector3();
    for (let i = 0; i < tries; i++) {
      this.rng.onSphere(n);
      if (minPole && Math.acos(clamp(n.dot(this.pole), -1, 1)) * CFG.R < minPole) continue;
      if (minStart && Math.acos(clamp(n.dot(this.start), -1, 1)) * CFG.R < minStart) continue;
      if (this._free(n, r)) return n.clone();
    }
    return null;
  }

  _addFlat(n, r, blend, level, pond = false) {
    this.flats.push({ n: n.clone(), r, blend, level, pond, cosMax: Math.cos(Math.min(Math.PI, (r + blend) / CFG.R)) });
  }

  _layout() {
    const rng = this.rng, P = this.params;
    this.pole = new THREE.Vector3(0, 1, 0);
    const ex = new THREE.Vector3(1, 0, 0), ez = new THREE.Vector3(0, 0, 1);
    this.start = offsetOnSphere(this.pole, ex, ez, rng.range(0, TAU), 16.5 / CFG.R);
    this.startUp = tangentToward(this.start, this.pole); // "up the screen" at the start = toward the Great Tree
    this._reserve(this.pole, 7.6);
    this._reserve(this.start, 3.2);
    this._addFlat(this.pole, 6.5, 6, this.baseHeight(this.pole) + 0.35);

    this.trees = [];
    this.houses = [];
    this.lamps = [];
    this.snowmen = [];
    this.canes = [];
    this.lumps = [];
    this.props = [];
    this.landmark = null;

    // frozen ponds
    for (let i = 0; i < P.ponds; i++) {
      const n = this._findFree(9, { minPole: 17, minStart: 13 });
      if (!n) continue;
      const r = rng.range(P.pondR[0], P.pondR[1]);
      this.ponds.push({ n, r });
      this._reserve(n, r + 0.4);
      this._addFlat(n, r - 0.4, 2.6, this.baseHeight(n) - 0.9, true);
    }

    // a single lamp already burning beside the start, so you can see what "lit" means
    {
      const side = new THREE.Vector3().crossVectors(this.startUp, this.start); // screen-right at the start
      const n = offsetOnSphere(this.start, this.startUp, side, -1.3, 2.35 / CFG.R);
      this.lamps.push({ n, yaw: 0, pilot: true });
      this._reserve(n, 1.0);
    }

    // villages: a ring of cottages around a plaza lamp
    for (let v = 0; v < P.villages; v++) {
      const c = this._findFree(9.6, { minPole: 18, minStart: 10 });
      if (!c) continue;
      this._addFlat(c, 7.8, 4, this.baseHeight(c));
      const t1 = anyTangent(c), t2 = new THREE.Vector3().crossVectors(c, t1);
      const nH = rng.int(3, 4);
      const a0 = rng.range(0, TAU);
      for (let k = 0; k < nH; k++) {
        const b = a0 + (k / nH) * TAU + rng.range(-0.2, 0.2);
        const n = offsetOnSphere(c, t1, t2, b, 5.3 / CFG.R);
        const fwd = tangentToward(n, c);
        this.houses.push({ n, fwd, variant: rng.int(0, 4) });
        this._reserve(n, 2.7);
        // candy canes flanking the door
        const right = new THREE.Vector3().crossVectors(n, fwd);
        for (const sx of [-1, 1]) {
          const cn = n.clone().addScaledVector(fwd, 2.1 / CFG.R).addScaledVector(right, (sx * 0.95) / CFG.R).normalize();
          this.canes.push({ n: cn, yaw: rng.range(0, TAU), s: rng.range(0.8, 1.05) });
        }
      }
      this.lamps.push({ n: c.clone(), yaw: rng.range(0, TAU) });
      this._reserve(c, 1.1);
      const extra = rng.int(1, 2);
      for (let k = 0; k < extra; k++) {
        const b = a0 + ((k * 2 + 0.5) / nH) * TAU;
        const n = offsetOnSphere(c, t1, t2, b, 8.2 / CFG.R);
        if (this._free(n, 1.0)) { this.lamps.push({ n, yaw: rng.range(0, TAU) }); this._reserve(n, 1.0); }
      }
    }

    // groves
    for (let g = 0; g < P.groves; g++) {
      const c = this._findFree(4.2, { minPole: 12.5, minStart: 5.5 });
      if (!c) continue;
      const t1 = anyTangent(c), t2 = new THREE.Vector3().crossVectors(c, t1);
      const cnt = rng.int(4, 7);
      for (let k = 0; k < cnt; k++) {
        for (let tries = 0; tries < 14; tries++) {
          const n = offsetOnSphere(c, t1, t2, rng.range(0, TAU), rng.range(0.5, 5.2) / CFG.R);
          if (!this._free(n, 1.3)) continue;
          this.trees.push({ n, yaw: rng.range(0, TAU), scale: rng.range(0.82, 1.38) });
          this._reserve(n, 1.3);
          break;
        }
      }
    }
    // loners
    for (let i = 0; i < P.loners; i++) {
      const n = this._findFree(1.8, { minPole: 10.5, minStart: 4.5 });
      if (!n) continue;
      const spot = { n, yaw: rng.range(0, TAU), scale: rng.range(0.8, 1.3) };
      const kinds = this.kit.loners, kind = kinds && kinds[i % kinds.length];
      if (kind) this.props.push({ ...spot, kind });
      else this.trees.push(spot);
      this._reserve(n, 1.3);
    }
    // snowmen
    for (let i = 0; i < P.snowmen; i++) {
      const n = this._findFree(2.3, { minPole: 11.5, minStart: 6 });
      if (!n) continue;
      const fwd = anyTangent(n).applyAxisAngle(n, rng.range(0, TAU));
      this.snowmen.push({ n, fwd });
      this._reserve(n, 1.3);
    }
    // stray lamps
    for (let i = 0; i < P.lamps; i++) {
      const n = this._findFree(2.2, { minPole: 11, minStart: 6 });
      if (!n) continue;
      this.lamps.push({ n, yaw: rng.range(0, TAU) });
      this._reserve(n, 1.0);
    }
    // humbug burrows, well away from where you start
    for (let i = 0; i < P.burrows; i++) {
      const n = this._findFree(3.4, { minPole: 15, minStart: 24 });
      if (!n) continue;
      this.burrows.push({ n, closed: false, gift: null, grow: 1 });
      this._reserve(n, 2.2);
    }
    // snow drifts (pure decoration)
    for (let i = 0; i < P.lumps; i++) {
      const n = this._findFree(0.9, { minPole: 9, minStart: 3 }, 30);
      if (!n) continue;
      this.lumps.push({ n, yaw: rng.range(0, TAU), s: rng.range(0.35, 1.0) });
    }
    this._dress();
  }

  _dress() {
    const K = this.kit, rng = new RNG(this.seed + ':dress:' + this.night);
    const main = this.rng;
    this.rng = rng;
    const lakes = this.ponds.slice().sort((a, b) => b.r - a.r);
    const M = K.landmark;
    if (M) {
      const lake = M.onIce ? lakes.shift() : null;
      const n = lake ? lake.n : this._findFree(M.r, { minPole: 15, minStart: 12 }) || this._findFree(M.r * 0.8, { minPole: 12, minStart: 9 }, 600);
      if (n) {
        this.landmark = { n: n.clone(), yaw: rng.range(0, TAU), def: M };
        if (!lake) {
          this._reserve(n, M.r);
          this._addFlat(n, M.r * 0.8, 3, this.baseHeight(n));
          const clear = Math.cos((M.r + 0.6) / CFG.R);
          this.lumps = this.lumps.filter((l) => l.n.dot(n) < clear);
        }
      }
    }
    if (K.onIce) {
      for (const lake of lakes) {
        const t1 = anyTangent(lake.n), t2 = new THREE.Vector3().crossVectors(lake.n, t1);
        const n = offsetOnSphere(lake.n, t1, t2, rng.range(0, TAU), (lake.r * rng.range(0, 0.3)) / CFG.R);
        this.props.push({ kind: K.onIce, n, yaw: rng.range(0, TAU), scale: rng.range(0.9, 1.15) });
      }
    }
    this.scatter = [];
    for (const def of K.scatter || []) {
      const count = Math.round(def.count * this.params.area), spots = [];
      for (let i = 0; i < count; i++) {
        const n = this._findFree(def.r, { minPole: def.minPole || 8.5, minStart: 3 }, 24);
        if (n) spots.push({ n, yaw: rng.range(0, TAU), s: rng.range(def.size[0], def.size[1]), t: rng.int(0, 99) });
      }
      this.scatter.push({ def, spots });
    }
    this.rng = main;
  }

  // ---------------------------------------------------------------- terrain

  _buildTerrain() {
    const B = this.biome;
    const N = Math.min(104, Math.round((76 * CFG.R) / 30)); // keep the grid the same size on the ground
    const per = (N + 1) * (N + 1);
    const count = per * 6;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const ice = new Float32Array(count);
    const rock = new Float32Array(count);
    const idx = new Uint32Array(N * N * 6 * 6);
    const faces = [
      [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1)],
      [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1)],
      [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)],
      [new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0)],
      [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)],
      [new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)],
    ];
    const d = new THREE.Vector3(), dx = new THREE.Vector3(), dy = new THREE.Vector3(), nn = new THREE.Vector3();
    const up = new THREE.Vector3();
    // one ring of samples past each edge, so normals can come from neighbours and still match across faces
    const M = N + 3, grid = new Float32Array(M * M * 3), high = new Float32Array(M * M);
    let vi = 0, ii = 0;
    for (let f = 0; f < 6; f++) {
      const [fwd, right] = faces[f];
      up.crossVectors(fwd, right);
      const base = f * per;
      for (let j = 0; j < M; j++) {
        for (let i = 0; i < M; i++) {
          const a = Math.tan((((i - 1) / N) * 2 - 1) * (Math.PI / 4));
          const b = Math.tan((((j - 1) / N) * 2 - 1) * (Math.PI / 4));
          d.copy(fwd).addScaledVector(right, a).addScaledVector(up, b).normalize();
          const k = j * M + i, h = (high[k] = this.heightAt(d));
          d.multiplyScalar(CFG.R + h).toArray(grid, k * 3);
        }
      }
      for (let j = 0; j <= N; j++) {
        for (let i = 0; i <= N; i++) {
          const k = (j + 1) * M + i + 1, h = high[k];
          dx.fromArray(grid, (k + 1) * 3).sub(_v.fromArray(grid, (k - 1) * 3));
          dy.fromArray(grid, (k + M) * 3).sub(_v.fromArray(grid, (k - M) * 3));
          d.fromArray(grid, k * 3).toArray(pos, vi * 3);
          nn.crossVectors(dx, dy).normalize();
          d.normalize();
          if (nn.dot(d) < 0) nn.negate();
          nn.toArray(nor, vi * 3);
          // colour: cool snow with gentle variation, bluer in the dips; ice on the ponds
          let iceW = 0;
          for (const pond of this.ponds) {
            const dist = Math.acos(clamp(d.dot(pond.n), -1, 1)) * CFG.R;
            iceW = Math.max(iceW, 1 - smoothstep(pond.r - 0.9, pond.r - 0.2, dist));
          }
          const shade = 0.9 + 0.1 * fbm(this.noise, d.x * 9, d.y * 9, d.z * 9, 2) + clamp(h * 0.035, -0.06, 0.06);
          col[vi * 3] = B.snow[0] * shade; col[vi * 3 + 1] = B.snow[1] * shade; col[vi * 3 + 2] = B.snow[2] * shade;
          // bare rock shows through where it is too steep for snow to settle; the shader draws its ragged edge
          rock[vi] = B.rock ? smoothstep(0.02, 0.13, 1 - nn.dot(d)) : 0;
          ice[vi] = iceW;
          vi++;
        }
      }
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const a = base + j * (N + 1) + i, b = a + 1, dd = a + (N + 1), c = dd + 1;
          idx[ii++] = a; idx[ii++] = b; idx[ii++] = c;
          idx[ii++] = a; idx[ii++] = c; idx[ii++] = dd;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aIce', new THREE.BufferAttribute(ice, 1));
    g.setAttribute('aRock', new THREE.BufferAttribute(rock, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();

    const { mat, uniforms } = groundMaterial(this.biomeKey, B);
    this.ground = uniforms;
    this.terrain = new THREE.Mesh(g, mat);
    this.terrain.receiveShadow = true;
    this.terrain.renderOrder = RENDER_ORDER.terrain;
    this.group.add(this.terrain);
    this.disposables.push(g, mat);
  }

  // ---------------------------------------------------------------- objects

  _addBulb(pos, size, ci) {
    this.bulbP.push(pos.clone());
    this.bulbS.push(size);
    this.bulbC.push(ci);
    return this.bulbP.length - 1;
  }

  _addPool(n, radius, color) {
    this.poolN.push(n.clone());
    this.poolR.push(radius);
    this.poolC.push(color);
    return this.poolN.length - 1;
  }

  _addSpots(spots, matrix, k = 1, shift = 0) {
    const b0 = this.bulbP.length;
    for (const p of spots) this._addBulb(_v.set(p.x, p.y, p.z).applyMatrix4(matrix), p.s * k, (p.c + shift) % CFG.bulbColors.length);
    return [b0, this.bulbP.length];
  }

  _buildProps(kitGeo) {
    this.propKinds = {};
    const kinds = this.kit.props || {};
    for (const p of this.props) (this.propKinds[p.kind] ??= { def: kinds[p.kind], items: [] }).items.push(p);
    for (const [kind, G] of Object.entries(this.propKinds)) {
      const { def: D, items } = G;
      G.mat = glowMaterial({ twinkle: D.twinkle ?? 0.1 });
      G.body = new THREE.InstancedMesh(kitGeo(kind, D.make), this.flatMat, items.length);
      G.body.castShadow = true;
      G.body.receiveShadow = true;
      G.glow = new THREE.InstancedMesh(kitGeo(kind + 'Glow', D.glow), G.mat, items.length);
      G.glow.frustumCulled = !D.lift;
      this.group.add(G.body, G.glow);
      this.disposables.push(G.mat);
      const spots = kitGeo(kind + 'Spots', D.spots || (() => []));
      items.forEach((p, i) => {
        const scale = p.scale * (D.scale || 1);
        const o = {
          id: this.lightables.length, type: 'prop', kind, def: D, n: p.n, idx: i, scale, reach: D.reach || 1.35, big: !!D.big,
          tint: D.tints ? D.tints[(i + this.night) % D.tints.length] : null,
          base: this.surface(p.n, -0.06), quat: quatFromUpYaw(p.n, p.yaw), rise: 0, phase: i * 1.7,
          lit: false, anim: 0, target: 0, wob: 0, wobV: 0, gnaw: 0, claimed: null,
        };
        o.pos = o.base;
        _m.compose(o.base, o.quat, _s.setScalar(scale));
        G.body.setMatrixAt(i, _m);
        G.glow.setMatrixAt(i, _m);
        o.bulbs = this._addSpots(spots, _m, 1, i);
        o.pool = this._addPool(p.n, D.pool.r * p.scale, D.pools ? D.pools[(i + this.night) % D.pools.length] : D.pool.c);
        o.top = new THREE.Vector3(0, D.top, 0).applyMatrix4(_m);
        this._glowProp(o, 0);
        if (this.params.classic && kind === this.kit.onIce) this.decor.push(o);
        else this.lightables.push(o);
        if (D.obstacle) this.obstacles.push({ n: p.n, r: D.obstacle });
        items[i] = o;
      });
    }
  }

  _glowProp(o, k) {
    const D = o.def, t = o.tint;
    const at = (i) => lerp(D.off[i] * (t && D.tintOff ? t[i] : 1), D.on[i] * (t ? t[i] : 1), k);
    this.propKinds[o.kind].glow.setColorAt(o.idx, _c.setRGB(at(0), at(1), at(2)));
  }

  _moveProp(o, time) {
    const D = o.def, G = this.propKinds[o.kind];
    const sy = o.scale * (1 + o.wob * 0.2), sxz = o.scale * (1 - o.wob * 0.1);
    _m.compose(o.base, o.quat, _s.set(sxz, sy, sxz));
    G.body.setMatrixAt(o.idx, _m);
    if (D.lift) {
      const up = easeInOutCubic(o.anim) * D.lift * o.scale;
      const bob = up > 0 ? Math.sin(time * 0.9 + o.phase) * 0.22 * o.anim : 0;
      _q.setFromAxisAngle(_v2.set(Math.cos(o.phase), 0, Math.sin(o.phase)), Math.sin(time * 0.7 + o.phase) * 0.1 * o.anim);
      _m.compose(_v.copy(o.base).addScaledVector(o.n, up + bob), _q.premultiply(o.quat), _s.set(sxz, sy, sxz));
    }
    G.glow.setMatrixAt(o.idx, _m);
    this._dirty.props = true;
  }

  _buildLandmark() {
    const spot = this.landmark;
    if (!spot) return;
    const D = spot.def, group = new THREE.Group();
    this.surface(spot.n, D.sink ?? -0.12, group.position);
    quatFromUpYaw(spot.n, spot.yaw, group.quaternion);
    this.group.add(group);
    const extras = [];
    const add = (geometry, material = this.flatMat, parent = group) => {
      const mesh = new THREE.Mesh(geometry, material);
      if (material === this.flatMat) mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const glow = (opts) => {
      const m = glowMaterial(opts);
      extras.push(m);
      return m;
    };
    const kitGeo = (name, make) => geo(this.biomeKey + ':mark:' + name, make);
    const mark = D.build({ group, add, glow, geo: kitGeo, own: (x) => { extras.push(x); return x; }, world: this });
    group.updateMatrixWorld(true);
    const o = {
      id: this.lightables.length, type: 'landmark', kind: D.key, n: spot.n, group, mark, big: true, reach: D.reach || 2.4,
      pos: group.position.clone(), base: group.position.clone(), quat: group.quaternion.clone(),
      lit: false, anim: 0, target: 0, wob: 0, wobV: 0, gnaw: 0, claimed: null,
    };
    o.bulbs = this._addSpots(mark.spots || [], group.matrixWorld, 1, 0);
    o.pool = this._addPool(spot.n, D.pool.r, D.pool.c);
    o.top = new THREE.Vector3(0, D.top, 0).applyMatrix4(group.matrixWorld);
    if (this.params.classic) this.decor.push(o);
    else this.lightables.push(o);
    this.landmark = o;
    this.disposables.push(...extras);
    this.obstacles.push({ n: spot.n, r: D.obstacle || 2.2 });
  }

  _buildScatter(kitGeo) {
    this.scatter.forEach(({ def, spots }, k) => {
      if (!spots.length) return;
      const mesh = new THREE.InstancedMesh(kitGeo('scatter' + k, def.make), this.flatMat, spots.length);
      spots.forEach((p, i) => {
        _m.compose(this.surface(p.n, def.sink ?? -0.05, _v), quatFromUpYaw(p.n, p.yaw, _q), _s.setScalar(p.s));
        mesh.setMatrixAt(i, _m);
        const t = def.tints ? def.tints[p.t % def.tints.length] : [1, 1, 1];
        mesh.setColorAt(i, _c.setRGB(t[0], t[1], t[2]));
      });
      mesh.castShadow = !!def.shadow;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    });
  }

  _buildObjects() {
    const rng = new RNG(this.seed + ':objects:' + this.night);
    this.bulbP = []; this.bulbS = []; this.bulbC = [];
    this.poolN = []; this.poolR = []; this.poolC = [];
    const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0 });
    this.disposables.push(flatMat);
    this.flatMat = flatMat;
    const mkId = () => this.lightables.length;

    // ---- trees
    const K = this.kit, kitGeo = (name, make) => geo(this.biomeKey + ':' + name, make);
    const T = K.tree, treeSpots = kitGeo('treeSpots', T.spots);
    this.treeMesh = new THREE.InstancedMesh(kitGeo('tree', T.make), flatMat, Math.max(1, this.trees.length));
    this.treeMesh.castShadow = true;
    this.treeMesh.receiveShadow = true;
    this.treeMesh.count = this.trees.length;
    this.group.add(this.treeMesh);
    this.starSpots = [];
    this.trees.forEach((t, i) => {
      const o = {
        id: mkId(), type: 'tree', n: t.n, idx: i, scale: t.scale, reach: 1.35, tint: T.tints ? T.tints[i % T.tints.length] : this.biome.tree,
        base: this.surface(t.n, -0.06), quat: quatFromUpYaw(t.n, t.yaw),
        lit: false, anim: 0, target: 0, wob: 0, wobV: 0, gnaw: 0, claimed: null,
      };
      o.pos = o.base;
      _m.compose(o.base, o.quat, _s.setScalar(t.scale));
      this.treeMesh.setMatrixAt(i, _m);
      this.treeMesh.setColorAt(i, _c.setRGB(o.tint[0], o.tint[1], o.tint[2]));
      o.bulbs = this._addSpots(treeSpots, _m, Math.sqrt(t.scale), i);
      o.star = this.starSpots.length;
      this.starSpots.push({ pos: new THREE.Vector3(0, T.top + 0.16, 0).applyMatrix4(_m), quat: o.quat, s: 0.3 * Math.sqrt(t.scale) });
      o.pool = this._addPool(t.n, T.pool.r * t.scale, T.pool.c);
      o.top = new THREE.Vector3(0, T.top * 0.6, 0).applyMatrix4(_m);
      this.lightables.push(o);
    });

    // ---- houses
    const H = K.house, houseSpots = kitGeo('houseSpots', H.spots);
    this.winMat = glowMaterial({ twinkle: 0.07 });
    this.winMesh = new THREE.InstancedMesh(kitGeo('houseWin', H.windows), this.winMat, Math.max(1, this.houses.length));
    this.winMesh.count = this.houses.length;
    this.group.add(this.winMesh);
    this.disposables.push(this.winMat);
    this.houses.forEach((h, i) => {
      const v = h.variant % H.variants;
      const mesh = new THREE.Mesh(kitGeo('house' + v, () => H.make(v)), flatMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.surface(h.n, -0.1, mesh.position);
      quatFromUpForward(h.n, h.fwd, mesh.quaternion);
      mesh.updateMatrix();
      this.group.add(mesh);
      this.winMesh.setMatrixAt(i, mesh.matrix);
      this.winMesh.setColorAt(i, _c.setRGB(H.off[0], H.off[1], H.off[2]));
      const o = {
        id: mkId(), type: 'house', n: h.n, idx: i, mesh, pos: mesh.position.clone(), reach: 2.7,
        lit: false, anim: 0, target: 0, wob: 0, wobV: 0, gnaw: 0, claimed: null, smokeT: rng.range(0, 1),
      };
      o.bulbs = this._addSpots(houseSpots, mesh.matrix, 1, i);
      o.pool = this._addPool(h.n, H.pool.r, H.pool.c);
      o.chimney = new THREE.Vector3(...H.chimney).applyMatrix4(mesh.matrix);
      o.top = new THREE.Vector3(0, H.top, 0).applyMatrix4(mesh.matrix);
      this.lightables.push(o);
      this.obstacles.push({ n: h.n, r: 2.5 });
    });

    // ---- lamps
    const L = K.lamp;
    this.lampMesh = new THREE.InstancedMesh(kitGeo('lamp', L.make), flatMat, Math.max(1, this.lamps.length));
    this.lampMesh.castShadow = true;
    this.lampMesh.count = this.lamps.length;
    this.glassMat = glowMaterial({ twinkle: L.twinkle ?? 0.1 });
    this.glassMesh = new THREE.InstancedMesh(kitGeo('lampGlass', L.glass), this.glassMat, Math.max(1, this.lamps.length));
    this.glassMesh.count = this.lamps.length;
    this.group.add(this.lampMesh, this.glassMesh);
    this.disposables.push(this.glassMat);
    this.lamps.forEach((l, i) => {
      const base = this.surface(l.n, -0.04);
      const q = quatFromUpYaw(l.n, l.yaw);
      _m.compose(base, q, _s.setScalar(1));
      this.lampMesh.setMatrixAt(i, _m);
      this.lampMesh.setColorAt(i, _c.setRGB(1, 1, 1));
      this.glassMesh.setMatrixAt(i, _m);
      this.glassMesh.setColorAt(i, _c.setRGB(L.off[0], L.off[1], L.off[2]));
      const pool = this._addPool(l.n, L.pool.r, L.pool.c);
      const top = new THREE.Vector3(0, L.top, 0).applyMatrix4(_m);
      if (l.pilot) {
        this.pilot = { type: 'lamp', idx: i, pool, n: l.n, pos: base, top };
        return;
      }
      this.lightables.push({
        id: mkId(), type: 'lamp', n: l.n, idx: i, pos: base, top, pool, bulbs: [0, 0], reach: 0.85,
        lit: false, anim: 0, target: 0, wob: 0, wobV: 0, gnaw: 0, claimed: null,
      });
    });

    // ---- snowmen
    const snowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    this.disposables.push(snowMat);
    const S = snowmanGeometry(K);
    this.snowmen.forEach((sm) => {
      const g = new THREE.Group();
      this.surface(sm.n, -0.08, g.position);
      quatFromUpForward(sm.n, sm.fwd, g.quaternion);
      const add = (name, parent) => {
        const m = new THREE.Mesh(kitGeo('snow:' + name, S[name]), snowMat);
        m.castShadow = true;
        parent.add(m);
        return m;
      };
      const body = add('body', g);
      const head = add('head', body);
      head.position.set(0, 1.92, 0);
      const armL = add('arm', body), armR = add('arm', body);
      armL.position.set(-0.4, 1.38, 0); armR.position.set(0.4, 1.38, 0);
      armL.rotation.z = 1.0; armR.rotation.z = -1.0;
      const scarf = add('scarf', body);
      scarf.position.set(0, 1.63, 0);
      scarf.scale.setScalar(0.001);
      g.updateMatrixWorld(true);
      this.group.add(g);
      const o = {
        id: mkId(), type: 'snowman', n: sm.n, group: g, body, head, armL, armR, scarf, fwd: sm.fwd, pos: g.position.clone(), reach: 1.35,
        lit: false, anim: 0, target: 0, wob: 0, wobV: 0, gnaw: 0, claimed: null, cool: rng.range(0.5, 2), phase: rng.range(0, TAU),
      };
      // a sash of fairy lights across the chest
      const b0 = this.bulbP.length;
      for (let k = 0; k < 6; k++) {
        const t = k / 5;
        _v.set(lerp(-0.36, 0.34, t), lerp(1.52, 0.98, t), 0.44 - Math.abs(t - 0.5) * 0.3).applyMatrix4(g.matrixWorld);
        this._addBulb(_v, 0.085, k % CFG.bulbColors.length);
      }
      o.bulbs = [b0, this.bulbP.length];
      o.pool = this._addPool(sm.n, 5.0, [0.2, 0.3, 0.42]);
      o.top = new THREE.Vector3(0, 1.9, 0).applyMatrix4(g.matrixWorld);
      o.hand = new THREE.Vector3(0.75, 1.9, 0.2).applyMatrix4(g.matrixWorld);
      this.lightables.push(o);
    });

    this._buildProps(kitGeo);
    this._buildLandmark();
    this._buildScatter(kitGeo);
    this.life = K.life ? K.life(this, new RNG(this.seed + ':life:' + this.night), kitGeo) : null;

    // ---- the Great Tree at the pole
    {
      const g = conifer({ tiers: GREAT.tiers, trunkR: 0.95, trunkH: 2.1, seg: 14, ...K.great });
      // its own material: the tree fades to a ghostly outline when it gets between the camera and Boo
      this.greatMat = flatMat.clone();
      this.greatMat.transparent = true;
      this.disposables.push(this.greatMat);
      const mesh = new THREE.Mesh(g, this.greatMat);
      this.surface(this.pole, -0.2, mesh.position);
      quatFromUpYaw(this.pole, 0, mesh.quaternion);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.updateMatrix();
      this.group.add(mesh);
      this.disposables.push(g);
      const tiers = [];
      GREAT.tiers.forEach((tier, ti) => {
        const b0 = this.bulbP.length;
        const cnt = GREAT.bulbs[ti];
        const offA = rng.range(0, TAU);
        for (let k = 0; k < cnt; k++) {
          const a = offA + (k / cnt) * TAU;
          const rr = tier.r * 0.87 + 0.1, yy = tier.y + tier.h * 0.13;
          _v.set(Math.cos(a) * rr, yy, Math.sin(a) * rr).applyMatrix4(mesh.matrix);
          this._addBulb(_v, 0.26, (k + ti) % CFG.bulbColors.length);
        }
        tiers.push({ bulbs: [b0, this.bulbP.length], anim: 0, on: false });
      });
      this.starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.36, 0.1), fog: false });
      const star = new THREE.Mesh(geo('bigStar', () => starGeometry(1.25, 0.56, 0.36)), this.starMat);
      star.position.set(0, GREAT.top + 1.0, 0).applyMatrix4(mesh.matrix);
      star.quaternion.copy(mesh.quaternion);
      this.group.add(star);
      this.disposables.push(this.starMat);
      // a beam of light from the star, switched on when the planet is fully lit
      this.beamMat = new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uGain: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying float vFace;
          void main(){
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vFace = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz)));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uGain; varying vec2 vUv; varying float vFace;
          void main(){
            // clamp: interpolated vUv.y can land a hair above 1.0 at the beam's tip, and pow() of a
            // negative base is NaN, which bloom then smears into a black block across the frame
            float fade = pow(max(0.0, 1.0 - vUv.y), 1.6);
            float shimmer = 0.75 + 0.25 * sin(vUv.y * 40.0 - uTime * 9.0 + sin(vUv.x * 12.566) * 2.0);
            gl_FragColor = vec4(vec3(1.7, 1.12, 0.42) * fade * shimmer * smoothstep(0.05, 1.0, vFace) * uGain, 1.0);
          }`,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 0.55, 70, 32, 1, true).translate(0, 35, 0), this.beamMat);
      beam.position.copy(star.position);
      beam.quaternion.copy(mesh.quaternion);
      beam.visible = false;
      beam.renderOrder = 13;
      this.group.add(beam);
      this.beam = beam;
      this.disposables.push(this.beamMat, beam.geometry);
      const pool = this._addPool(this.pole, 17, [0.55, 0.4, 0.2]);
      this.great = {
        mesh, tiers, star, starAnim: 0, starTarget: 0, pool, level: 0,
        top: star.position.clone(), n: this.pole.clone(), pos: mesh.position.clone(), spin: 0, fade: 1,
      };
      this.obstacles.push({ n: this.pole, r: 3.6 });

      // presents heaped under it
      const giftGeo = geo('gift', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
      const giftMat = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x000000 });
      this.disposables.push(giftMat);
      const gifts = new THREE.InstancedMesh(giftGeo, giftMat, 11);
      const giftCols = [0xe8384f, 0x2fa56f, 0xffc94d, 0x3b7fe0, 0xf06fb0, 0xf2f2f2];
      const pe1 = new THREE.Vector3(1, 0, 0), pe2 = new THREE.Vector3(0, 0, 1);
      for (let i = 0; i < 11; i++) {
        const n = offsetOnSphere(this.pole, pe1, pe2, (i / 11) * TAU + rng.range(-0.2, 0.2), rng.range(2.3, 4.0) / CFG.R);
        const s = rng.range(0.45, 0.95);
        _m.compose(this.surface(n, -0.05, _v), quatFromUpYaw(n, rng.range(0, TAU), _q), _s.set(s, s * rng.range(0.6, 1.1), s));
        gifts.setMatrixAt(i, _m);
        gifts.setColorAt(i, _c.set(giftCols[i % giftCols.length]));
      }
      gifts.castShadow = true;
      this.group.add(gifts);
    }

    // ---- decoration: snow drifts, candy canes, coal burrows
    if (this.lumps.length) {
      const lg = geo('lump', () => new THREE.SphereGeometry(1, 14, 8));
      const lm = new THREE.MeshStandardMaterial({ color: this.biome.lump, roughness: 0.95 });
      this.disposables.push(lm);
      const lumps = new THREE.InstancedMesh(lg, lm, this.lumps.length);
      this.lumps.forEach((l, i) => {
        _m.compose(this.surface(l.n, -0.25 * l.s, _v), quatFromUpYaw(l.n, l.yaw, _q), _s.set(l.s * 1.7, l.s * 0.5, l.s * 1.3));
        lumps.setMatrixAt(i, _m);
      });
      lumps.receiveShadow = true;
      this.group.add(lumps);
    }
    if (this.canes.length) {
      const stripe = canvasTexture(64, 64, (g, w, h) => {
        g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#d9303f'; g.lineWidth = 15;
        for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 64, 64); g.stroke(); }
      }, { repeat: true });
      stripe.repeat.set(7, 1);
      const cm = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.35, emissive: 0x2a0a0c });
      this.disposables.push(cm, stripe);
      const canes = new THREE.InstancedMesh(geo('cane', caneGeometry), cm, this.canes.length);
      this.canes.forEach((c, i) => {
        _m.compose(this.surface(c.n, -0.05, _v), quatFromUpYaw(c.n, c.yaw, _q), _s.setScalar(c.s));
        canes.setMatrixAt(i, _m);
      });
      canes.castShadow = true;
      this.group.add(canes);
    }
    if (this.burrows.length) {
      const cg = geo('coal', () => new THREE.IcosahedronGeometry(1, 0));
      const cmat = new THREE.MeshStandardMaterial({ color: 0x17161d, roughness: 0.45, flatShading: true });
      this.disposables.push(cmat);
      const per = 8;
      const coal = new THREE.InstancedMesh(cg, cmat, this.burrows.length * per);
      this.burrows.forEach((b, bi) => {
        const t1 = anyTangent(b.n), t2 = new THREE.Vector3().crossVectors(b.n, t1);
        b.pos = this.surface(b.n, 0);
        for (let k = 0; k < per; k++) {
          const n = offsetOnSphere(b.n, t1, t2, (k / per) * TAU + rng.range(-0.3, 0.3), rng.range(0.7, 1.35) / CFG.R);
          const s = rng.range(0.3, 0.6);
          _m.compose(this.surface(n, s * 0.2, _v), _q.setFromEuler(new THREE.Euler(rng.range(0, 3), rng.range(0, 3), rng.range(0, 3))), _s.set(s, s * 0.8, s));
          coal.setMatrixAt(bi * per + k, _m);
        }
      });
      coal.castShadow = true;
      this.group.add(coal);
      // the hole itself: a dark disc
      const hole = new THREE.InstancedMesh(poolGeometry(), new THREE.MeshBasicMaterial({ color: 0x05060c, fog: false }), this.burrows.length);
      this.burrows.forEach((b, bi) => {
        _m.compose(this.surface(b.n, 0.06, _v), quatFromUpYaw(b.n, 0, _q), _s.setScalar(0.75));
        hole.setMatrixAt(bi, _m);
      });
      this.group.add(hole);
      this.disposables.push(hole.material, hole.geometry);
    }

    // ---- instanced glowing things: bulbs, tree stars, light pools
    const nb = Math.max(1, this.bulbP.length);
    this.bulbMat = glowMaterial({ twinkle: 0.45 });
    this.bulbMesh = new THREE.InstancedMesh(geo('bulb', () => new THREE.SphereGeometry(1, 8, 6)), this.bulbMat, nb);
    this.bulbMesh.frustumCulled = false;
    for (let i = 0; i < this.bulbP.length; i++) {
      _m.compose(this.bulbP[i], IDENT_Q, _s.setScalar(0));
      this.bulbMesh.setMatrixAt(i, _m);
      const c = CFG.bulbColors[this.bulbC[i]];
      this.bulbMesh.setColorAt(i, _c.setRGB(c[0], c[1], c[2]));
    }
    this.group.add(this.bulbMesh);

    this.treeStarMat = glowMaterial({ twinkle: 0.25 });
    this.starMesh = new THREE.InstancedMesh(kitGeo('topper', T.topper.make), this.treeStarMat, Math.max(1, this.starSpots.length));
    this.starMesh.count = this.starSpots.length;
    this.starMesh.frustumCulled = false;
    this.starSpots.forEach((s, i) => {
      _m.compose(s.pos, s.quat, _s.setScalar(0));
      this.starMesh.setMatrixAt(i, _m);
      this.starMesh.setColorAt(i, _c.setRGB(T.topper.on[0], T.topper.on[1], T.topper.on[2]));
    });
    this.group.add(this.starMesh);

    this.poolMat = poolMaterial();
    this.poolMesh = new THREE.InstancedMesh(geo('pool', poolGeometry), this.poolMat, Math.max(1, this.poolN.length));
    this.poolMesh.renderOrder = RENDER_ORDER.pools;
    this.poolMesh.frustumCulled = false;
    for (let i = 0; i < this.poolN.length; i++) {
      _m.compose(this.surface(this.poolN[i], 0.1, _v), quatFromUpYaw(this.poolN[i], 0, _q), _s.setScalar(this.poolR[i]));
      this.poolMesh.setMatrixAt(i, _m);
      this.poolMesh.setColorAt(i, _c.setRGB(0, 0, 0));
    }
    this.group.add(this.poolMesh);
    this.disposables.push(this.bulbMat, this.treeStarMat, this.poolMat);

    // pilot lamp is on from the start
    if (this.pilot) {
      this.glassMesh.setColorAt(this.pilot.idx, _c.setRGB(L.on[0], L.on[1], L.on[2]));
      const pc = this.poolC[this.pilot.pool];
      this.poolMesh.setColorAt(this.pilot.pool, _c.setRGB(pc[0], pc[1], pc[2]));
    }
    this._dirty = {};
    for (const o of this.decor) {
      o.lit = true;
      o.anim = o.target = 1;
      this._apply(o, 0);
    }
    this._flush(true);
  }

  // ---------------------------------------------------------------- lighting state

  /** Light or un-light something. Returns true if the state changed. */
  setLit(o, lit) {
    if (o.lit === lit) return false;
    o.lit = lit;
    o.target = lit ? 1 : 0;
    this.litCount += lit ? 1 : -1;
    o.wobV += lit ? 7 : -4;
    o.gnaw = 0;
    this.active.add(o);
    return true;
  }

  plug(hole) {
    hole.closed = true;
    hole.grow = 0;
    if (!hole.gift) {
      hole.gift = makePresent(this.burrows.indexOf(hole) % 6);
      this.surface(hole.n, -0.3, hole.gift.position);
      quatFromUpYaw(hole.n, this.burrows.indexOf(hole) * 1.3, hole.gift.quaternion);
      this.group.add(hole.gift);
    }
    hole.gift.scale.setScalar(0.001);
    hole.gift.visible = true;
  }

  unplug(hole) {
    hole.closed = false;
    if (hole.gift) hole.gift.visible = false;
  }

  /** Give something a squash-and-stretch jolt (used by the BOO shockwave). */
  jolt(o, amount = 5) {
    o.wobV += amount;
    this.active.add(o);
  }

  /** A humbug chewing on the wiring makes the lights flicker (0..1). */
  setGnaw(o, g) {
    o.gnaw = g;
    this.active.add(o);
  }

  _setBulbs(range, a, dim = 1) {
    const [b0, b1] = range;
    const n = b1 - b0;
    for (let i = b0; i < b1; i++) {
      const start = ((i - b0) / n) * 0.6;
      const t = clamp((a - start) / 0.4);
      const s = this.bulbS[i] * (t <= 0 ? 0 : easeOutBack(t, 2.4)) * dim;
      _m.compose(this.bulbP[i], IDENT_Q, _s.setScalar(Math.max(0, s)));
      this.bulbMesh.setMatrixAt(i, _m);
    }
    if (n > 0) this._dirty.bulbM = true;
  }

  _setPool(idx, k) {
    const c = this.poolC[idx];
    this.poolMesh.setColorAt(idx, _c.setRGB(c[0] * k, c[1] * k, c[2] * k));
    this._dirty.poolC = true;
  }

  _apply(o, time) {
    const a = o.anim;
    const fl = o.gnaw > 0 ? 1 - 0.8 * o.gnaw * (0.5 + 0.5 * Math.sin(time * 34 + o.id * 1.7)) : 1;
    const k = a * fl;
    const sy = 1 + o.wob * 0.2, sxz = 1 - o.wob * 0.1;
    switch (o.type) {
      case 'tree': {
        this._setBulbs(o.bulbs, a, 0.55 + 0.45 * fl);
        const st = clamp((a - 0.55) / 0.45);
        const sp = this.starSpots[o.star];
        _m.compose(sp.pos, sp.quat, _s.setScalar(sp.s * (st <= 0 ? 0 : easeOutBack(st, 3)) * fl));
        this.starMesh.setMatrixAt(o.star, _m);
        _m.compose(o.base, o.quat, _s.set(o.scale * sxz, o.scale * sy, o.scale * sxz));
        this.treeMesh.setMatrixAt(o.idx, _m);
        const tt = o.tint, up = this.kit.tree.glow || TREE_GLOW;
        this.treeMesh.setColorAt(o.idx, _c.setRGB(tt[0] * (1 + up[0] * k), tt[1] * (1 + up[1] * k), tt[2] * (1 + up[2] * k)));
        this._dirty.starM = this._dirty.treeM = this._dirty.treeC = true;
        break;
      }
      case 'house': {
        this._setBulbs(o.bulbs, a, 0.55 + 0.45 * fl);
        const { off, on } = this.kit.house;
        this.winMesh.setColorAt(o.idx, _c.setRGB(lerp(off[0], on[0], k), lerp(off[1], on[1], k), lerp(off[2], on[2], k)));
        o.mesh.scale.set(sxz, sy, sxz);
        o.mesh.updateMatrix();
        this.winMesh.setMatrixAt(o.idx, o.mesh.matrix);
        this._dirty.winC = this._dirty.winM = true;
        break;
      }
      case 'lamp': {
        const { off, on } = this.kit.lamp;
        this.glassMesh.setColorAt(o.idx, _c.setRGB(lerp(off[0], on[0], k), lerp(off[1], on[1], k), lerp(off[2], on[2], k)));
        this._dirty.glassC = true;
        break;
      }
      case 'snowman': {
        this._setBulbs(o.bulbs, a, 0.55 + 0.45 * fl);
        o.scarf.scale.setScalar(Math.max(0.001, a <= 0 ? 0 : easeOutBack(a, 2)));
        o.group.scale.set(sxz, sy, sxz);
        break;
      }
      case 'prop': {
        this._setBulbs(o.bulbs, a, 0.55 + 0.45 * fl);
        this._glowProp(o, k);
        this._moveProp(o, time);
        break;
      }
      case 'landmark': {
        this._setBulbs(o.bulbs, a, 0.55 + 0.45 * fl);
        o.glow = k;
        o.group.scale.set(1 - o.wob * 0.03, 1 + o.wob * 0.06, 1 - o.wob * 0.03);
        break;
      }
    }
    this._setPool(o.pool, k);
  }

  _flush(all = false) {
    const d = this._dirty || {};
    if (all || d.bulbM) this.bulbMesh.instanceMatrix.needsUpdate = true;
    if (all || d.poolC) this.poolMesh.instanceColor.needsUpdate = true;
    if (all || d.starM) this.starMesh.instanceMatrix.needsUpdate = true;
    if ((all || d.treeM) && this.treeMesh.count) this.treeMesh.instanceMatrix.needsUpdate = true;
    if ((all || d.treeC) && this.treeMesh.instanceColor) this.treeMesh.instanceColor.needsUpdate = true;
    if ((all || d.winC) && this.winMesh.instanceColor) this.winMesh.instanceColor.needsUpdate = true;
    if (all || d.winM) this.winMesh.instanceMatrix.needsUpdate = true;
    if ((all || d.glassC) && this.glassMesh.instanceColor) this.glassMesh.instanceColor.needsUpdate = true;
    if (all || d.props) {
      for (const G of Object.values(this.propKinds)) {
        G.body.instanceMatrix.needsUpdate = G.glow.instanceMatrix.needsUpdate = true;
        if (G.glow.instanceColor) G.glow.instanceColor.needsUpdate = true;
      }
    }
    this._dirty = {};
  }

  update(dt, time) {
    if (!this._dirty) this._dirty = {};
    // per-object transitions
    for (const o of this.active) {
      const rate = o.target > o.anim ? 1.5 : 2.4;
      if (o.anim !== o.target) {
        o.anim = o.target > o.anim ? Math.min(o.target, o.anim + dt * rate) : Math.max(o.target, o.anim - dt * rate);
      }
      // squash & stretch spring
      const acc = -190 * o.wob - 11 * o.wobV;
      o.wobV += acc * dt;
      o.wob += o.wobV * dt;
      this._apply(o, time);
      if (o.anim === o.target && Math.abs(o.wob) < 0.004 && Math.abs(o.wobV) < 0.04 && o.gnaw <= 0) {
        o.wob = 0; o.wobV = 0;
        this._apply(o, time);
        this.active.delete(o);
      }
    }

    // living snowmen sway and wave
    for (const o of this.lightables) {
      if (o.type !== 'snowman' || o.anim <= 0) continue;
      const t = time * 2.2 + o.phase;
      o.body.rotation.z = Math.sin(t) * 0.07 * o.anim;
      o.body.position.y = Math.abs(Math.sin(t * 1.5)) * 0.07 * o.anim;
      o.armR.rotation.z = -1.0 - (0.5 + 0.5 * Math.sin(t * 2.4)) * 0.9 * o.anim;
      o.armL.rotation.z = 1.0 + Math.sin(t * 1.3) * 0.25 * o.anim;
      o.head.rotation.y = Math.sin(t * 0.7) * 0.35 * o.anim;
    }

    for (const { def, items } of Object.values(this.propKinds)) {
      if (!def.lift || !items.length) continue;
      for (const o of items) if (o.anim > 0 && !this.active.has(o)) this._moveProp(o, time);
    }
    for (const hole of this.burrows) {
      if (!hole.closed || hole.grow >= 1) continue;
      hole.grow = Math.min(1, hole.grow + dt * 2.2);
      hole.gift.scale.setScalar(2.5 * easeOutBack(hole.grow, 2.2));
    }
    if (this.landmark) this.landmark.mark.update?.(dt, time, this.landmark.glow || 0);
    if (this.life) this.life.update(dt, time);
    this.ground.uWake.value += (this.spirit - this.ground.uWake.value) * Math.min(1, dt * 1.4);
    this._sweep(dt);

    // the Great Tree fills up tier by tier with the planet's spirit
    const G = this.great;
    const sp = this.spirit;
    let level = 0;
    G.tiers.forEach((tier, i) => {
      const on = sp >= GT_THRESHOLDS[i] - 1e-6 || G.starTarget > 0;
      if (on && !tier.on && this.onGreatTier) this.onGreatTier(i);
      tier.on = on;
      const target = on ? 1 : 0;
      if (tier.anim !== target) {
        tier.anim = target > tier.anim ? Math.min(1, tier.anim + dt * 1.2) : Math.max(0, tier.anim - dt * 2);
        this._setBulbs(tier.bulbs, tier.anim);
      }
      level += tier.anim;
    });
    if (level !== G.level) {
      G.level = level;
      this._setPool(G.pool, level / 5);
    }
    if (G.starAnim !== G.starTarget) {
      G.starAnim = G.starTarget > G.starAnim ? Math.min(1, G.starAnim + dt * 0.9) : Math.max(0, G.starAnim - dt * 2);
    }
    const sa = Math.max(G.starAnim, G.call ? 0.42 + 0.34 * Math.sin(time * 5.5) : 0);
    const glow = 0.25 + (level / 5) * 0.75;
    this.starMat.color.setRGB(lerp(0.5 * glow, 5.5, sa), lerp(0.36 * glow, 3.7, sa), lerp(0.1 * glow, 0.85, sa));
    G.spin += dt * (0.4 + sa * 2.2);
    _q.setFromAxisAngle(_v.set(0, 1, 0), G.spin);
    G.star.quaternion.copy(G.mesh.quaternion).multiply(_q);
    G.star.scale.setScalar(1 + sa * 0.35 + Math.sin(time * 5) * 0.04 * sa);
    this.beam.visible = sa > 0.01;
    this.beamMat.uniforms.uGain.value = sa * sa * 0.85;
    // once the star is lit, every bulb on the planet burns a little brighter
    this.bulbMat.uniforms.uGain.value = 1 + G.starAnim * 0.5;
    this.poolMat.uniforms.uGain.value = 1 + G.starAnim * 0.6;

    this._flush();
  }

  /**
   * Fade the Great Tree out when it would block the view of the ghost.
   * Closest distance between the camera→ghost segment and the tree's trunk axis decides it.
   */
  fadeGreat(camPos, ghostPos, dt) {
    const G = this.great;
    const p2 = G.pos, d2 = _v2.copy(G.n).multiplyScalar(GREAT.top);
    const d1 = _v.copy(ghostPos).sub(camPos);
    const rx = camPos.x - p2.x, ry = camPos.y - p2.y, rz = camPos.z - p2.z;
    const a = d1.dot(d1), e = d2.dot(d2), f = d2.x * rx + d2.y * ry + d2.z * rz;
    const c = d1.x * rx + d1.y * ry + d1.z * rz, b = d1.dot(d2), denom = a * e - b * b;
    let s = denom > 1e-9 ? clamp((b * f - c * e) / denom) : 0;
    let t = (b * s + f) / e;
    if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    const dx = rx + d1.x * s - d2.x * t, dy = ry + d1.y * s - d2.y * t, dz = rz + d1.z * s - d2.z * t;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const radius = 5.0 * (1 - t) + 0.8;
    const blocking = dt > 0 && s < 0.93 && dist < radius + 3.5;
    if (dt < 0) dt = 0.05;
    G.fade += ((blocking ? 0.16 : 1) - G.fade) * Math.min(1, dt * 7);
    this.greatMat.opacity = G.fade;
    this.greatMat.depthWrite = G.fade > 0.97;
  }

  /** Send a ring of gold light over the whole planet, out from the Great Tree. */
  wave() {
    this.waveT = 0;
  }

  _sweep(dt) {
    if (this.waveT === undefined) return;
    const was = this.waveT * WAVE_SPEED;
    this.waveT += dt;
    const now = this.waveT * WAVE_SPEED;
    this.ground.uWave.value = now < WAVE_END ? now : 0;
    for (const o of this.lightables) {
      const a = Math.acos(clamp(o.n.dot(this.pole), -1, 1));
      if (a >= was && a < now) { this.jolt(o, 6); this.onWave?.(o); }
    }
    if (now >= WAVE_END) this.waveT = undefined;
  }

  /** Lightables whose direction lies within `radius` world units of unit vector n. */
  near(n, radius, out = []) {
    const cosMax = Math.cos(radius / CFG.R);
    for (const o of this.lightables) if (o.n.dot(n) >= cosMax) out.push(o);
    return out;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    for (const d of this.disposables) d.dispose && d.dispose();
  }
}
