import { ball, box, cone, limb, ring, merge } from './kit.js';

const COAL = 0x15151c;

export function snowmanGeometry(kit) {
  const L = { snow: 0xf1f5ff, coal: COAL, nose: 0xff8a2b, twig: 0x4a2e20, scarf: 0xe8384f, ...kit.snowman };
  const mouth = Array.from({ length: 5 }, (_, k) => {
    const a = (k - 2) * 0.22;
    return ball(0.026, L.coal, Math.sin(a) * 0.19, -0.15 + Math.abs(k - 2) * 0.032, 0.285 + Math.cos(a) * 0.03, 1, 1, 1, 6, 5);
  });
  return {
    body: () => merge(
      L.body ? L.body() : [ball(0.64, L.snow, 0, 0.5, 0, 1, 0.94, 1, 16, 12), ball(0.47, L.snow, 0, 1.28, 0, 1, 0.96, 1, 16, 12)],
      ball(0.045, L.coal, 0, 1.4, 0.44, 1, 1, 1, 6, 5),
      ball(0.045, L.coal, 0, 1.2, 0.46, 1, 1, 1, 6, 5),
    ),
    head: () => merge(
      L.head ? L.head() : [
        ball(0.35, L.snow, 0, 0, 0, 1, 0.97, 1, 16, 12),
        cone(0.07, 0.36, 6, L.nose, 0, 0, 0.46, Math.PI / 2),
        ball(0.045, L.coal, -0.12, 0.09, 0.3, 1, 1, 1, 6, 5),
        ball(0.045, L.coal, 0.12, 0.09, 0.3, 1, 1, 1, 6, 5),
        mouth,
      ],
      L.hat ? L.hat() : null,
    ),
    arm: () => merge(L.arm ? L.arm() : [limb([0, 0, 0], [0, 0.72, 0], 0.035, 0.022, L.twig, 5), limb([0, 0.5, 0], [0.12, 0.68, 0], 0.02, 0.014, L.twig, 4)]),
    scarf: () => merge(ring(0.3, 0.09, 14, L.scarf, 0, 0, 0, Math.PI / 2), box(0.16, 0.42, 0.07, L.scarf, 0.2, -0.22, 0.27, 0, 0, 0.25)),
  };
}
