import * as THREE from 'three';
import { ball, cone, merge, part } from './kit.js';
import { CFG } from '../config.js';
import { anyTangent, clamp, moveOnSphere, offsetOnSphere, projectTangent, quatFromUpForward, tangentToward, TAU } from '../utils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _d = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);

const body = () => merge(
  ball(0.36, 0x1e2740, 0, 0.5, 0, 1, 1.35, 0.95, 10, 8),
  ball(0.3, 0xf7f7f2, 0, 0.46, 0.1, 0.98, 1.36, 0.95, 10, 8),
  ball(0.26, 0x1e2740, 0, 1.06, 0, 1, 0.95, 1, 10, 7),
  ball(0.15, 0xf7f7f2, -0.09, 1.05, 0.15, 1, 1.1, 0.8, 8, 6),
  ball(0.15, 0xf7f7f2, 0.09, 1.05, 0.15, 1, 1.1, 0.8, 8, 6),
  cone(0.07, 0.24, 5, 0xffa22e, 0, 1.0, 0.33, Math.PI / 2),
  ball(0.035, 0x0c0f18, -0.1, 1.1, 0.26, 1, 1, 1, 6, 5),
  ball(0.035, 0x0c0f18, 0.1, 1.1, 0.26, 1, 1, 1, 6, 5),
  part(new THREE.TorusGeometry(0.21, 0.07, 6, 12), 0xe8384f, 0, 0.86, 0, Math.PI / 2),
  [-1, 1].map((sx) => [ball(0.13, 0x1e2740, sx * 0.36, 0.6, 0, 0.45, 1.9, 0.9, 7, 5), ball(0.13, 0xffa22e, sx * 0.15, 0.05, 0.12, 1, 0.4, 1.5, 7, 4)]),
);

export function penguins(world, rng, geo) {
  const homes = world.ponds.filter((p) => p.r > 3.5);
  if (!homes.length) return null;
  const list = [];
  for (const pond of homes) {
    const t1 = anyTangent(pond.n), t2 = new THREE.Vector3().crossVectors(pond.n, t1), count = rng.int(2, 3), a = rng.range(0, TAU);
    for (let k = 0; k < count; k++) {
      const n = offsetOnSphere(pond.n, t1, t2, a + k * 0.55, (pond.r * rng.range(0.6, 0.78)) / CFG.R);
      list.push({ pond, n, dir: anyTangent(n).applyAxisAngle(n, rng.range(0, TAU)), want: new THREE.Vector3(), t: rng.range(0, 3), mode: 'idle', slide: 0, hop: 0, phase: rng.range(0, TAU), s: rng.range(0.82, 1.08), speed: 0 });
    }
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo('penguin', body), mat, list.length);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  world.group.add(mesh);
  world.disposables.push(mat);

  return {
    list,
    boo(n, radius) {
      for (const p of list) {
        if (p.n.dot(n) < Math.cos(radius / CFG.R)) continue;
        tangentToward(p.n, n, _d).negate();
        if (_d.lengthSq() < 1e-6) anyTangent(p.n, _d);
        p.want.copy(_d);
        p.mode = 'slide';
        p.t = 1.6;
        p.speed = 9;
        p.hop = 1;
      }
    },
    update(dt, time) {
      list.forEach((p, i) => {
        p.t -= dt;
        p.hop = Math.max(0, p.hop - dt * 2.6);
        const off = Math.acos(clamp(p.n.dot(p.pond.n), -1, 1)) * CFG.R;
        if (p.mode === 'idle' && p.t <= 0) {
          p.mode = Math.sin(time * 1.7 + p.phase * 9) > 0.35 ? 'slide' : 'walk';
          p.t = 1.4 + ((p.phase * 7) % 2);
          p.speed = p.mode === 'slide' ? 6 : 1.1;
          p.want.copy(p.dir).applyAxisAngle(p.n, Math.sin(time * 3.1 + p.phase * 5) * 1.6);
        } else if (p.mode !== 'idle' && p.t <= 0) {
          p.mode = 'idle';
          p.t = 1.2 + ((p.phase * 5) % 2.4);
        }
        const moving = p.mode !== 'idle';
        if (moving) {
          if (off > p.pond.r * 0.82) tangentToward(p.n, p.pond.n, p.want);
          projectTangent(p.want, p.n).normalize();
          p.dir.lerp(p.want, 1 - Math.exp(-5 * dt));
          projectTangent(p.dir, p.n).normalize();
          if (p.mode === 'slide') p.speed *= Math.exp(-0.9 * dt);
          const step = off > p.pond.r * 0.86 && p.dir.dot(tangentToward(p.n, p.pond.n, _d)) < 0 ? 0 : p.speed * dt;
          moveOnSphere(p.n, p.dir, step / CFG.R);
          projectTangent(p.dir, p.n).normalize();
        }
        p.slide += ((p.mode === 'slide' ? 1 : 0) - p.slide) * Math.min(1, dt * 7);
        const joy = world.spirit > 0.5 ? Math.abs(Math.sin(time * 4 + p.phase)) * 0.16 * (1 - p.slide) : 0;
        world.surface(p.n, Math.sin(p.hop * Math.PI) * 0.8 + joy + p.slide * 0.16, _v);
        quatFromUpForward(p.n, p.dir, _q);
        _q.multiply(_q2.setFromAxisAngle(X, p.slide * 1.35));
        _q.multiply(_q2.setFromAxisAngle(Z, p.mode === 'walk' ? Math.sin(time * 11 + p.phase) * 0.2 : Math.sin(time * 1.6 + p.phase) * 0.05));
        mesh.setMatrixAt(i, _m.compose(_v, _q, _s.setScalar(p.s)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
