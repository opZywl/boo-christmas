import * as THREE from 'three';
import { U } from '../materials.js';
import { GLSL_NOISE } from '../utils.js';

const PATTERN = {
  pines: '',
  lakes: '',
  peaks: `
    float strata = 0.5 + 0.5 * sin(length(vWPos) * 9.0 + vnoise(vWPos * 1.3) * 5.0);
    float bare = smoothstep(0.36, 0.62, vRock + (vnoise(vWPos * 2.3) - 0.5) * 0.55 + (vnoise(vWPos * 6.1) - 0.5) * 0.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, uRock * mix(0.72, 1.32, strata), bare * (1.0 - ice));`,
  sugar: `
    float swirl = vnoise(vWPos * 0.2 + vnoise(vWPos * 0.5) * 1.1);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.56, 0.72), smoothstep(0.5, 0.56, swirl) * 0.62 * (1.0 - ice));
    vec3 sp = vWPos * 1.05, sc = floor(sp), sf = fract(sp) - 0.5;
    float sh = hash31(sc + 3.0);
    if (sh > 0.34) {
      vec3 sd = normalize(vec3(hash31(sc + 7.1), hash31(sc + 11.7), hash31(sc + 17.3)) - 0.5);
      vec3 so = sf - (vec3(hash31(sc + 23.0), hash31(sc + 29.0), hash31(sc + 31.0)) - 0.5) * 0.36;
      float along = clamp(dot(so, sd), -0.15, 0.15);
      float hit = 1.0 - smoothstep(0.052, 0.066, length(so - sd * along));
      float pick = hash31(sc + 41.0);
      vec3 candy = pick < 0.2 ? vec3(1.0, 0.16, 0.36) : pick < 0.4 ? vec3(1.0, 0.72, 0.12) : pick < 0.6 ? vec3(0.16, 0.82, 0.55) : pick < 0.8 ? vec3(0.22, 0.52, 1.0) : vec3(0.68, 0.3, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, candy, hit * (1.0 - ice));
    }`,
  dark: `
    float moss = smoothstep(0.52, 0.7, vnoise(vWPos * 0.27 + 5.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.3, 0.72), moss * 0.6 * (1.0 - ice));`,
};

const GLOW = {
  dark: `
    float patchy = smoothstep(0.42, 0.62, vnoise(vWPos * 0.27 + 5.0));
    vec3 mc = floor(vWPos * 1.5);
    vec3 mo = fract(vWPos * 1.5) - 0.5 - (vec3(hash31(mc + 2.0), hash31(mc + 5.0), hash31(mc + 8.0)) - 0.5) * 0.5;
    float md = length(mo);
    float spore = step(0.5, hash31(mc)) * ((1.0 - smoothstep(0.04, 0.09, md)) * 1.6 + (1.0 - smoothstep(0.0, 0.3, md)) * 0.22);
    float beat = 0.6 + 0.4 * sin(uTime * 1.3 + hash31(mc + 9.0) * 6.2831);
    outgoingLight += vec3(0.1, 1.5, 1.05) * spore * beat * patchy * (0.55 + uWake * 0.9) * (1.0 - ice);`,
};

export function groundMaterial(key, biome) {
  const uniforms = {
    uTime: U.uTime,
    uWake: { value: 0 },
    uWave: { value: 0 },
    uAu: { value: biome.aurora.map((c) => new THREE.Color(c[0], c[1], c[2])) },
    uIce: { value: new THREE.Color(...biome.ice) },
    uRock: { value: new THREE.Color(...(biome.rock || [0.3, 0.38, 0.62])) },
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aIce;\nattribute float aRock;\nvarying float vIce;\nvarying float vRock;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIce = aIce;\nvRock = aRock;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vIce;
        varying float vRock;
        varying vec3 vWPos;
        uniform float uTime;
        uniform float uWake;
        uniform float uWave;
        uniform vec3 uAu[4];
        uniform vec3 uIce;
        uniform vec3 uRock;
        ${GLSL_NOISE}
        vec3 hash33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        float fracture(vec3 p, float w){
          vec3 b = floor(p - 0.5);
          float f1 = 9.0, f2 = 9.0;
          for (int i = 0; i < 8; i++) {
            vec3 c = b + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
            float d = length(p - c - 0.15 - hash33(c) * 0.7);
            if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
          }
          return 1.0 - smoothstep(0.0, w, f2 - f1);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ice = vIce > 0.004 ? smoothstep(0.3, 0.52, vIce + (vnoise(vWPos * 1.7) - 0.5) * 0.45) : 0.0;
        ${PATTERN[key] || ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, uIce * 0.62, ice);
        diffuseColor.rgb *= 1.0 + uWake * 0.12 * (1.0 - ice);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, ice);')
      .replace('#include <opaque_fragment>', `
        {
          vec3 vd = normalize(cameraPosition - vWPos);
          vec3 cell = floor(vWPos * 13.0);
          float h1 = hash31(cell);
          float h2 = hash31(cell + 19.0);
          float glint = pow(max(0.0, sin(dot(vd, vec3(41.0, 29.0, 23.0)) + h2 * 80.0 + uTime * 0.9)), 22.0);
          outgoingLight += vec3(0.85, 0.92, 1.0) * step(0.984, h1) * glint * (1.0 - ice) * 1.9;
          if (ice > 0.004) {
            vec3 up = normalize(vWPos);
            vec3 r = reflect(-vd, up);
            float gl = pow(1.0 - clamp(dot(vd, up), 0.0, 1.0), 2.0);
            float band = vnoise(vec3(r.xy * 2.1, r.z * 2.1 + uTime * 0.06));
            float rays = vnoise(vec3(r.x * 15.0, r.z * 15.0, uTime * 0.12));
            vec3 sky = mix(uAu[0], uAu[1], smoothstep(0.35, 0.7, band)) * smoothstep(0.3, 0.72, band) * (0.45 + 0.55 * rays);
            sky += uAu[2] * smoothstep(0.55, 0.85, vnoise(r * 2.7 + 9.0)) * 0.4;
            float cracks = fracture(vWPos * 0.36 + vnoise(vWPos * 0.9) * 0.22, 0.02) * smoothstep(0.3, 0.6, vnoise(vWPos * 0.4 + 2.0));
            float frost = smoothstep(0.5, 0.95, 1.0 - ice + vnoise(vWPos * 2.6) * 0.35);
            outgoingLight += (sky * (0.2 + gl * 0.75) + uIce * vec3(0.05, 0.09, 0.12) + vec3(0.5, 0.68, 0.8) * cracks * 0.55 + vec3(0.4, 0.5, 0.6) * frost * 0.3) * ice;
          }
          ${GLOW[key] || ''}
          if (uWave > 0.0) {
            float a = acos(clamp(normalize(vWPos).y, -1.0, 1.0));
            float edge = exp(-pow((a - uWave) * 7.5, 2.0));
            float after = smoothstep(uWave, uWave - 0.5, a) * smoothstep(3.7, 2.4, uWave);
            outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.42, 1.2, 0.95), after * 0.6);
            outgoingLight += vec3(1.9, 1.05, 0.34) * edge;
          }
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'ground:' + key;
  return { mat, uniforms };
}
