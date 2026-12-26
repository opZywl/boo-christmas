// Boo-christmas — a small game about a ghost in a Santa hat.
// This file is the conductor: renderer, camera, rules, scoring, and the flow of a night.
import * as THREE from 'three';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/three/addons/postprocessing/ShaderPass.js';
import { CFG } from './config.js';
import { U, poolGeometry, RENDER_ORDER } from './materials.js';
import { Sky } from './sky.js';
import { World } from './world.js';
import { Ghost } from './ghost.js';
import { Garland } from './garland.js';
import { Fx } from './fx.js';
import { Humbugs } from './humbugs.js';
import { Presents, PRESENT_GLOW } from './presents.js';
import { Pickups, PICKUP } from './pickups.js';
import { Wreath } from './wreath.js';
import { AudioEngine } from './audio.js';
import { UI } from './ui.js';
import { Minimap } from './minimap.js';
import { Input } from './input.js';
import { dateLabel, list, num, onLang, setLang, t, times } from './i18n.js';
import { Challenges, modeLabel } from './challenges.js';
import { dayKey, fromUrl, linkTo, saveRecord, season } from './modes.js';
import { canShareNatively, makeCard, nativeShare, SharePanel } from './share.js';
import { Goals } from './goals.js';
import { buzz, buzzOn, canBuzz, toggleBuzz } from './haptics.js';
import { bestOf, loadRun, loadSeen, loadVisit, saveRun, saveSeen } from './journey.js';
import { Online } from './online.js';
import { Players } from './players.js';
import { Screens } from './screens.js';
import { resetZoom, view } from './view.js';
import {
  clamp, lerp, TAU, RNG, anyTangent, gnomonic, pointInPoly, polyArea, easeInOutCubic,
  tangentToward, projectTangent, offsetOnSphere, quatFromUpYaw,
} from './utils.js';

const ZERO2 = new THREE.Vector2();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _n = new THREE.Vector3();
const _p2 = new THREE.Vector2();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

const SEED_WORDS = ['tinsel', 'holly', 'nutmeg', 'mitten', 'cocoa', 'jingle', 'frosty', 'cinder', 'marzipan', 'icicle', 'bauble', 'chestnut', 'ginger', 'pudding', 'sleigh', 'figgy', 'yule', 'cranberry', 'twinkle', 'pinecone'];
const NAME_A = ['Tinsel', 'Mitten', 'Nutmeg', 'Cocoa', 'Frost', 'Jingle', 'Holly', 'Pudding', 'Icicle', 'Ginger', 'Bauble', 'Figgy', 'Snowdrop', 'Chestnut'];
const NAME_B = ['ton', 'berg', ' Hollow', 'wick', ' Crossing', 'ville', ' Nook', 'stead', ' Drift', 'by-the-Pole'];
const pick = (items) => items[(Math.random() * items.length) | 0];
const STREAK_TIME = 7;
// Screen markers live in fixed slots, so each DOM element keeps the same job from frame to frame:
// chewing Humbugs, the power-up, presents, groups of dark things, and single stragglers.
// (More slots than will ever show at once: the UI rolls pointers that lie the same way into one,
// and caps how many groups it shows.)
const SLOT = { bug: 0, bugN: 4, pick: 4, gift: 5, giftN: 3, group: 8, groupN: 6, bulb: 14, bulbN: 6, mark: 20, goal: 21, king: 22, hole: 23 };
const MARKER_SLOTS = 24;
const QUALITY = { min: 0.55, step: 0.15, window: 2.2, slow: 1 / 43, good: 1 / 52, gain: 0.9, tries: 2, wait: 6, maxWait: 90 };
const PAUSED_FRAME = 0.1;
const TITLE_BOO = 0.34;
const TITLE_SINK = 0.1;
const CONTEXT_PATIENCE_MS = 5000;
const GOLD_PRESENT = 4; // the yellow one with the red ribbon
const GOAL_CHECK = 0.25;
const NEARLY = 8;
const HEARTS = ['', '♥', '♥♥', '♥♥♥'];
const freshStats = () => ({ loops: 0, biggest: 0, wrapped: 0, presents: 0, hats: 0, live: 0, bestMul: 1, plugged: 0, bestStreak: 0, circles: 0, packs: 0, king: 0 });

const FinalShader = {
  name: 'BooFinal',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uShock: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, // xy: centre (uv), z: radius, w: strength
    uAspect: { value: 1 },
    uVignette: { value: 0.46 },
    uAberration: { value: 0.01 },
    uFlash: { value: 0 },
    uDanger: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime; uniform vec4 uShock; uniform float uAspect;
    uniform float uVignette; uniform float uAberration; uniform float uFlash; uniform float uDanger;
    varying vec2 vUv;
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 uv = vUv;
      // BOO: a ring of refraction racing outward from the ghost
      vec2 d = uv - uShock.xy; d.x *= uAspect;
      float dist = length(d);
      float ring = (1.0 - smoothstep(0.0, 0.075, abs(dist - uShock.z))) * uShock.w;
      vec2 dn = d / max(dist, 1e-4); dn.x /= uAspect;
      uv -= dn * ring * 0.03;
      // lens fringe toward the edges
      vec2 c = uv - 0.5;
      vec2 off = c * dot(c, c) * (uAberration + ring * 0.1);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - off).b;
      float v = smoothstep(1.08, 0.3, length(c * vec2(1.0, 0.92)) * 1.36);
      col *= mix(1.0 - uVignette, 1.0, v);
      col += vec3(0.42, 0.02, 0.05) * (1.0 - v) * uDanger;   // nearly midnight
      col += uFlash * vec3(1.0, 0.94, 0.82);
      col += (hash(vUv * 1024.0 + fract(uTime) * 61.0) - 0.5) * 0.014 * (0.35 + col); // a whisper of grain
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

function randomSeed() {
  return SEED_WORDS[(Math.random() * SEED_WORDS.length) | 0] + '-' + (10 + ((Math.random() * 90) | 0));
}

function homeUrl() {
  const lang = new URLSearchParams(location.search).get('lang');
  return location.pathname + (lang ? `?lang=${encodeURIComponent(lang)}` : '');
}

function tidyAddress() {
  try {
    history.replaceState(null, '', homeUrl());
    return true;
  } catch {
    return false;
  }
}

class Game {
  constructor() {
    const q = new URLSearchParams(location.search);
    const asked = (q.get('seed') || '').slice(0, 40);
    const trial = ['night', 'manual', 'autopilot'].some((key) => q.has(key));
    const own = trial ? null : loadRun();
    const visiting = !!own && !!asked && asked !== own.seed;
    const saved = visiting ? loadVisit(asked) : own;
    this.keeps = trial ? '' : visiting ? 'visit' : 'run';
    this.known = saved ? saved.sum : 0;
    this.ahead = null;
    this.seed = saved ? saved.seed : asked || randomSeed();
    this.night = saved ? saved.night : Math.max(1, parseInt(q.get('night'), 10) || 1);
    this.challenge = null;
    this.run = null;
    this.pending = fromUrl(location.search);
    this.shareInfo = null;
    this.shareCard = null;
    this.shareSeq = 0;
    this.shareReady = Promise.resolve();
    this.sharePending = false;
    this.sharing = false;
    this.lockedKey = '';
    this.shareView = { pos: new THREE.Vector3(), target: new THREE.Vector3(), up: new THREE.Vector3(), fov: 40 };
    this.canvas = document.getElementById('game');

    // ---------------------------------------------------------- renderer
    // three r187: with outputBufferType set, the renderer draws the scene into its own
    // multisampled HDR target, runs our effects, then tone-maps to the canvas.
    const renderer = (this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      outputBufferType: THREE.HalfFloatType,
      stencil: false,
    }));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x05071c, 1);
    this.quality = 1;
    this.bloomBase = 0.3;

    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 1.0);
    this.final = new ShaderPass(FinalShader);
    renderer.setEffects([this.bloom, this.final]);

    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.FogExp2(0x16245f, 0.0105);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.4, 2400);

    // moonlight rig: follows the camera so the view is always lit from the same flattering angle
    this.ambient = new THREE.AmbientLight(0x5b74cc, 1.0);
    this.key = new THREE.DirectionalLight(0xcfe0ff, 1.15);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 220;
    this.key.shadow.bias = -0.0008;
    this.key.shadow.normalBias = 0.05;
    this.key.shadow.radius = 2.5;
    this.fill = new THREE.DirectionalLight(0x7f8cff, 0.62);
    scene.add(this.ambient, this.key, this.key.target, this.fill, this.fill.target);
    this.shadowSize = 0;

    // ---------------------------------------------------------- world & actors
    this.world = new World(scene, this.seed, this.night);
    this.worldFresh = true;
    const W = this.world;
    const right0 = new THREE.Vector3().crossVectors(W.startUp, W.start);
    const moonDir = new THREE.Vector3().addScaledVector(W.startUp, 0.68).addScaledVector(right0, -0.72).addScaledVector(W.start, -0.15);
    this.sky = new Sky(scene, moonDir);
    this._applyLook();
    this.fx = new Fx(scene);
    this.fx.onBang = (k) => this.audio.bang(0.5 + k.power * 0.3);
    this.ghost = new Ghost(scene, W);
    this.ghost.place(W.start, W.startUp);
    this.garland = new Garland(scene, W, { onLoop: (l) => this.onLoop(l), onBreak: (b) => this.onBreak(b) });
    this.garland.enabled = false;
    this.humbugs = new Humbugs(scene, W, this);
    this.presents = new Presents(scene, W, this);
    this.audio = new AudioEngine();
    this.ui = new UI();
    this.screens = new Screens();
    this.input = new Input(this.canvas, { stick: document.getElementById('stick') });
    this.minimap = new Minimap(document.getElementById('globe'));
    // a click or tap on the globe makes it bigger instead of going BOO
    this.input.onGlobe = (x, y) => this.state === 'play' && !this.paused && this.minimap.contains(x, y);
    this._wireWorld();

    // ---------------------------------------------------------- state
    this.state = 'title'; // title | play | finale | results
    this.paused = false;
    this.time = 0;
    this.elapsed = 0;
    this.duration = CFG.night.duration;
    this.score = saved ? saved.score : 0;
    this.scoreAtStart = this.score;
    this.streak = 0;
    this.streakT = 0;
    this.booCool = 0;
    this.hitStop = 0;
    this.timers = [];
    this.lighting = 0;
    this.retired = null;
    this.dirty = true;
    this.idle = 0;
    this.seen = q.has('manual') ? {} : loadSeen();
    this.stats = freshStats();
    this.goals = new Goals();
    this._freshNight();
    this.shockT = 1;
    this.flash = 0;
    this.trailT = 0;
    // first-night tutorial: a dashed ring painted round the nearest grove ("loop this!")
    this.guideMat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uAlpha: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uAlpha; varying vec2 vUv;
        void main(){
          vec2 c = vUv - 0.5;
          float d = length(c) * 2.0;
          float ang = atan(c.y, c.x) / 6.2831853;
          float ring = smoothstep(0.9, 0.925, d) * smoothstep(1.0, 0.975, d);
          float dash = smoothstep(0.42, 0.5, abs(fract(ang * 22.0 - uTime * 0.6) - 0.5) * 2.0);
          // a brighter comet running round the ring, to show the motion
          float lead = pow(1.0 - abs(fract(ang - uTime * 0.28) - 0.5) * 2.0, 6.0);
          gl_FragColor = vec4(vec3(1.3, 0.95, 0.35) * ring * (dash * 0.75 + lead * 1.6) * uAlpha, 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: false, fog: false,
    });
    this.guide = new THREE.Mesh(poolGeometry(), this.guideMat);
    this.guide.renderOrder = RENDER_ORDER.pools + 2;
    this.guide.frustumCulled = false;
    this.guide.visible = false;
    scene.add(this.guide);

    // power-ups (pickups.js is the thing lying in the snow; what it does once grabbed is below)
    this.pickups = new Pickups(scene, this);
    this.wreath = new Wreath(scene);
    // A wreath isn't used the moment you grab it: you carry it, and set it off where it will do the
    // most good. While you carry one its button shows how much the ring would catch from here.
    this.wreathHeld = false;
    this.wreathGood = false;
    this.wreathScanT = 0;
    this.wreathDingT = -99;
    this.wreathA = 0;
    this.power = 0; // star power: seconds left
    this.rush = 0; // sugar rush: seconds left
    this.buffs = [];
    // what carries over from night to night: a longer string, a faster ghost
    this.prog = saved ? saved.prog : this._assumedProgress(this.night);
    this.progAtStart = { ...this.prog };
    this.reward = { len: 0, speed: 0, wreath: false };
    this.pingT = 0;
    this.markers = new Array(MARKER_SLOTS).fill(null);
    this.markPool = Array.from({ length: MARKER_SLOTS }, () => ({ pos: new THREE.Vector3(), kind: '', pin: false, edge: true, p: 0, n: 0 }));
    this.autopilot = q.has('autopilot');
    this.apTarget = null;
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    this.calmMotion = !!(calm && calm.matches);
    if (calm && calm.addEventListener) calm.addEventListener('change', (e) => { this.calmMotion = e.matches; });
    this.touch = !!(window.matchMedia && window.matchMedia('(hover: none)').matches); // hints say "tap", not "Space"
    this.perf = { acc: 0, n: 0, skip: 2.5, base: 0, from: 1, tries: 0, cap: 0, calm: 0, wait: QUALITY.wait, climbing: false };
    try { this.best = parseInt(localStorage.getItem('boomas.best'), 10) || 0; } catch (_) { this.best = 0; }

    this.cam = {
      mode: 'title', blend: 1, dur: 1,
      pos: new THREE.Vector3(), target: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fov: 38, lift: 0,
      from: { pos: new THREE.Vector3(), target: new THREE.Vector3(), up: new THREE.Vector3(), fov: 38, lift: 0 },
      want: { pos: new THREE.Vector3(), target: new THREE.Vector3(), up: new THREE.Vector3(), fov: 38, lift: 0 },
      orbit: 0,
    };
    this.titleView = { lift: 0, far: 1, stale: true };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { this.titleView.stale = true; });

    this.ui.bind({
      start: () => this.start(),
      resume: () => this.togglePause(false),
      restart: () => { this.togglePause(false); this.score = this.scoreAtStart; this.prog = { ...this.progAtStart }; this.startNight(this.night); },
      // moving on banks what tonight earned; having another go at the same night doesn't
      next: () => { this._moveOn(); this.startNight(this.night); },
      retry: () => { this.score = this.scoreAtStart; this.prog = { ...this.progAtStart }; this.startNight(this.night); },
      share: () => this.share(),
      mute: () => this.toggleMute(),
      pause: () => this.togglePause(),
      boo: () => { this.audio.start(); this.input.events.boo = true; },
      wreath: () => { this.audio.start(); this.input.events.wreath = true; },
      sound: (kind) => this.audio.ui(kind),
      lang: (next) => setLang(next),
      fresh: () => this._newJourney(),
      home: () => location.assign(homeUrl()),
      buzz: () => this.ui.setBuzz(canBuzz(), toggleBuzz()),
      menu: () => {
        const calendar = !!this.challenge && season().on && this.state === 'results';
        this.toTitle();
        if (calendar) this.challenges.open();
      },
    });
    onLang(() => this._relabel());
    this.online = new Online(() => this._onlineSnapshot());
    this.online.ranked = !(q.has('manual') || q.has('autopilot') || q.has('night'));
    this.players = new Players(this.online, {
      opening: () => { if (this.state === 'play' && !this.paused) this.togglePause(true); },
      closed: () => {},
      joined: () => this.online.changed(),
    });
    this.online.start();
    this.challenges = new Challenges({ play: (ch) => this.startChallenge(ch), sound: (kind) => this.audio.ui(kind), board: (seed) => this.online.fetchChallenge(seed) });
    this.sharePanel = new SharePanel({ sound: (kind) => this.audio.ui(kind) });
    this._startLabel();
    if (this.pending && this.pending.locked) {
      const { key, door } = this.pending;
      this.pending = null;
      if (door && season().on) this.challenges.open(this.challenges.lockedMessage(key));
      else this.lockedKey = key;
      this._startLabel();
    }
    this.ui.setSeed(this._seedLabel());
    this.ui.setMuted(this.audio.muted);
    this.ui.setBuzz(canBuzz(), buzzOn());

    // browsers only let audio begin from inside a real user gesture
    const wake = () => this.audio.start();
    window.addEventListener('pointerdown', wake, { capture: true });
    window.addEventListener('keydown', wake, { capture: true });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this._sync();
      else if (this.state === 'play' && !this.paused) this.togglePause(true);
    });
    window.addEventListener('storage', () => this._sync());
    window.addEventListener('pagehide', () => this._remember());
    this._watchContext();

    // first frame, then lift the curtain
    this._snapCam();
    this.last = performance.now();
    this.manual = q.has('manual'); // tests drive frames themselves
    if (!this.manual) renderer.setAnimationLoop((now) => this.tick(now));
    requestAnimationFrame(() => this.ui.hideLoading());
  }

  _wireWorld() {
    this.world.onGreatTier = (i) => {
      if (this.state !== 'play') return;
      const G = this.world.great;
      this.audio.tier(i);
      const tierY = 3 + i * 2.2;
      _v.copy(G.pos).addScaledVector(G.n, tierY);
      this.fx.burst(_v, G.n, 40, CFG.bulbColors, { speed: 9, life: 1.0, size: 0.45, spread: 1.4, upBias: 0.2, jitter: 3 });
      this.ui.popup(_v2.copy(G.top), t(i === 4 && (this.treeReady || this.world.params.classic) ? 'tree.ready' : 'tree.glows'), 'note', 1.6);
    };
  }

  _watchContext() {
    let timer = 0;
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.state === 'play' && !this.paused) this.togglePause(true);
      this.ui.notice(t('gpu.lost'));
      clearTimeout(timer);
      timer = setTimeout(() => this.ui.notice(t('gpu.lost'), t('gpu.reload')), CONTEXT_PATIENCE_MS);
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      clearTimeout(timer);
      this.dirty = true;
      this.ui.notice('');
    });
  }

  _freshNight() {
    this.treeReady = false;
    this.ending = false;
    this.crowned = false;
    this.kingCame = false;
    this.bonus = 0;
    this.goalT = 0;
    this.tellGoals = false;
    this.guideOn = false;
    this.guideFor = '';
    this.guideT = 0;
    this.guideTold = 0;
    this.guideEnd = 0;
  }

  _remember() {
    if (!this.manual) saveSeen(this.seen);
  }

  // ============================================================ sizing

  resize() {
    const w = view.w, h = view.h;
    const budget = 3.3e6; // cap the pixel count: bloom + MSAA at 4K is not a kindness
    const pr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (w * h))) * this.quality;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.final.uniforms.uAspect.value = w / h;
    this.dirty = true;
    this.titleView.stale = true;
  }

  _frameTitle() {
    const T = this.titleView, free = this.ui.titleGap();
    T.stale = false;
    if (!free) return;
    const room = (free.bottom - free.top) / view.h, tall = clamp((1.3 - view.w / view.h) / 0.8);
    T.far = clamp(TITLE_BOO / Math.max(0.05, room), 1, 1.5);
    T.lift = 0.5 - (free.top + free.bottom) / 2 / view.h - tall * TITLE_SINK / T.far;
  }

  _setQuality(q) {
    this.quality = clamp(Math.round(q * 100) / 100, QUALITY.min, 1);
    this.perf.skip = 0.5;
    this.resize();
  }

  _tuneQuality(dt) {
    const p = this.perf, Q = QUALITY;
    if (this.paused || document.hidden || this.state === 'results' || dt > 0.5) { p.acc = 0; p.n = 0; return; }
    if (p.skip > 0) { p.skip -= dt; return; }
    p.acc += dt;
    p.n++;
    if (p.acc < Q.window || p.n < 12) return;
    const avg = p.acc / p.n, span = p.acc;
    p.acc = 0;
    p.n = 0;
    if (p.climbing) {
      p.climbing = false;
      if (avg > Q.slow) {
        p.wait = Math.min(Q.maxWait, p.wait * 2);
        this._setQuality(this.quality - Q.step);
        return;
      }
    }
    if (p.base) {
      if (avg < p.base * Q.gain) p.base = 0;
      else if (p.tries < Q.tries && this.quality > Q.min) {
        p.tries++;
        this._setQuality(this.quality - Q.step);
        return;
      } else {
        p.cap = p.base;
        p.base = 0;
        this._setQuality(p.from);
        return;
      }
    }
    if (avg > Q.slow) {
      p.calm = 0;
      if (this.quality <= Q.min || (p.cap && avg < p.cap * 1.25)) return;
      p.base = avg;
      p.from = this.quality;
      p.tries = 1;
      this._setQuality(this.quality - Q.step);
    } else if (this.quality < 1 && avg < Q.good) {
      p.calm += span;
      if (p.calm < p.wait) return;
      p.calm = 0;
      p.climbing = true;
      this._setQuality(this.quality + Q.step);
    } else p.calm = 0;
  }

  // ============================================================ tonight's biome & weather

  /** Dress the scene for the world we've just been given: its biome's colours, its weather, its wind. */
  _applyLook() {
    const P = this.world.params, B = P.biome;
    this.scene.fog.color.setHex(B.fog);
    this.fogK = P.weather.fog;
    this.ambient.color.setHex(B.ambient);
    this.ambient.intensity = B.ambientK;
    this.key.color.setHex(B.key);
    this.fill.color.setHex(B.fill);
    // Wind on a sphere has to go round something. It circles an axis square to where the night
    // begins, so the start is in the thick of it; it dies away toward the axis's two ends.
    const r = new RNG(this.seed + ':wind:' + this.world.night);
    this.windAxis = anyTangent(this.world.start).applyAxisAngle(this.world.start, r.range(0, TAU)).normalize();
    this.gust = 0;
    this.sky.setLook(P, this.windAxis);
  }

  // ============================================================ progression

  /** Starting on a later night (?night=3) assumes two-star nights before it, so it isn't a cold start. */
  _assumedProgress(night) {
    const P = CFG.progress, n = Math.max(0, night - 1);
    return {
      len: Math.min(P.maxStartLen, CFG.garland.startLen + n * (2 * P.lenPerStar + 5)),
      speed: Math.min(P.maxSpeed, 1 + n * 2 * P.speedPerStar),
    };
  }

  /** What tonight's performance is worth on the next night. */
  _reward(stars) {
    const P = CFG.progress, pr = this.prog;
    const gained = Math.max(0, this.garland.maxLen - pr.len);
    const len = Math.min(P.maxStartLen - pr.len, Math.round(gained * P.keep) + stars * P.lenPerStar);
    const speed = Math.min(P.maxSpeed - pr.speed, stars * P.speedPerStar);
    return { len: Math.max(0, len), speed: Math.max(0, +speed.toFixed(3)), wreath: !this.challenge && this.goals.all };
  }

  _nextProgress() {
    const from = this.progAtStart, won = this.reward;
    return { len: from.len + won.len, speed: +(from.speed + won.speed).toFixed(3), wreath: won.wreath };
  }

  _settle() {
    const spirit = this.world.shown;
    this.stars = this.won ? 3 : spirit >= 0.75 ? 2 : spirit >= 0.4 ? 1 : 0;
    this.need = this._treeNeed();
    this.reward = this._reward(this.stars);
    if (this.challenge) return;
    this.ahead = bestOf(this.ahead, { seed: this.seed, night: this.night + 1, score: Math.round(this.score), prog: this._nextProgress() });
    if (this.keeps && this.online.ranked) this.known = saveRun(this.ahead, this.keeps, this.known);
  }

  _sync() {
    if (this.state !== 'title' || !this.keeps) return;
    const now = this.keeps === 'visit' ? loadVisit(this.seed) : loadRun();
    if (!now || now.sum === this.known) return;
    Object.assign(this, { known: now.sum, seed: now.seed, night: now.night, score: now.score, scoreAtStart: now.score, prog: { ...now.prog } });
    this._showPlanet();
    this._startLabel();
    this.online?.changed();
  }

  _showPlanet() {
    this._retire(this.world);
    const W = this.world = new World(this.scene, this.seed, this.night);
    this._wireWorld();
    this.ghost.setWorld(W);
    this.ghost.place(W.start, W.startUp);
    this.garland.setWorld(W);
    this.humbugs.reset(W);
    this.presents.reset(W);
    this._applyLook();
    this.worldFresh = true;
    this.titleView.stale = true;
    this._snapCam();
    this.ui.setSeed(this._seedLabel());
  }

  _snapCam() {
    const { want } = this.cam;
    this._desired(want);
    this.cam.pos.copy(want.pos);
    this.cam.target.copy(want.target);
    this.cam.up.copy(want.up);
    this.cam.lift = want.lift;
  }

  _progText(pr = this.prog) {
    const pct = Math.round((pr.speed - 1) * 100);
    return t('prog.lights', { m: Math.round(pr.len) }) + (pct > 0 ? t('prog.speed', { pct }) : '');
  }

  _seedLabel() {
    return this.seed + (this.best ? t('seed.best', { score: num(this.best) }) : '');
  }

  _pauseInfo() {
    const P = this.world.params;
    if (this.challenge) return t('pause.infoMode', { mode: modeLabel(this.challenge), biome: t('biome.' + P.biomeKey), weather: t('weather.' + P.weatherKey) });
    return t('pause.info', { n: this.night, biome: t('biome.' + P.biomeKey), weather: t('weather.' + P.weatherKey), progress: this._progText() });
  }

  _onlineSnapshot() {
    const state = this.state === 'title' ? 'title' : this.state === 'results' ? 'results' : this.paused ? 'paused' : 'play';
    const spirit = this.world ? this.world.spirit : 0;
    return { state, night: this.night, score: Math.max(0, Math.round(this.score)), spirit: Math.min(100, Math.max(0, Math.round(spirit * 100))) };
  }

  _relabel() {
    this.ui.relabel();
    this.ui.setSeed(this._seedLabel());
    if (this.state !== 'title') this.ui.setPauseInfo(this._pauseInfo());
    this.ui.setGoals(this.goals.list);
    this.ui.setBuzz(canBuzz(), buzzOn());
    this._startLabel();
    this.challenges?.render();
  }

  // ============================================================ timers

  after(sec, fn) {
    this.timers.push({ t: sec, fn });
  }

  _timers(dt) {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        t.fn();
      }
    }
  }

  // ============================================================ flow

  start() {
    if (this.state !== 'title' || this.challenges.isOpen || this.sharePanel.isOpen || this.players.isOpen) return;
    this.lockedKey = '';
    this.audio.start();
    if (this.pending) this.startChallenge(this.pending);
    else this.startNight(this.night);
  }

  startChallenge(ch) {
    if (this.state === 'play' || this.state === 'finale') return;
    this.pending = null;
    if (!this.challenge) {
      if (this.state === 'results') this._moveOn();
      this.run = { seed: this.seed, night: this.night, score: this.score, prog: { ...this.prog } };
    }
    this.challenges.close();
    this.lockedKey = '';
    this.challenge = ch;
    this.seed = ch.seed;
    this.score = 0;
    this.prog = this._assumedProgress(ch.night);
    this.worldFresh = false;
    this.audio.start();
    this.startNight(ch.night);
  }

  _moveOn() {
    if (!this.ahead) return;
    const { night, score, prog } = this.ahead;
    Object.assign(this, { night, score, scoreAtStart: score, prog: { ...prog }, ahead: null });
  }

  _newJourney() {
    if (this.state !== 'title' || this.pending) return;
    const again = this.keeps === 'visit';
    const old = again ? loadVisit(this.seed) : loadRun();
    Object.assign(this, { known: old ? old.sum : 0, night: 1, score: 0, scoreAtStart: 0, prog: this._assumedProgress(1) });
    if (!again) {
      Object.assign(this, { seen: {}, seed: randomSeed() });
      this._remember();
      if (this.keeps) tidyAddress();
    }
    this._showPlanet();
    this._startLabel();
    this.online?.changed();
  }

  toTitle() {
    if (this.state === 'title') return;
    if (this.challenge) {
      const { seed, night, score, prog } = this.run || { seed: this.seed, night: 1, score: 0, prog: this._assumedProgress(1) };
      Object.assign(this, { seed, night, score, prog, challenge: null, run: null });
      this.worldFresh = false;
    } else if (this.ahead) this._moveOn();
    else {
      this.score = this.scoreAtStart;
      this.prog = { ...this.progAtStart };
    }
    this.timers.length = 0;
    this.lighting = 0;
    this.paused = false;
    this.state = 'title';
    document.body.classList.remove('photo');
    this.shareInfo = null;
    this.sharePanel.close();
    this.input.enabled = true;
    this.input.take('boo');
    this.garland.clear(true);
    this.garland.enabled = false;
    this.garland.bonus = 0;
    this.humbugs.enabled = false;
    this.humbugs.calm = true;
    this.pickups.clear();
    this.wreath.stop();
    this.wreathHeld = false;
    this.power = 0;
    this.rush = 0;
    this._freshNight();
    this.world.great.call = false;
    if (this.ghost.hatState !== 'on') this.ghost.resetHat();
    this.ui.showResults(null);
    this.ui.showPause(false);
    this.ui.showHUD(false);
    this.ui.clearBanner();
    this.ui.hint(null);
    this.ui.setWreath(false);
    this.ui.setPower(false);
    this.ui.setBuffs(this.buffs = []);
    this.ui.setHatArrow(null);
    this.ui.setMarkers(this.markers.fill(null), this.camera);
    this.ui.showTitle(true);
    this.ui.setSeed(this._seedLabel());
    this._startLabel();
    this._sync();
    this.challenges.render();
    this.setCam('title', 1.6);
    this.audio.setMode('title');
    this.online?.changed();
  }

  _startLabel() {
    const ch = this.pending;
    const label = ch
      ? ch.door ? t('title.playDoor', { n: ch.door }) : t('title.playDaily', { date: dateLabel(ch.key) })
      : this.night > 1 ? t('title.continue', { n: this.night }) : t('title.start');
    const note = ch && ch.vs ? t('mode.beat', { score: num(ch.vs) }) : this.lockedKey ? t('mode.locked', { date: dateLabel(this.lockedKey) }) : '';
    this.ui.setStartLabel(label, note, ch || note ? [] : this._titleLinks());
    this.titleView.stale = true;
  }

  _titleLinks() {
    const links = [], own = this.keeps === 'run' ? null : loadRun();
    if (own) links.push({ id: 'btn-home', text: t('title.back', { n: own.night }), go: 'home' });
    if (this.night > 1 && (this.keeps || !own)) links.push({ id: 'btn-new', text: t(this.keeps === 'visit' ? 'title.again' : 'title.new'), sure: t('title.newSure', { n: this.night }), go: 'fresh' });
    return links;
  }

  planetName() {
    const r = new RNG(this.seed + ':name:' + this.night);
    return r.pick(NAME_A) + r.pick(NAME_B);
  }

  _retire(world) {
    if (this.retired) this.retired.dispose();
    world.group.removeFromParent();
    this.retired = world;
  }

  startNight(n) {
    this.sharePanel.close();
    this.timers.length = 0;
    this.lighting = 0;
    document.body.classList.remove('photo');
    resetZoom();
    this.ui.showResults(null);
    this.ui.clearBanner();
    this.ui.hint(null);
    if (!this.worldFresh || n !== this.world.night) {
      this._retire(this.world);
      this.world = new World(this.scene, this.seed, n);
      this._wireWorld();
    }
    Object.assign(this.perf, { acc: 0, n: 0, skip: 2, base: 0, calm: 0, climbing: false });
    this.worldFresh = false;
    const W = this.world, g = this.ghost;
    this.night = n;
    g.setWorld(W);
    g.resetHat();
    g.place(W.start, W.startUp);
    this.garland.setWorld(W);
    this.garland.clear(false);
    this.garland.maxLen = this.prog.len;
    this.garland.enabled = true;
    this.humbugs.reset(W);
    this.humbugs.enabled = true;
    this.presents.reset(W);

    this._applyLook();
    this.elapsed = 0;
    this.duration = W.params.duration;
    this.booCool = 0;
    this.streak = 0;
    this.streakT = 0;
    this.pickups.reset(n, W.params.weather.pickups, W.params.classic ? null : (part) => {
      const dice = new RNG(`${this.seed}:pickups:${n}:${part}`);
      return () => dice.next();
    });
    this.wreath.stop();
    this.wreathHeld = !!this.prog.wreath && !this.challenge;
    this.wreathGood = false;
    this.wreathScanT = 0;
    this.ui.setWreath(false);
    this.power = 0;
    this.rush = 0;
    this.garland.bonus = 0;
    this.ui.setPower(false);
    this.ui.setBuffs(this.buffs = []);
    this.markers.fill(null);
    this.progAtStart = { ...this.prog };
    this.reward = { len: 0, speed: 0, wreath: false };
    this._freshNight();
    W.great.call = false;
    this.warned = false;
    this.lastTick = -1;
    this.won = false;
    this.apTarget = null;
    this.stats = freshStats();
    if (this.challenge || (this.ahead && this.ahead.night !== n + 1)) this.ahead = null;
    this.goals.reset(W, !W.params.classic && (n > 1 || !!this.challenge));
    this.ui.setGoals(this.goals.list);
    this.scoreAtStart = this.score;
    this.state = 'play';
    this.paused = false;
    this.input.enabled = true;
    this.input.take('boo');
    this.online?.changed();

    this.setCam('play', 2.3);
    this.ui.showTitle(false);
    this.ui.showPause(false);
    this.ui.showHUD(true);
    this.ui.setSpirit(0);
    this.ui.setScore(this.score, true);
    this.ui.setLights(this.garland.maxLen);
    this.ui.setClock(0, this.duration);
    this.audio.setMode('play');
    const P = W.params, carried = this.prog.len > CFG.garland.startLen || this.prog.speed > 1;
    if (this.challenge) this.ui.banner(modeLabel(this.challenge), `${this.planetName()} · ${t('biome.' + P.biomeKey)} · ${t('weather.' + P.weatherKey)}`);
    else this.ui.banner(t('night.title', { n }), n === 1 ? t('night.first', { planet: this.planetName() }) : `${this.planetName()} · ${t('biome.' + P.biomeKey)} · ${t('weather.' + P.weatherKey)}`);
    this.ui.setPauseInfo(this._pauseInfo());
    // after night one: what the weather will do tonight, and what you've brought with you
    const brief = [];
    const note = t('weatherNote.' + P.weatherKey);
    if (note) brief.push(`<b>${t('weather.' + P.weatherKey)}</b>: ${note}.`);
    const mark = W.landmark && !P.classic ? W.landmark.kind : '';
    if (P.boss && !this.seen.king) {
      this.seen.king = true;
      brief.length = 0;
      brief.push(t('king.hint'));
    } else if (mark && !this.seen['mark_' + mark]) {
      this.seen['mark_' + mark] = true;
      brief.length = 0;
      brief.push(t('mark.hint.' + mark));
    }
    if (carried) {
      const pct = Math.round((this.prog.speed - 1) * 100);
      brief.push(t('night.carry', { m: Math.round(this.prog.len), speed: pct > 0 ? t('night.carrySpeed', { pct }) : '' }));
    }
    if (this.wreathHeld) brief.push(t('night.wreath'));
    if (n > 1 && brief.length) this.after(1.6, () => { if (this.state === 'play') this.ui.hint(brief.join(' '), 8); });
    this.tellGoals = this.goals.list.length > 0 && !this.ui.goalsInView();
    if ((n === 1 || this.challenge) && !this.seen.loop) {
      this.after(2.6, () => { if (!this.seen.loop) this.ui.hint(t('hint.firstLoop'), 9); });
      this._placeGuide();
      this.humbugs.hold = this.pickups.hold = n === 1 && !P.classic;
    }
  }

  _hinting() {
    return this.ui.hintEl.classList.contains('on');
  }

  togglePause(force) {
    if (this.state !== 'play') return;
    this.paused = force === undefined ? !this.paused : force;
    this.ui.showPause(this.paused);
    this.last = performance.now();
    this.dirty = true;
    if (!this.paused) resetZoom();
    this.online?.changed();
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.ui.setMuted(this.audio.muted);
  }

  finish(win) {
    if (this.state !== 'play') return;
    const W = this.world, classic = W.params.classic, R = CFG.rules;
    this._checkGoals(true);
    this.state = 'finale';
    this.won = win;
    W.great.call = false;
    this.input.enabled = false;
    this.garland.clear(true);
    this.garland.enabled = false;
    this.humbugs.enabled = false;
    this.humbugs.calm = true;
    this.ui.hint(null);
    this.ui.showHUD(false);
    this.ui.setHatArrow(null);
    this.ui.setMarkers(this.markers.fill(null), this.camera);
    this.pickups.clear();
    this.wreath.stop();
    this.wreathHeld = false;
    this.ui.setWreath(false);
    this.power = 0;
    this.rush = 0;
    this.garland.bonus = 0;
    this.ui.setBuffs(this.buffs = []);
    // whatever happened to the hat, Boo gets it back for the party
    if (this.ghost.hatState !== 'on') {
      for (const b of this.humbugs.list) if (b.hasHat) { b.hasHat = false; b.hat.visible = true; }
      this.humbugs.thief = null;
      this.ghost.resetHat();
    }
    this.timeLeft = Math.max(0, this.duration - this.elapsed);
    const spirit = W.spirit;
    if (win && !classic) this.bonus = Math.min(R.winMax, R.win + R.winNight * this.night) + Math.ceil(this.timeLeft) * R.spare + (this.crowned ? 0 : R.byHand);
    this.score += Math.round(spirit * 100) * 20 + (win && classic ? Math.ceil(this.timeLeft) * 25 : this.bonus);
    this._settle();
    this.cam.orbit = Math.atan2(this.ghost.p.z, this.ghost.p.x);
    this.setCam('finale', 3.4);
    this.audio.setMode('finale');

    if (win) {
      W.great.starTarget = 1;
      this.after(0.9, () => this._goldenWave());
      this.flash = 0.55;
      this.audio.fanfare();
      buzz([60, 60, 60, 60, 200]);
      this.ui.banner(t('banner.saved'), t(classic || this.crowned ? 'banner.savedSub' : 'banner.byHand', { n: num(R.byHand) }), 'low');
      this.humbugs.list.slice().forEach((b, i) => this.after(0.4 + i * 0.16, () => this._wrapBug(b, i, 1, 1, true)));
      for (let i = 0; i < 20; i++) this.after(0.7 + i * 0.33 + Math.random() * 0.2, () => this._firework(2.6));
      this.after(1.2, () => this.audio.toll(0, 0.22));
    } else {
      this.ui.banner(t('banner.midnight'), t('banner.midnightSub', { pct: Math.round(spirit * 100) }), 'low');
      for (let i = 0; i < 4; i++) this.audio.toll(i * 1.25, 0.3);
      this.audio.sad();
      const n = Math.round(spirit * 8);
      for (let i = 0; i < n; i++) this.after(1.2 + i * 0.45, () => this._firework(2.0));
    }
    this.after(win ? 7.4 : 5.6, () => this.showResults());
  }

  _goldenWave() {
    const W = this.world;
    W.onWave = (o) => {
      const big = o.big || o.type === 'house';
      this.fx.burst(o.top, o.n, big ? 16 : 6, CFG.bulbColors, { speed: big ? 9 : 6, life: 0.9, size: big ? 0.62 : 0.46 });
    };
    W.wave();
  }

  _firework(power) {
    const W = this.world;
    const lit = W.lightables.filter((o) => o.lit);
    const n = lit.length && Math.random() < 0.7 ? lit[(Math.random() * lit.length) | 0].n : W.pole;
    const t1 = anyTangent(n), t2 = _v.crossVectors(n, t1);
    const at = offsetOnSphere(n, t1, t2, Math.random() * TAU, (Math.random() * 6) / CFG.R);
    const cols = CFG.bulbColors;
    const a = cols[(Math.random() * cols.length) | 0], b = cols[(Math.random() * cols.length) | 0];
    // mostly one colour with a pinch of a second, slightly dimmed so overlapping sparks stay colourful
    const dim = (c) => [c[0] * 0.62, c[1] * 0.62, c[2] * 0.62];
    this.fx.firework(at, W, [dim(a), dim(a), dim(a), dim(b)], power);
    this.audio.whistle();
  }

  showResults() {
    const W = this.world, win = this.won, spirit = W.spirit, stars = this.stars, best = this.ahead;
    const pct = Math.round(spirit * 100);
    const far = stars === 2 && !W.params.classic && W.lightables.length - W.litCount > NEARLY;
    const copy = [t('res.title' + stars), t(far ? 'res.sub2far' : 'res.sub' + stars, { pct, planet: this.planetName(), ready: Math.round(this.need * 100) })];
    const from = this.progAtStart, bits = [];
    const rw = best ? { len: best.prog.len - from.len, speed: best.prog.speed - from.speed, wreath: best.prog.wreath } : this.reward;
    if (rw.len > 0) bits.push(t('res.keepLen', { m: rw.len }));
    if (rw.speed > 0) bits.push(t('res.keepSpeed', { pct: Math.round(rw.speed * 100) }));
    if (rw.wreath) bits.push(t('res.keepWreath'));
    const last = bits.length > 2 ? bits.pop() : '';
    const got = last ? bits.join(', ') + t('res.and') + last : bits.join(t('res.and'));
    let keep = got ? t('res.keep', { n: this.night + 1, bits: got }) : stars ? '' : t('res.earnStar');
    if (best && best.score > Math.round(this.score)) keep += (keep ? '<br>' : '') + t('res.keepBest', { n: this.night, score: num(best.score) });
    this._remember();
    const ch = this.challenge;
    const record = ch ? saveRecord(ch.key, { score: Math.round(this.score), stars }) : null;
    const day = 86400000;
    const live = !ch || ch.key === dayKey() || ch.key === dayKey(new Date(Date.now() - day));
    const vs = ch && ch.vs ? t(this.score > ch.vs ? 'mode.beaten' : 'mode.notBeaten', { score: num(ch.vs) }) : '';
    const isBest = ch ? record.isBest : this.score > this.best;
    if (isBest && !ch) {
      this.best = this.score;
      try { localStorage.setItem('boomas.best', String(this.best)); } catch (_) { /* ignore */ }
    }
    this.state = 'results';
    this.ui.clearBanner();
    this.lastResult = { win, spirit, stars, night: this.night, score: this.score, wrapped: this.stats.wrapped };
    // keep the party going behind the score card
    const encore = () => {
      if (this.state !== 'results') return;
      this._firework(2.2);
      this.after(0.7 + Math.random() * 0.9, encore);
    };
    if (stars >= 2) this.after(0.4, encore);
    this.ui.showResults({
      title: copy[0], sub: copy[1], win, spirit, stars, night: this.night,
      loops: this.stats.loops, biggest: this.stats.biggest, wrapped: this.stats.wrapped, live: this.stats.live,
      bonus: this.bonus, timeLeft: this.timeLeft, score: this.score, best: this.best, isBest: isBest && (!ch || !record.first), keep: ch ? vs : keep,
      mode: ch ? modeLabel(ch) : '', challenge: !!ch,
      bestText: ch ? t(ch.door ? 'res.bestDoor' : ch.key === dayKey() ? 'res.bestDaily' : 'res.bestChallenge', { score: num(record.score) }) : '',
      menu: ch && season().on ? 'res.calendar' : 'res.menu',
    });
    this._prepareShare(copy[0], stars, spirit);
    const notes = {
      ok: ['online.sent', true], unranked: ['online.unranked', false], not_joined: ['online.notJoined', false],
      error: ['online.sendFailed', false], too_fast: ['online.tooFast', false], night_mismatch: ['online.notSeen', false],
      closed: ['mode.closed', false], not_open: ['online.rejected', false],
    };
    const shown = (status) => {
      const [key, good] = notes[status] || ['online.rejected', false];
      this.ui.setOnlineNote(t(key), good, status === 'not_joined' ? () => this.players.open() : null);
    };
    this.ui.setOnlineNote('', true);
    this.ui.setShareNote('');
    if (!live) { shown('closed'); return; }
    if (!this.online.joined) shown('not_joined');
    else if (!this.online.ranked) shown('unranked');
    else this.ui.setOnlineNote(t('online.sending'), false);
    this.online
      .submit({ score: Math.max(0, Math.round(this.score)), night: this.night, stars, spirit: Math.round(spirit * 100), wrapped: this.stats.wrapped, loops: this.stats.loops, seed: this.seed }, ch ? 'challenge' : 'score')
      .then(({ status, rank, players }) => {
        if (this.state !== 'results' || ch !== this.challenge) return;
        if (status === 'ok' && ch) this.players.today = null;
        if (status === 'ok' && ch && rank > 0) this.ui.setOnlineNote(t('mode.rank', { rank, total: players }), true);
        else shown(status);
      });
  }

  _prepareShare(title, stars, spirit) {
    const ch = this.challenge;
    const score = Math.max(0, Math.round(this.score));
    const url = ch ? linkTo(ch, score) : `${location.origin}${location.pathname}?seed=${encodeURIComponent(this.seed)}`;
    const row = '⭐'.repeat(stars) || '🪨';
    const pct = Math.round(spirit * 100);
    const text = ch
      ? t('share.daily', { date: dateLabel(ch.key), score: num(score), stars: row, url })
      : t('share.text', { n: this.night, seed: this.seed, pct, stars: row, score: num(score), wrapped: this.stats.wrapped, url });
    const mode = ch ? modeLabel(ch) : t('night.title', { n: this.night });
    this.shareInfo = {
      text, url, name: ch ? ch.seed : `noite-${this.night}`,
      card: {
        mode, title, stars, score: num(score), pts: t('share.pts'), cta: t('share.cta'), by: t('share.by'), link: 'opzywl.github.io/boo-christmas',
        stats: t('share.stats', { pct, wrapped: this.stats.wrapped }),
      },
    };
    const seq = ++this.shareSeq;
    if (this.shareCard) URL.revokeObjectURL(this.shareCard.url);
    this.shareCard = null;
    this.sharePending = true;
    this.shareReady = new Promise((done) => {
      const settle = () => {
        if (seq === this.shareSeq) {
          this.sharePending = false;
          if (!this.shareCard) this.sharePanel.update(null);
        }
        done();
      };
      this.after(0.9, () => {
        if (seq !== this.shareSeq || this.state !== 'results') { settle(); return; }
        makeCard((w, h) => this._portrait(w, h), this.shareInfo.card)
          .then((card) => {
            if (seq !== this.shareSeq) { URL.revokeObjectURL(card.url); return; }
            this.shareCard = card;
            this.sharePanel.update(card);
          })
          .catch((err) => { console.warn('share picture:', err); })
          .finally(settle);
      });
    });
  }

  _portrait(w, h) {
    const { renderer, camera } = this;
    const { mode, blend } = this.cam;
    if (mode !== 'finale' || blend < 1) { this.render(); return this.canvas; }
    const keep = { fov: camera.fov, pos: camera.position.clone(), quat: camera.quaternion.clone() };
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      this.final.uniforms.uAspect.value = w / h;
      const want = this._desired(this.shareView);
      camera.position.copy(want.pos);
      camera.up.copy(want.up);
      camera.fov = want.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(want.target);
      camera.updateMatrixWorld();
      this.render();
      const shot = document.createElement('canvas');
      shot.width = w;
      shot.height = h;
      shot.getContext('2d').drawImage(this.canvas, 0, 0, w, h);
      return shot;
    } finally {
      camera.position.copy(keep.pos);
      camera.quaternion.copy(keep.quat);
      camera.fov = keep.fov;
      this.resize();
      camera.updateMatrixWorld();
      this.render();
    }
  }

  async share() {
    const info = this.shareInfo;
    if (!info || this.sharing) return;
    if (!canShareNatively()) { this.sharePanel.open(this.shareCard, info, this.sharePending); return; }
    this.sharing = true;
    try {
      if (!this.shareCard) await Promise.race([this.shareReady, new Promise((done) => { setTimeout(done, 900); })]);
      if (this.shareInfo !== info) return;
      const status = await nativeShare(this.shareCard, info.text);
      if (this.shareInfo !== info) return;
      if (status === 'ios') this.ui.setShareNote(t('share.iosCopied'));
      else if (status === 'failed') this.sharePanel.open(this.shareCard, info, this.sharePending);
    } finally {
      this.sharing = false;
    }
  }

  // ============================================================ the BOO

  boo() {
    const g = this.ghost, W = this.world;
    if (this.booCool > 0 || !g.booReady) { this.audio.booNotReady(); return; }
    this.booCool = CFG.boo.cooldown;
    g.boo();
    this.audio.boo();
    this.ui.booFired();
    buzz(25);
    this.after(0.09, () => {
      const n = g.p.clone();
      const rad = CFG.boo.radius;
      this.fx.ring(n, W, [0.6, 0.85, 2.0], 1.0, rad, 0.62, 0.15);
      this.fx.ring(n, W, [0.28, 0.42, 1.0], 0.5, rad * 0.7, 0.8, 0.34);
      this.fx.addShake(0.55);
      this.sky.blastSnow(n);
      this.minimap.ping(n, 'boo');
      this.shockT = 0;
      this.ui.popup(g.headWorld(_v, 2.3), 'BOO!', 'boo', 0.85);
      this.fx.burst(g.pos, g.p, 30, [[1.4, 2.2, 4.2], [3, 3.2, 3.6]], { speed: 12, life: 0.5, size: 0.42, gravity: 2, drag: 2.6, spread: 1.6, upBias: 0.1 });
      const flipped = this.humbugs.boo(n, rad);
      W.life?.boo(n, rad);
      for (const o of W.near(n, rad)) {
        const delay = Math.acos(clamp(o.n.dot(n), -1, 1)) * CFG.R * 0.04;
        this.after(delay, () => {
          W.jolt(o, 5.5);
          if (o.type === 'tree') this.fx.snowPuff(o.top, o.n, 4, 2.2, 0.75);
        });
      }
      if (flipped && !this.seen.flip) {
        this.seen.flip = true;
        this.ui.hint(t('hint.bellyUp'), 6);
      }
    });
  }

  // ============================================================ loops

  onLoop({ pts, bulbs }) {
    const W = this.world, g = this.ghost;
    // every bulb in the loop bursts into sparks
    bulbs.forEach((b, i) => {
      this.fx.burst(b.pos, _n.copy(b.pos).normalize(), 2, CFG.bulbColors[b.ci], { speed: 3.6, life: 0.55, size: 0.3, gravity: 5, delay: i * 0.004 });
    });

    const c = new THREE.Vector3();
    for (const p of pts) c.add(p);
    if (c.lengthSq() < 1e-8) return;
    c.normalize();
    const e1 = anyTangent(c), e2 = new THREE.Vector3().crossVectors(c, e1);
    const plane = [];
    for (const p of pts) {
      const v = new THREE.Vector2();
      if (!gnomonic(p, c, e1, e2, v)) { this.audio.fizzle(); return; }
      plane.push(v);
    }
    const area = Math.abs(polyArea(plane)) * CFG.R * CFG.R;
    if (area < CFG.garland.minArea) { this.audio.fizzle(); return; }

    const inside = (n) => n.dot(c) > 0.2 && gnomonic(n, c, e1, e2, _p2) && pointInPoly(_p2.x, _p2.y, plane);
    const rules = !W.params.classic;
    const crown = rules && this.treeReady && !this.ending && inside(W.pole);
    const lights = W.lightables.filter((o) => !o.lit && inside(o.n));
    const caught = this.humbugs.select(inside);
    const slipped = caught.filter((b) => this.humbugs.slips(b));
    const bugs = caught.filter((b) => !slipped.includes(b));
    const holes = rules ? W.burrows.filter((h) => !h.closed && inside(h.n)) : [];
    const count = lights.length + bugs.length + holes.length;
    const center = W.surface(c, 2.4);

    // was that the wreath's ring? A perfect circle uses the wreath up; any other loop just lays a
    // fresh ring from where Boo is now.
    let perfect = false;
    if (this.wreath.on) {
      perfect = this.wreath.matches(c, area);
      if (perfect) this.wreath.stop(); else this._anchorWreath();
    }

    for (const b of slipped) this._slip(b, c, inside);
    if (crown) this._crown();
    if (count === 0) {
      this.fx.fill(pts, plane, W, crown ? [1.15, 0.8, 0.3] : [0.14, 0.22, 0.5]);
      if (crown) this.audio.loopClose(NEARLY);
      if (crown || slipped.length) return;
      this.audio.fizzle();
      if (rules && inside(W.pole)) this.ui.popup(center, t('pop.treeSoon', { pct: Math.round(this._treeNeed() * 100) }), 'note', 1.8);
      else this.ui.popup(center, t(W.lightables.some((o) => o.lit && inside(o.n)) ? 'pop.already' : 'pop.nothing'), 'note', 1.3);
      return;
    }

    this.streak = this.streakT > 0 ? this.streak + 1 : 1;
    this.streakT = STREAK_TIME;
    const streakMul = 1 + Math.min(this.streak - 1, 8) * 0.25; // caps at ×3

    // Bonuses. Each one that applies multiplies the whole loop, and they stack.
    const live = bugs.filter((b) => this.humbugs.isLive(b)); // still on their feet: the hard way to catch one
    const B = CFG.bonus, bonuses = [];
    if (streakMul > 1) bonuses.push([t('bonus.streak'), streakMul]);
    if (live.length) bonuses.push([live.length > 1 ? t('bonus.liveN', { n: live.length }) : t('bonus.live'), B.live + (live.length - 1) * B.liveExtra]);
    if (bugs.length > 1) bonuses.push([t(bugs.length === 2 ? 'bonus.pair' : bugs.length === 3 ? 'bonus.trio' : 'bonus.swarm'), 1 + (bugs.length - 1) * B.pack]);
    if (perfect) bonuses.push([t('bonus.circle'), B.circle]);
    const mul = bonuses.reduce((k, b) => k * b[1], 1);

    this.stats.loops++;
    this.stats.biggest = Math.max(this.stats.biggest, count);
    this.stats.live += live.length;
    this.stats.bestMul = Math.max(this.stats.bestMul, count * mul);
    this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
    if (perfect) this.stats.circles++;
    if (bugs.length > 1) this.stats.packs++;
    buzz(Math.min(12 + 6 * count, 60));
    if (!this.seen.loop) {
      this.seen.loop = true;
      this.ui.hint(t('hint.lovely'), 6);
      if (rules) {
        this.humbugs.spawnT = Math.min(this.humbugs.spawnT, 6);
        this.pickups.nextT = Math.min(this.pickups.nextT, 14);
      }
    }

    this.fx.fill(pts, plane, W, count >= 6 ? [1.15, 0.45, 0.8] : count >= 3 ? [1.05, 0.7, 0.22] : [0.7, 0.55, 0.3]);
    this.audio.loopClose(count);
    if (count >= 3) { if (!this.calmMotion) this.hitStop = 0.085; this.fx.addShake(0.18 + Math.min(0.45, count * 0.045)); }
    g.celebrate(Math.min(1, 0.45 + count * 0.1));

    // light things one after another, rippling out from where the loop was closed
    const origin = pts[0];
    const targets = [...lights.map((o) => ({ o, n: o.n })), ...bugs.map((b) => ({ b, n: b.n })), ...holes.map((h) => ({ h, n: h.n }))];
    targets.sort((a, b) => b.n.dot(origin) - a.n.dot(origin));
    targets.forEach((t, i) => {
      const isLive = !!t.b && live.includes(t.b);
      this.lighting++;
      this.after(0.07 + i * 0.075, () => {
        this.lighting--;
        if (t.o) this._lightUp(t.o, i, count, mul);
        else if (t.h) this._plug(t.h, count, mul);
        else this._wrapBug(t.b, i, count, mul, false, isLive);
      });
    });
    const words = list('combo.words');
    const word = perfect ? t('combo.perfect') : words[Math.min(count, words.length - 1)];
    // the stack of bonuses, one tag each, under the combo
    const tags = bonuses.map(([label, k], i) => `<em style="--i:${i}">${label} <b>${times(k)}</b></em>`).join('');
    this.ui.popup(W.surface(c, 8.5), `×${count}<small>${word}</small>${tags ? `<span class="tags">${tags}</span>` : ''}`, tags ? 'combo long' : 'combo', tags ? 2.5 : 1.6);
    const extra = bonuses.length - (streakMul > 1 ? 1 : 0); // the streak already has its own fanfare
    if (extra > 0) {
      this.audio.bonus(extra);
      this.fx.addShake(0.2);
    }
    if (live.length && !this.seen.live) {
      this.seen.live = true;
      this.ui.hint(t('hint.liveCatch'), 7);
    }
  }

  _slip(b, c, inside) {
    this.ui.popup(_v.copy(b.group.position).addScaledVector(b.n, 2.4), t('pop.boing'), 'bah', 1.4);
    this.audio.pop(5);
    this.fx.snowPuff(b.group.position, b.n, 7, 2.6, 0.8);
    this.humbugs.leap(b, c, inside);
    if (this.seen.hopper) return;
    this.seen.hopper = true;
    this.ui.hint(t('hint.hopper'), 8);
  }

  _plug(hole, mult, streakMul) {
    const W = this.world, R = CFG.rules;
    if (hole.closed) return;
    W.plug(hole);
    this.stats.plugged++;
    const pos = W.surface(hole.n, 1.2);
    this.addScore(Math.round(R.hole * mult * streakMul), pos);
    this.ui.popup(pos.clone().addScaledVector(hole.n, 2.2), t('pop.plugged'), 'live', 1.6);
    this.garland.maxLen = Math.min(CFG.garland.maxLen, this.garland.maxLen + R.holeLen);
    this.ui.setLights(this.garland.maxLen + this.garland.bonus);
    this.audio.wrap();
    this.fx.burst(pos, hole.n, 26, [[4, 1.6, 6], [6, 4.5, 1], [5, 5, 5]], { speed: 7.5, life: 0.8, size: 0.4 });
    this.fx.ring(hole.n, W, [0.9, 0.45, 1.6], 0.6, 6, 0.6, 0.3);
    this.fx.snowPuff(pos, hole.n, 9, 2.8, 0.9);
  }

  _lightUp(o, i, mult, streakMul) {
    const W = this.world;
    if (!W.setLit(o, true)) return;
    this.addScore(Math.round(100 * mult * streakMul * (o.scored && !W.params.classic ? CFG.rules.relight : 1)), o.top);
    o.scored = true;
    this.audio.ding(i);
    const mark = o.type === 'landmark', big = o.big || o.type === 'house';
    this.fx.burst(o.top, o.n, mark ? 70 : big ? 24 : 14, CFG.bulbColors, { speed: mark ? 11 : 6.5, life: mark ? 1.3 : 0.8, size: mark ? 0.5 : 0.36 });
    const c = W.poolC[o.pool], k = 1.4 / Math.max(c[0], c[1], c[2]);
    this.fx.ring(o.n, W, o.type === 'snowman' ? [0.5, 0.85, 1.5] : [c[0] * k, c[1] * k, c[2] * k], 0.5, mark ? 15 : big ? 6.5 : 4.2, mark ? 0.9 : 0.55, 0.3);
    if (o.type === 'tree') this.fx.snowPuff(o.top, o.n, 5, 2.4, 0.8);
    if (mark && !this.ending) this._landmarkGift(o);
    if (o.type === 'snowman' && !this.seen.snowman) {
      this.seen.snowman = true;
      this.ui.hint(t('hint.snowman'), 6);
    }
    this._spiritChanged();
  }

  _landmarkGift(o) {
    const g = this.ghost, W = this.world, L = CFG.landmark;
    this.audio.starPower();
    this.fx.addShake(0.5);
    this.flash = 0.35;
    if (o.used) return;
    o.used = true;
    buzz([20, 40, 60]);
    if (o.kind === 'clocktower') {
      this.elapsed = Math.max(0, this.elapsed - L.clock);
      if (this.state === 'play') this.garland.enabled = true;
      this.warned = this.warned && this.duration - this.elapsed <= 30;
    } else if (o.kind === 'castle') this.humbugs.freeze(L.freeze);
    else if (o.kind === 'cake') { this.rush = L.rush; this.rushFull = L.rush; this.audio.rush(); }
    else if (o.kind === 'lighthouse') this.humbugs.dazzle(o.n, L.dazzle);
    this.fx.ring(o.n, W, [1.6, 1.3, 0.5], 1, 30, 1.4, 0.14);
    g.celebrate(1);
    this.after(1.2, () => { if (this.state === 'play') this.ui.popup(g.headWorld(_v, 3.4), t('mark.gift.' + o.kind), 'combo', 2.4); });
  }

  _summonKing() {
    this.kingCame = true;
    const b = this.humbugs.summon();
    if (!b) return;
    this.ui.hint(null);
    this.ui.banner(t('king.wakes'), t('king.wakesSub'), 'mid');
    this.audio.toll(0, 0.28);
    this.audio.bah();
    this.fx.addShake(0.8);
    this.flash = 0.25;
    buzz([40, 50, 40, 50, 120]);
    this._checkTree();
  }

  _hitKing(b, mul, live) {
    const K = CFG.king, W = this.world, H = this.humbugs;
    if (b.state === 'wrapped') return;
    const pos = b.group.position.clone().addScaledVector(b.n, 2.6), n = b.n.clone();
    const down = H.strike(b, live ? 2 : 1);
    this.fx.addShake(0.6);
    this.fx.burst(pos, n, 40, [[6, 4.5, 1], [4, 1.6, 6], [5, 5, 5]], { speed: 9, life: 0.9, size: 0.45, spread: 1.4 });
    this.audio.wrap();
    this.audio.bonus(3 - b.hearts);
    if (!down) {
      this.addScore(Math.round(K.hit * mul), pos);
      this.ui.popup(pos.clone().addScaledVector(n, 1.8), `${t('king.hit')}<small>${HEARTS[b.hearts]}</small>`, 'combo king', 1.7);
      const gang = Math.min(K.gang, W.night / K.every);
      for (let i = 0; i < gang; i++) this.after(0.5 + i * 0.6, () => { if (this.state === 'play' && !this.ending) H.spawn(); });
      return;
    }
    H.wrap(b);
    this.stats.wrapped++;
    this.stats.king++;
    this.flash = 0.4;
    this.addScore(K.score, pos);
    this.after(0.26, () => { this.presents.spawn(pos, n, 0, GOLD_PRESENT, true).len = K.gift; });
    W.burrows.filter((h) => !h.closed).forEach((h, i) => this.after(0.5 + i * 0.22, () => {
      if (h.closed) return;
      W.plug(h);
      this.stats.plugged++;
      this.audio.pop(i);
      this.fx.burst(W.surface(h.n, 1.2), h.n, 20, [[4, 1.6, 6], [6, 4.5, 1]], { speed: 7, life: 0.8, size: 0.4 });
    }));
    b.eaten.filter((o) => !o.lit).forEach((o, i) => {
      this.lighting++;
      this.after(0.8 + i * 0.09, () => {
        this.lighting--;
        this._lightUp(o, i, 1, 1);
      });
    });
    this.ui.hint(null);
    this.ui.banner(t('king.down'), t('king.downSub'), 'mid');
    this.audio.starPower();
    buzz([40, 40, 40, 40, 160]);
    this._checkTree();
  }

  _wrapBug(b, i, mult, streakMul, quiet = false, live = false) {
    if (b.kind === 'king' && !quiet) { this._hitKing(b, mult * streakMul, live); return; }
    if (!this.humbugs.wrap(b)) return;
    if (!quiet || this.world.params.classic) this.stats.wrapped++;
    const pos = b.group.position.clone().addScaledVector(b.n, 0.6);
    const n = b.n.clone();
    if (!quiet) this.addScore(Math.round(250 * mult * streakMul), pos);
    if (live) this.ui.popup(pos.clone().addScaledVector(n, 2.1), t('pop.live'), 'live', 1.5);
    this.audio.wrap();
    this.fx.burst(pos, n, live ? 30 : 18, [[6, 5, 2.5], [5, 5, 5], [6, 1.5, 3]], { speed: live ? 8 : 6, life: 0.7, size: 0.38 });
    this.fx.snowPuff(pos, n, 6, 2.2, 0.9, [1, 0.96, 0.86]);
    // a live catch wraps up as a golden present, worth twice the string
    this.after(0.26, () => (live ? this.presents.spawn(pos, n, 0, GOLD_PRESENT, true) : this.presents.spawn(pos, n)));
    if (!quiet && !this.seen.wrap) {
      this.seen.wrap = true;
      this.ui.hint(t('hint.wrapped'), 6);
    }
  }

  addScore(pts, pos) {
    this.score += pts;
    this.ui.setScore(this.score);
    if (pos) this.ui.popup(pos, '+' + num(pts), 'score');
  }

  _spiritChanged() {
    this.ui.setSpirit(this.world.spirit);
    this._checkTree();
    if (this.state === 'play' && this.world.litCount >= this.world.lightables.length) this.finish(true);
  }

  _treeNeed() {
    return this.humbugs.king ? CFG.rules.readyKing : CFG.rules.ready;
  }

  _checkTree() {
    const W = this.world, R = CFG.rules;
    if (this.state !== 'play' || this.ending || W.params.classic || W.litCount >= W.lightables.length) return;
    const ready = W.shown >= this._treeNeed() - (this.treeReady ? R.slack : 0);
    if (ready === this.treeReady) return;
    this.treeReady = ready;
    W.great.call = ready;
    this.guideOn = ready;
    this.guideFor = ready ? 'tree' : '';
    this.guideT = 0;
    this.guideTold = 0;
    if (!ready) { this._tellTree('hint.treeLost', 5); return; }
    this._ringAt(W.pole, R.treeRing);
    this.audio.starPower();
    buzz([30, 50, 30]);
    this.fx.ring(W.pole, W, [1.6, 1.2, 0.4], 1, 24, 1.3, 0.16);
    this._tellTree('hint.treeReady', 9);
  }

  _tellTree(key, seconds) {
    const ready = this.treeReady, wait = this.ui.bannerLeft();
    const tell = () => { if (this.state === 'play' && !this.ending && this.treeReady === ready) this.ui.hint(t(key), seconds); };
    if (wait) this.after(wait, tell); else tell();
  }

  _crown() {
    const W = this.world;
    this.ending = this.crowned = true;
    this.treeReady = false;
    this.guideOn = false;
    W.great.call = false;
    W.great.starTarget = 1;
    this.humbugs.calm = true;
    this.humbugs.enabled = false;
    this.flash = 0.5;
    this.fx.addShake(0.6);
    this.fx.ring(W.pole, W, [1.8, 1.4, 0.5], 1, 60, 2.2, 0.12);
    this.audio.tier(4);
    this.ui.hint(null);
    this.ui.banner(t('tree.crown'), '', 'mid');
    const dark = W.lightables.filter((o) => !o.lit).sort((a, b) => b.n.dot(W.pole) - a.n.dot(W.pole));
    const span = clamp(dark.length * 0.14, 0.6, 2.2);
    dark.forEach((o, i) => {
      this.lighting++;
      this.after(0.35 + (i / dark.length) * span, () => {
        this.lighting--;
        this._lightUp(o, i, 1, 1);
      });
    });
    this.after(span + 1.2, () => { if (this.ending) this.finish(true); });
  }

  _checkGoals(end = false) {
    const fresh = this.goals.check(this, end), R = CFG.rules;
    this.ui.setGoals(this.goals.list);
    fresh.forEach((goal, i) => {
      this.addScore(R.goal, null);
      if (end) return;
      this.after(0.9 + i * 1.4, () => {
        if (this.state !== 'play') return;
        this.audio.bonus(3);
        buzz([20, 40, 20]);
        this.ui.popup(this.ghost.headWorld(_v, 3), `${t('goal.done')}<small>${this.ui.goalText(goal)} · +${num(R.goal)}</small>`, 'combo wish', 2.4);
        if (this.goals.all && !this.challenge) this.ui.hint(t('goal.all'), 7);
      });
    });
  }

  _nearHole() {
    const g = this.ghost, reach = Math.cos(CFG.rules.holeMark / CFG.R);
    let best = null, bd = reach;
    for (const h of this.world.burrows) {
      const d = h.closed ? -2 : h.n.dot(g.p);
      if (d > bd) { bd = d; best = h; }
    }
    return best;
  }

  onBreak(bulbs) {
    bulbs.forEach((b, i) => {
      this.fx.burst(b.pos, _n.copy(b.pos).normalize(), 2, CFG.bulbColors[b.ci], { speed: 2.6, life: 0.5, size: 0.24, gravity: 6, delay: i * 0.012 });
      if (i < 7) this.audio.pop(i);
    });
  }

  // ============================================================ callbacks from the humbugs & presents

  onBugSpawn(b) {
    const W = this.world;
    this.audio.bugSpawn();
    W.surface(b.n, 0.4, _v);
    this.fx.snowPuff(_v, b.n, 9, 3, 1.0, [0.3, 0.29, 0.36]);
    this.ui.popup(_v2.copy(_v).addScaledVector(b.n, 1.6), 'Bah!', 'bah');
    if (!this.seen.bug && this.state === 'play') {
      this.seen.bug = true;
      this.ui.hint(t('hint.humbug', { key: t(this.touch ? 'key.tap' : 'key.space') }), 8);
    }
  }

  onBah(b) {
    if (b.n.dot(this.ghost.p) < Math.cos(24 / CFG.R)) return;
    this.ui.popup(_v.copy(b.group.position).addScaledVector(b.n, 1.7), pick(list('bah.list')), 'bah');
    this.audio.bah();
  }

  onGnawStart(b, o) {
    this.ui.popup(_v.copy(o.top).addScaledVector(o.n, 0.6), t('pop.nom'), 'bah', 1.3);
    this.audio.nibble(); // heard from anywhere: there's a marker to follow
  }

  onGnawTick(b, o) {
    if (b.n.dot(this.ghost.p) > Math.cos(22 / CFG.R)) this.audio.gnaw();
    _v.copy(b.group.position).addScaledVector(b.n, 0.6).addScaledVector(b.heading, 0.7);
    this.fx.burst(_v, b.n, 1, [6, 3.5, 0.6], { speed: 3, life: 0.35, size: 0.2, gravity: 8 });
  }

  onShove(b) {
    this.ui.popup(_v.copy(b.group.position).addScaledVector(b.n, 2), t('pop.clang'), 'bah', 1.3);
    this.audio.splat();
    this.fx.snowPuff(b.group.position, b.n, 6, 2.6, 0.7);
    if (this.seen.shell) return;
    this.seen.shell = true;
    this.ui.hint(t('hint.shell'), 8);
  }

  onDaze(b) {
    this.audio.flip();
    this.ui.popup(_v.copy(b.group.position).addScaledVector(b.n, 1 + b.size), t('pop.dizzy'), 'note', 1.3);
    this.fx.snowPuff(b.group.position, b.n, 6, 2.6, 0.8);
  }

  onDizzy(b) {
    const a = this.time * 5 + b.id;
    anyTangent(b.n, _v2).applyAxisAngle(b.n, a);
    _v.copy(b.group.position).addScaledVector(b.n, 1.15 * b.size + 0.3).addScaledVector(_v2, 0.55 * b.size);
    this.fx.twinkle(_v, [6, 4.6, 1.2], 0.34, 0.45, null, 0);
  }

  onDig(b) {
    const W = this.world, hole = W.burrows.find((h) => h.closed);
    if (!hole) return;
    W.unplug(hole);
    const pos = W.surface(hole.n, 1.4);
    this.audio.bah();
    this.fx.snowPuff(pos, hole.n, 12, 3.4, 1, [0.3, 0.29, 0.36]);
    this.ui.popup(b.n.dot(this.ghost.p) > hole.n.dot(this.ghost.p) ? _v.copy(b.group.position).addScaledVector(b.n, 3.4) : pos, t('pop.dug'), 'bah', 1.8);
  }

  _splash(o, b) {
    if (b.kind === 'king') b.eaten.push(o);
    if (b.kind !== 'shell' && (b.kind !== 'king' || this.night <= CFG.king.every)) return;
    let next = null, bd = Math.cos(CFG.rules.splash / CFG.R);
    for (const x of this.world.lightables) {
      const d = x === o || !x.lit || x.claimed || x.anim < 1 ? -2 : x.n.dot(o.n);
      if (d > bd) { bd = d; next = x; }
    }
    if (!next) return;
    this.world.setLit(next, false);
    b.eaten?.push(next);
    this.fx.snowPuff(next.top, next.n, 6, 1.6, 0.9, [0.28, 0.28, 0.38]);
  }

  onUnlit(o, b) {
    this.world.setLit(o, false);
    this._splash(o, b);
    this.audio.unlight();
    this.ui.popup(o.top, t('pop.lightsOut'), 'sad', 1.4);
    this.ui.lost();
    this.fx.snowPuff(o.top, o.n, 6, 1.6, 0.9, [0.28, 0.28, 0.38]);
    this._spiritChanged();
  }

  onFrost(b) {
    _v.copy(b.group.position).addScaledVector(b.n, Math.random() * 1.1);
    this.fx.twinkle(_v, [1.4, 2.6, 4.2], 0.28, 0.7, null, 0);
  }

  onBugFlip(b) {
    this.audio.flip();
    this.fx.snowPuff(b.group.position, b.n, 5, 2.6, 0.7);
    _v.copy(b.group.position).addScaledVector(b.n, 1.2);
    this.fx.burst(_v, b.n, 6, [6, 5, 1.5], { speed: 3, life: 0.6, size: 0.3, gravity: 1, spread: 2 });
  }

  onSnip(b, pos) {
    this.audio.snip();
    buzz(20);
    this.ui.popup(pos, t('pop.snip'), 'sad', 1.1);
    this.fx.burst(pos, _n.copy(pos).normalize(), 12, [6, 5, 2], { speed: 5, life: 0.5, size: 0.3 });
    if (!this.seen.snip) {
      this.seen.snip = true;
      this.ui.hint(t('hint.chew'), 7);
    }
  }

  onGhostHit(b, away) {
    const g = this.ghost;
    if (this.state !== 'play') return;
    if (g.hasHat) {
      projectTangent(away, g.p);
      if (away.lengthSq() < 1e-8) anyTangent(g.p, away);
      away.normalize().applyAxisAngle(g.p, (Math.random() - 0.5) * 1.3);
      g.knockHat(away, 5.5 + Math.random() * 2.5);
      this.garland.clear(true);
      this.wreath.stop(); // no string, no circle
      this.audio.hatOff();
      buzz([40, 40, 90]);
      this.fx.addShake(0.75);
      this.fx.burst(g.pos, g.p, 22, [[6, 1, 1], [5, 5, 5]], { speed: 7, life: 0.6, size: 0.36 });
      this.ui.popup(g.headWorld(_v, 2.1), t('pop.myHat'), 'sad', 1.5);
      this.streak = 0;
      this.streakT = 0;
      this.stats.hats++;
      this.ui.hint(t('hint.noHat'), 0);
    } else {
      g.invuln = 1.2;
      g.shock = 1;
      this.audio.bah();
    }
  }

  onHatStolen(b) {
    this.audio.bah();
    this.audio.steal();
    this.ui.popup(_v.copy(b.group.position).addScaledVector(b.n, 2.2), t('pop.mine'), 'bah', 1.5);
    this.fx.snowPuff(b.group.position, b.n, 6, 2.4, 0.8);
    this.ui.hint(t('hint.hatThief', { key: this.touch ? '' : t('key.spaceAfter') }), 0);
  }

  onHatDropped(b) {
    tangentToward(b.n, this.ghost.p, _dir).negate();
    if (_dir.lengthSq() < 1e-8) anyTangent(b.n, _dir);
    _dir.applyAxisAngle(b.n, (Math.random() - 0.5) * 1.6);
    this.ghost.dropHat(_dir, 3.4);
    if (this.state === 'play') this.ui.hint(t('hint.dropped'), 0);
  }

  onSnowball() {
    this.audio.snowball();
  }

  onSnowballHit(b, pos) {
    this.audio.splat();
    this.fx.snowPuff(pos, b.n, 10, 3.2, 0.9);
  }

  onPresentLand(p) {
    this.fx.snowPuff(p.to, p.n, 4, 1.6, 0.6);
  }

  onPresentTrail(p) {
    if (Math.random() < 0.6) this.fx.twinkle(p.pos, PRESENT_GLOW[p.ci], 0.3, 0.4);
  }

  onPresent(p) {
    const g = this.ghost;
    this.stats.presents++;
    const before = this.garland.maxLen;
    this.garland.maxLen = Math.min(CFG.garland.maxLen, before + (p.len || CFG.garland.perPresent * (p.gold ? 2 : 1)));
    this.addScore(p.gold ? 150 : 50, null);
    this.audio.present();
    this.fx.burst(g.pos, g.p, 14, PRESENT_GLOW[p.ci], { speed: 6, life: 0.6, size: 0.36 });
    g.celebrate(0.6);
    const gain = Math.round(this.garland.maxLen - before);
    this.ui.popup(g.headWorld(_v, 1.9), gain > 0 ? t('pop.gain', { m: gain }) : '+50', 'note', 1.3);
    this.ui.setLights(this.garland.maxLen + this.garland.bonus);
  }

  // ============================================================ ambience

  _ambient(dt) {
    const W = this.world, g = this.ghost;
    for (const o of W.lightables) {
      if (o.type !== 'house' || !o.lit || o.anim < 1) continue;
      o.smokeT -= dt;
      if (o.smokeT <= 0) { o.smokeT = 0.45 + Math.random() * 0.5; this.fx.smoke(o.chimney, o.n); }
      if (this.state !== 'play') continue;
      // a happy house lobs the occasional present out of its chimney
      if (o.giftT === undefined) o.giftT = 10 + Math.random() * 18;
      o.giftT -= dt;
      if (o.giftT <= 0) {
        o.giftT = 22 + Math.random() * 16;
        if (this.presents.list.length < 5) {
          const t1 = anyTangent(o.n), t2 = _v.crossVectors(o.n, t1);
          const n = offsetOnSphere(o.n, t1, t2, Math.random() * TAU, 4.2 / CFG.R);
          this.presents.spawn(o.chimney, n);
          this.fx.snowPuff(o.chimney, o.n, 5, 2, 0.6);
          this.audio.pop(3);
        }
      }
    }
    // Boo sheds a little stardust when moving
    this.trailT -= dt;
    if (g.speed > 4 && this.trailT <= 0) {
      this.trailT = 0.04;
      _v.copy(g.pos).addScaledVector(g.p, -0.55 + Math.random() * 0.5);
      _v.x += (Math.random() - 0.5) * 0.7; _v.y += (Math.random() - 0.5) * 0.7; _v.z += (Math.random() - 0.5) * 0.7;
      this.fx.twinkle(_v, [0.8, 1.2, 2.3], 0.2 + Math.random() * 0.18, 0.55);
    }
    // a beacon over the lost hat
    if (g.hatState === 'ground' && Math.random() < dt * 14) {
      g.hatWorld(_v);
      this.fx.twinkle(_v, [6, 4, 1], 0.4, 0.8, _v2.copy(g.hatN).multiplyScalar(4 + Math.random() * 3));
    }
  }

  /** Paint the tutorial ring round a grove or a village not far from the start. */
  _placeGuide() {
    const W = this.world, G = CFG.guide;
    let pick1 = null, top = -Infinity;
    for (const cl of W.clusters) {
      if (cl.members.length < 3) continue;
      const spot = this._circle(cl.members), away = Math.acos(clamp(spot.c.dot(W.start), -1, 1)) * CFG.R;
      const worth = cl.members.length - away / 6;
      if (spot.r > G.max || away > G.far || worth <= top) continue;
      top = worth;
      pick1 = spot;
    }
    if (!pick1) {
      let first = null, bd = -2;
      for (const o of W.lightables) if (o.type === 'tree' && o.n.dot(W.start) > bd) { bd = o.n.dot(W.start); first = o; }
      if (!first) return;
      pick1 = this._circle(W.lightables.filter((o) => o.n.dot(first.n) > Math.cos(6 / CFG.R)));
    }
    this._ringAt(pick1.c, Math.min(G.max, pick1.r)); // must stay loopable with the starting length of string
    this.guideOn = true;
    this.guideFor = 'loop';
    this.guideT = 0;
    this.guideEnd = this.night === 1 && !this.challenge ? G.last : 45;
  }

  _circle(group) {
    const c = new THREE.Vector3();
    for (const o of group) c.add(o.n);
    c.normalize();
    let r = 0;
    for (const o of group) r = Math.max(r, Math.acos(clamp(o.n.dot(c), -1, 1)) * CFG.R);
    return { c, r: r + 2.6 };
  }

  _ringAt(c, r) {
    this.world.surface(c, 0.2, this.guide.position);
    quatFromUpYaw(c, 0, this.guide.quaternion);
    this.guide.scale.setScalar(r);
  }

  // ============================================================ power-ups

  /** Don't send down a power-up whose effect is already running. */
  pickupBlocked(kind) {
    return (kind === 'star' && this.power > 0) || (kind === 'wreath' && (this.wreath.on || this.wreathHeld)) || (kind === 'cane' && this.rush > 0);
  }

  onPickupLand(item) {
    const key = 'pick_' + item.kind;
    if (this.seen[key]) return;
    this.seen[key] = true;
    this.ui.hint(t({ star: 'hint.pickStar', wreath: 'hint.pickWreath', cane: 'hint.pickCane' }[item.kind]), 7);
  }

  onPickup(item) {
    const g = this.ghost, W = this.world, P = PICKUP[item.kind];
    this.flash = 0.3;
    this.audio.starPower();
    this.fx.burst(g.pos, g.p, 44, [P.glow, [5, 5, 4]], { speed: 10, life: 0.9, size: 0.45, spread: 1.6 });
    this.fx.ring(g.p, W, P.ring, 1, 12, 0.7, 0.18);
    g.celebrate(1);
    this.addScore(100, null);
    if (item.kind === 'star') {
      this.power = CFG.star.time;
      this.garland.bonus = CFG.star.bonus;
      this.ui.popup(g.headWorld(_v, 3.4), t('pop.star'), 'combo', 1.9);
      this.ui.setPower(true);
      this.ui.setLights(this.garland.maxLen + this.garland.bonus);
      if (this.wreath.on) this._anchorWreath(); // more string, bigger ring
    } else if (item.kind === 'wreath') {
      // kept until you choose to use it: where it goes down is the whole point
      this.wreathHeld = true;
      this.wreathGood = false;
      this.wreathScanT = 0;
      this.ui.popup(g.headWorld(_v, 3.4), t('pop.wreath'), 'combo', 1.9);
      if (!this.seen.wreathHeld) {
        this.seen.wreathHeld = true;
        this.ui.hint(t('hint.wreathHeld', { action: t(this.touch ? 'key.tapIt' : 'key.pressE') }), 9);
      }
    } else {
      this.rush = this.rushFull = CFG.cane.time;
      this.audio.rush();
      this.ui.popup(g.headWorld(_v, 3.4), t('pop.cane'), 'combo', 1.9);
    }
  }

  /**
   * How much is there worth lighting inside the circle of angular radius `a` about unit vector c?
   * A Humbug counts double when choosing where the ring goes; `plain` just counts heads.
   */
  _worth(c, a, plain = false) {
    const cosA = Math.cos(a);
    let w = 0;
    for (const o of this.world.lightables) if (!o.lit && o.n.dot(c) > cosA) w++;
    for (const b of this.humbugs.list) if (b.state !== 'wrapped' && b.n.dot(c) > cosA) w += plain ? 1 : 2;
    if (!this.world.params.classic) for (const h of this.world.burrows) if (!h.closed && h.n.dot(c) > cosA) w++;
    return w;
  }

  /** If the wreath's ring went down here and now, how many things would be inside it? */
  _surveyWreath() {
    return this.wreath.survey(
      this.ghost, this.garland.maxLen + this.garland.bonus,
      (c, a) => this._worth(c, a),
      (c, a) => { this.wreathA = a; return this._worth(c, a, true); }
    );
  }

  /** Set off the wreath you are carrying: its ring goes down here, now. */
  useWreath() {
    if (!this.wreathHeld || this.state !== 'play') return;
    const g = this.ghost;
    const here = g.hasHat ? this._surveyWreath() : 0;
    if (here <= 0) {
      // no hat means no string — and a ring round nothing would be a waste of a good wreath
      this.audio.booNotReady();
      this.ui.wreathNope();
      this.ui.popup(g.headWorld(_v, 2.2), t(g.hasHat ? 'pop.noRing' : 'pop.noHat'), 'note', 1.2);
      return;
    }
    this.wreathHeld = false;
    this.ui.setWreath(false);
    this.wreath.begin(this.world, g, this.garland.maxLen + this.garland.bonus, (c, a) => this._worth(c, a));
    this.audio.starPower();
    this.flash = 0.2;
    this.fx.ring(g.p, this.world, PICKUP.wreath.ring, 1, 12, 0.7, 0.18);
    g.celebrate(0.7);
    this.ui.popup(g.headWorld(_v, 3.4), t('pop.wreathGo'), 'combo', 1.9);
  }

  _anchorWreath() {
    this.wreath.anchor(this.world, this.ghost, this.garland.maxLen + this.garland.bonus, (c, a) => this._worth(c, a));
  }

  /** Count down whatever is running, and keep the HUD chips up to date. */
  _powers(dt) {
    const g = this.ghost;
    if (this.power > 0) {
      this.power -= dt;
      if (Math.random() < dt * 40) {
        _v.copy(g.pos).addScaledVector(g.p, -0.4 + Math.random());
        this.fx.twinkle(_v, PICKUP.star.glow, 0.3, 0.7, null, 0);
      }
      if (this.power <= 0) {
        this.power = 0;
        this.garland.bonus = 0;
        this.audio.powerEnd();
        this.ui.setPower(false);
        this.ui.setLights(this.garland.maxLen);
        if (this.wreath.on) this._anchorWreath(); // the string just shrank: so does the ring
      }
    }
    if (this.rush > 0) {
      this.rush -= dt;
      if (g.speed > 4 && Math.random() < dt * 55) {
        _v.copy(g.pos).addScaledVector(g.p, -0.5 + Math.random() * 0.9).addScaledVector(g.vel, -0.03);
        this.fx.twinkle(_v, Math.random() < 0.5 ? PICKUP.cane.glow : [4, 4, 4.4], 0.3, 0.5, null, 0);
      }
      if (this.rush <= 0) { this.rush = 0; this.audio.powerEnd(); }
    }
    // carrying a wreath: keep its button's number current, and nudge when this is a good spot
    if (this.wreathHeld) {
      this.wreathScanT -= dt;
      if (this.wreathScanT <= 0) {
        this.wreathScanT = 0.2;
        const n = g.hasHat ? this._surveyWreath() : 0;
        const left = this.world.lightables.length - this.world.litCount;
        // "Good" is well above what a ring dropped at random would catch (a ring this size covers
        // `share` of the planet) — or, late on, simply everything that is left.
        const share = (1 - Math.cos(this.wreathA)) / 2;
        const k = lerp(3.5, 2, clamp((share - 0.02) / 0.08));
        const good = n > 0 && (n >= Math.max(4, Math.ceil(left * share * k)) || n >= left);
        if (good && !this.wreathGood && this.time - this.wreathDingT > 4) { this.wreathDingT = this.time; this.audio.ding(7); }
        this.wreathGood = good;
        this.ui.setWreath(true, n, good);
      }
    }
    const wasOn = this.wreath.on;
    this.wreath.update(dt, g);
    if (wasOn && !this.wreath.on && this.state === 'play') this.audio.powerEnd();
    // night-to-night speed, times any sugar rush
    g.speedMul = this.prog.speed * (this.rush > 0 ? CFG.cane.speed : 1);

    const b = this.buffs;
    b.length = 0;
    if (this.power > 0) b.push({ kind: 'star', p: this.power / CFG.star.time });
    if (this.wreath.on) b.push({ kind: 'wreath', p: 1 - this.wreath.t / this.wreath.dur });
    if (this.rush > 0) b.push({ kind: 'cane', p: this.rush / this.rushFull });
    this.ui.setBuffs(b);
  }

  // ============================================================ markers

  /** pin: hover over the thing while it is in view · edge: sit at the screen edge, pointing, while it isn't */
  _mark(slot, pos, kind, pin = false, edge = true, p = 0, n = 0) {
    const it = this.markPool[slot];
    it.pos.copy(pos); it.kind = kind; it.pin = pin; it.edge = edge; it.p = p; it.n = n;
    this.markers[slot] = it;
  }

  /**
   * Pointers to things worth knowing about: Humbugs chewing, power-ups, presents, and what is
   * still dark. Out of view (or over the horizon) they sit at the edge of the screen and point the
   * way to steer; some also hover over their target while it is in view.
   */
  _markers(dt) {
    const W = this.world, g = this.ghost, M = this.markers;
    M.fill(null);
    if (this.state === 'play') {
      // Humbugs chewing the lights out of something: a countdown ring, wherever it is happening
      // (the nearest to finishing first: if there are too many to show, those are the ones that matter)
      let k = 0;
      const chewing = this.humbugs.list.filter((b) => b.state === 'gnaw' && b.target).sort((a, b) => b.t - a.t);
      for (const b of chewing) {
        if (k >= SLOT.bugN) break;
        this._mark(SLOT.bug + k++, b.target.top, 'bug', true, true, clamp(b.t / b.bite));
      }
      // a power-up waiting to be grabbed, with how long it will wait
      const it = this.pickups.item;
      if (it.state === 'idle') this._mark(SLOT.pick, it.pos, it.kind, false, true, 1 - it.t / CFG.pickup.linger);
      const mark = W.landmark;
      if (mark && !mark.lit && !W.params.classic) this._mark(SLOT.mark, mark.top, 'mark', false, true);
      if (this.guideOn) this._mark(SLOT.goal, this.guide.position, this.guideFor === 'tree' ? 'tree' : 'ring', false, true);
      const king = this.humbugs.king;
      if (king && king.state !== 'emerge') this._mark(SLOT.king, _v.copy(king.group.position).addScaledVector(king.n, 3.2), 'king', true, true, king.hearts / CFG.king.hearts);
      const hole = W.params.classic || this.ending ? null : this._nearHole();
      if (hole) this._mark(SLOT.hole, W.surface(hole.n, 1.2, _v), 'hole', true, false);
      // presents lying in the snow
      k = 0;
      for (const p of this.presents.list) {
        if (p.state !== 'idle' || k >= SLOT.giftN) continue;
        this._mark(SLOT.gift + k++, p.pos, p.gold ? 'gift gold' : 'gift');
      }

      // What's still dark, kept to a few pointers at the edge of the screen. A group of dark things
      // (a village, a grove) is one pointer with a count, and pointers that lie the same way are
      // rolled into one. Nothing is drawn over a group you can already see — except stragglers:
      // the last one or two in a group that is otherwise lit, and the last few of the whole night,
      // each get a small pip so they can be found.
      const left = W.lightables.length - W.litCount;
      const few = left > 0 && left <= 5;
      const cls = W.clusters;
      for (const cl of cls) {
        cl.unlit = 0;
        cl.un.set(0, 0, 0);
        for (const o of cl.members) if (!o.lit) { cl.unlit++; cl.un.add(o.n); }
        if (cl.unlit) { cl.un.normalize(); cl.dot = cl.un.dot(g.p); } else cl.dot = -2;
      }
      cls.sort((a, b) => b.dot - a.dot); // nearest first
      let gi = 0, bi = 0;
      for (const cl of cls) {
        if (!cl.unlit) continue;
        const straggling = cl.unlit <= 2 && cl.unlit < cl.members.length;
        if (few || straggling) {
          for (const o of cl.members) {
            if (o.lit || bi >= SLOT.bulbN) continue;
            this._mark(SLOT.bulb + bi++, o.top, 'bulb', true, true);
          }
        } else if (gi < SLOT.groupN) {
          this._mark(SLOT.group + gi++, W.surface(cl.un, 3.2, _v), cl.unlit > 1 ? 'group' : 'bulb', false, true, 0, cl.unlit);
        }
      }
      if (few) {
        this.pingT -= dt;
        if (this.pingT <= 0) {
          this.pingT = 1.5;
          for (const o of W.lightables) if (!o.lit) this.fx.ring(o.n, W, [1.3, 0.9, 0.25], 0.4, 3.6, 0.9, 0.25);
        }
      }
    }
    this.ui.setMarkers(M, this.camera, g);
  }

  /** Test/attract helper: wander the planet drawing loops round unlit things. */
  _autopilot() {
    const W = this.world, g = this.ghost;
    if (!g.hasHat) {
      g.hatWorld(_v).normalize();
      if (g.hatState === 'stolen' && this.booCool <= 0 && _v.dot(g.p) > Math.cos(8 / CFG.R)) this.boo();
      tangentToward(g.p, _v, _dir);
      return _p2.set(_dir.dot(g.right), _dir.dot(g.u));
    }
    if (this.treeReady) return this._orbit(W.pole, 7.2);
    if (!this.apTarget || this.apTarget.lit) {
      let best = null, bd = -2;
      for (const o of W.lightables) if (!o.lit && o.n.dot(g.p) > bd) { bd = o.n.dot(g.p); best = o; }
      this.apTarget = best;
    }
    if (!this.apTarget) return ZERO2;
    return this._orbit(this.apTarget.n, 4.6);
  }

  _orbit(c, r) {
    const g = this.ghost;
    const d = Math.acos(clamp(g.p.dot(c), -1, 1)) * CFG.R;
    tangentToward(g.p, c, _dir);
    _v.crossVectors(g.p, _dir); // sideways: orbit the target
    const radial = clamp((d - r) / 2.5, -1, 1);
    _dir.multiplyScalar(radial).addScaledVector(_v, 1 - Math.abs(radial) * 0.6).normalize();
    return _p2.set(_dir.dot(g.right), _dir.dot(g.u));
  }

  // ============================================================ camera

  setCam(mode, dur) {
    const c = this.cam;
    c.from.pos.copy(c.pos); c.from.target.copy(c.target); c.from.up.copy(c.up); c.from.fov = c.fov; c.from.lift = c.lift;
    c.mode = mode;
    c.blend = dur > 0 ? 0 : 1;
    c.dur = Math.max(0.001, dur);
  }

  _desired(out) {
    const g = this.ghost, W = this.world, c = this.cam;
    const aspect = this.camera.aspect;
    const tall = clamp((1.3 - aspect) / 0.8); // 0 = landscape, 1 = very tall portrait
    const base = _v.copy(g.p).multiplyScalar(CFG.R + W.heightAt(g.p) + CFG.ghost.hover);
    out.lift = 0;
    if (c.mode === 'title') {
      if (this.titleView.stale) this._frameTitle();
      const k = (1 + tall * 0.32) * this.titleView.far;
      out.lift = this.titleView.lift;
      out.pos.copy(base).addScaledVector(g.u, -8.0 * k).addScaledVector(g.right, 5.0 * k + Math.sin(this.time * 0.27) * 0.3).addScaledVector(g.p, 1.9 + tall * 1.3 + Math.sin(this.time * 0.4) * 0.15);
      out.target.copy(base).addScaledVector(g.p, 0.3 - tall * 1.05);
      out.up.copy(g.p);
      out.fov = 36;
    } else if (c.mode === 'play') {
      const lenK = clamp((this.garland.maxLen - CFG.garland.startLen) / (CFG.garland.maxLen - CFG.garland.startLen));
      const dist = (25.5 + lenK * 6.5) * (1 + tall * 0.6);
      const pitch = 0.95;
      out.pos.copy(base).addScaledVector(g.p, dist * Math.sin(pitch)).addScaledVector(g.u, -dist * Math.cos(pitch));
      // Look straight at Boo, so he sits dead centre: steering is measured from the middle of the
      // screen and needs the same room in every direction. (The velocity lead only cancels the
      // smoothing lag below; it doesn't push him off-centre.)
      out.target.copy(base).addScaledVector(g.p, 0.3).addScaledVector(g.vel, 0.12);
      out.up.copy(g.p);
      out.fov = this.rush > 0 ? 45.5 : 42; // a sugar rush opens the lens up a touch
    } else {
      // finale: pull right out and drift around the whole glowing planet
      const k = CFG.R / CFG.grow.radius; // a bigger planet needs a longer lens
      const d = 132 * k * (1 + tall * 0.75);
      const lat = 0.62;
      out.pos.set(Math.cos(c.orbit) * Math.cos(lat) * d, Math.sin(lat) * d, Math.sin(c.orbit) * Math.cos(lat) * d);
      out.target.set(0, (2 + tall * 6) * k, 0);
      out.up.set(0, 1, 0);
      out.fov = 40;
    }
    return out;
  }

  _camera(dt) {
    const c = this.cam, cam = this.camera;
    if (c.mode === 'finale') c.orbit += dt * 0.11;
    const want = this._desired(c.want);
    if (c.blend < 1) {
      c.blend = Math.min(1, c.blend + dt / c.dur);
      const k = easeInOutCubic(c.blend);
      c.pos.lerpVectors(c.from.pos, want.pos, k);
      c.target.lerpVectors(c.from.target, want.target, k);
      c.up.lerpVectors(c.from.up, want.up, k).normalize();
      c.fov = lerp(c.from.fov, want.fov, k);
      c.lift = lerp(c.from.lift, want.lift, k);
    } else {
      const kp = 1 - Math.exp(-(c.mode === 'play' ? 5.5 : 3) * dt);
      const kt = 1 - Math.exp(-(c.mode === 'play' ? 8 : 3) * dt);
      c.pos.lerp(want.pos, kp);
      c.target.lerp(want.target, kt);
      c.up.lerp(want.up, kp).normalize();
      c.fov = lerp(c.fov, want.fov, kp);
      c.lift = lerp(c.lift, want.lift, kp);
    }
    cam.position.copy(c.pos);
    cam.up.copy(c.up);
    if (Math.abs(cam.fov - c.fov) > 0.01) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    if (Math.abs(c.lift) > 0.001) cam.setViewOffset(view.w, view.h, 0, c.lift * view.h, view.w, view.h);
    else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    cam.lookAt(c.target);
    // shake
    const s = this.fx.shake * this.fx.shake * (this.calmMotion ? 0.15 : 1);
    if (s > 0.0005) {
      const t = this.time * 43;
      cam.position.x += Math.sin(t * 1.3) * s * 0.9;
      cam.position.y += Math.sin(t * 1.7 + 1) * s * 0.9;
      cam.position.z += Math.sin(t * 2.1 + 2) * s * 0.9;
      cam.rotateZ(Math.sin(t * 0.9) * s * 0.02);
    }
    cam.updateMatrixWorld();

    this.world.fadeGreat(cam.position, this.ghost.pos, c.mode === 'play' ? dt : -1);

    // fog thins out as the camera pulls away, so wide shots stay crisp
    const far = c.mode === 'finale' ? 0.0016 : (c.mode === 'title' ? 0.009 : 0.0105) * this.fogK; // tonight's weather thickens or thins it
    this.scene.fog.density += (far - this.scene.fog.density) * Math.min(1, dt * 1.5);

    // moonlight comes from over the camera's left shoulder
    cam.getWorldDirection(_dir);
    _right.crossVectors(_dir, cam.up).normalize();
    _up.crossVectors(_right, _dir);
    const focus = c.mode === 'finale' ? _v.set(0, 0, 0) : _v.copy(this.ghost.pos);
    if (c.blend < 1 && c.from && c.mode === 'finale') focus.copy(this.ghost.pos).multiplyScalar(1 - easeInOutCubic(c.blend));
    this.key.position.copy(focus).addScaledVector(_dir, -0.35 * 90).addScaledVector(_up, 0.75 * 90).addScaledVector(_right, -0.55 * 90);
    this.key.target.position.copy(focus);
    this.key.target.updateMatrixWorld();
    this.fill.position.copy(focus).addScaledVector(_right, 60).addScaledVector(_up, 14).addScaledVector(_dir, -22);
    this.fill.target.position.copy(focus);
    this.fill.target.updateMatrixWorld();
    const size = c.mode === 'finale' ? Math.round((50 * CFG.R) / CFG.grow.radius) : c.mode === 'title' ? 20 : 36;
    if (size !== this.shadowSize) {
      this.shadowSize = size;
      const sc = this.key.shadow.camera;
      sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size;
      sc.updateProjectionMatrix();
    }
  }

  // ============================================================ frame

  tick(now) {
    const raw = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    this._tuneQuality(raw);
    this.frame(Math.min(0.05, raw));
  }

  _menus() {
    const inp = this.input, S = this.screens, top = S.top;
    const nav = inp.takeNav(), ok = inp.take('ok'), back = inp.take('back');
    document.body.classList.toggle('pad', inp.padActive);
    if (!top) return;
    if (nav && S.move(nav.x, nav.y)) this.audio.ui('hover');
    if (!ok && !back) return;
    inp.take('boo');
    if (S.age < (top === this.ui.results ? 700 : 250)) return;
    if (back && S.back()) return;
    if ((ok && S.press()) || top !== this.ui.title) return;
    this.start();
  }

  frame(dt) {
    const inp = this.input;
    inp.poll();
    if (inp.take('any')) this.audio.start();
    if (inp.take('mute')) this.toggleMute();
    if (inp.take('photo') && this.state === 'play' && !this.paused) document.body.classList.toggle('photo');
    this._menus();
    if (inp.take('start')) {
      if (this.players.isOpen || this.challenges.isOpen || this.sharePanel.isOpen) this.screens.back();
      else if (this.state === 'title') this.start();
      else this.togglePause();
    }
    if (inp.take('pause')) {
      if (this.players.isOpen) this.players.close();
      else this.togglePause();
    }
    if (this.players.isOpen || this.challenges.isOpen || this.sharePanel.isOpen) {
      inp.take('boo');
      inp.take('wreath');
      inp.take('globe');
    }
    if (inp.take('globe') && this.state === 'play' && !this.paused) { this.minimap.toggle(); this.audio.ui('click'); }

    if (this.paused) {
      inp.take('boo');
      inp.take('wreath');
      U.uTime.value += dt * 0.2;
      this.idle += dt;
      if (this.idle < PAUSED_FRAME && !this.dirty) return;
      this.idle = 0;
      this.render();
      return;
    }
    this.hitStop = Math.max(0, this.hitStop - dt);
    const gdt = this.hitStop > 0 ? dt * 0.1 : dt;
    this.time += gdt;
    U.uTime.value += dt;
    this.update(gdt, dt);
    this.render();
  }

  update(dt, rdt) {
    const g = this.ghost, W = this.world, inp = this.input;
    const playing = this.state === 'play';

    // Pointer steering is measured from the middle of the screen, which is exactly where the play
    // camera holds Boo, so there is the same amount of room to steer in every direction (and camera
    // shake or lag can't feed back into the controls).
    let move = inp.update(view.w / 2, view.h / 2);
    if (!playing) move = ZERO2;
    else if (this.autopilot) move = this._autopilot();
    else move = this.wreath.assist(move, g, dt); // the wreath holds Boo to its ring

    // weather: in a blizzard the gusts carry Boo (and the snow) along with them
    const wx = W.params.weather;
    this.gust = wx.gust > 0 && playing ? clamp(Math.sin(this.time * 0.5) * 1.7 - 0.55) : 0; // blowing about a third of the time
    if (this.gust > 0) {
      g.drift.crossVectors(this.windAxis, g.p).multiplyScalar(wx.gust * this.gust);
      // streaks of snow racing past, so you can see which way it is blowing
      if (Math.random() < rdt * 46 * this.gust) {
        _v.copy(g.pos).addScaledVector(g.right, (Math.random() - 0.5) * 30).addScaledVector(g.u, (Math.random() - 0.5) * 22).addScaledVector(g.p, Math.random() * 2.5);
        this.fx.twinkle(_v, [1.5, 1.7, 2.3], 0.26, 0.5, _v2.copy(g.drift).multiplyScalar(9 / Math.max(0.3, g.drift.length())), 0);
      }
    } else g.drift.set(0, 0, 0);
    this.audio.setWind(wx.wind / 26 + this.gust * 0.65);

    if (this.state === 'title') {
      // on the title screen Boo looks straight down the lens
      g.idleFace = (g.idleFace || new THREE.Vector3()).copy(this.cam.pos).sub(g.pos);
    } else g.idleFace = null;
    g.update(dt, this.time, move, this.state === 'title' ? inp.look : null);
    if (g.justGotHat) {
      g.justGotHat = false;
      this.audio.hatOn();
      this.fx.burst(g.headWorld(_v, 1.2), g.p, 18, [[6, 1, 1], [5, 5, 5], [6, 4.5, 1]], { speed: 6, life: 0.7, size: 0.36 });
      this.ui.popup(g.headWorld(_v, 2), t('pop.phew'), 'note', 1.1);
      this.ui.hint(null);
    }

    if (playing) {
      if (!this.ending) this.elapsed = Math.min(this.duration, this.elapsed + dt);
      this._rules(dt);
      this.booCool = Math.max(0, this.booCool - dt);
      this.streakT = Math.max(0, this.streakT - dt);
      if (this.streakT <= 0) this.streak = 0;
      if (inp.take('boo')) this.boo();
      if (inp.take('wreath')) this.useWreath();
      const left = this.duration - this.elapsed;
      if (left <= 30 && !this.warned) {
        this.warned = true;
        this.ui.hint(t('hint.hurry'), 4);
      }
      if (left <= 10 && left > 0) {
        const s = Math.ceil(left);
        if (s !== this.lastTick) { this.lastTick = s; this.audio.tick(); }
      }
      if (left <= 0) {
        if (this.garland.enabled) {
          this.garland.clear(true);
          this.garland.enabled = false;
        }
        if (this.lighting <= 0) this.finish(false);
      }
    } else if (this.state === 'title') {
      if (inp.take('boo') && (!inp.booAt || this._onBoo(inp.booAt))) this.start();
      inp.take('wreath');
    } else { inp.take('boo'); inp.take('wreath'); }

    this.pickups.update(dt, this.time, playing);
    this._powers(dt);
    // tutorial ring: there until the first loop is closed (or the player clearly doesn't need it)
    if (this.guideOn && (this.state !== 'play' || (this.guideFor === 'loop' && (this.seen.loop || this.elapsed > this.guideEnd)))) this.guideOn = false;
    const ga = this.guideMat.uniforms.uAlpha;
    ga.value += ((this.guideOn ? 1 : 0) - ga.value) * Math.min(1, rdt * 3);
    this.guide.visible = ga.value > 0.01;
    this.garland.update(dt, this.time, g);
    this.humbugs.update(dt, this.time, g, this.garland);
    this.presents.update(dt, this.time, g);
    W.clock = clamp(this.elapsed / this.duration);
    W.update(dt, this.time);
    this._ambient(dt);
    this._timers(dt);
    this.fx.update(dt, this.camera, this.renderer);
    this._camera(rdt);
    this.sky.update(rdt, this.camera, this.renderer, W.spirit, this.gust);

    // HUD
    if (this.state === 'play') {
      this.ui.setClock(this.elapsed, this.duration);
      this.ui.setBoo(1 - this.booCool / CFG.boo.cooldown);
      this.ui.setStreak(this.streak, this.streakT / STREAK_TIME, 1 + Math.min(this.streak - 1, 8) * 0.25);
      this.ui.setHatArrow(g.hatState !== 'on' && g.hatState !== 'returning' ? g.hatWorld(_v) : null, this.camera, g);
      this._markers(rdt);
      this.minimap.update(rdt, this);
      // say what the globe is for, once, at a moment when no other hint is talking
      if (!this.seen.globe && this.elapsed > (this.seen.loop ? 16 : 40) && !this._hinting()) {
        this.seen.globe = true;
        this.ui.hint(t('hint.globe', { bigger: t(this.touch ? 'key.globeTap' : 'key.globeG') }), 7);
      }
    }
    this.ui.update(rdt, this.camera);

    // post-processing drivers
    const fu = this.final.uniforms;
    fu.uTime.value = U.uTime.value;
    if (this.shockT < 1) {
      this.shockT = Math.min(1, this.shockT + rdt / 0.75);
      _v.copy(g.pos).project(this.camera);
      fu.uShock.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, this.shockT * 0.85, (1 - this.shockT) * (1 - this.shockT));
    } else fu.uShock.value.w = 0;
    fu.uAberration.value = 0.01 + (this.calmMotion ? 0 : this.fx.shake * 0.1);
    this.flash = Math.max(0, this.flash - rdt * 0.9);
    fu.uFlash.value = this.flash * this.flash;
    const left = this.duration - this.elapsed;
    const danger = playing && left <= 30 ? 0.35 + 0.35 * Math.sin(this.time * (left <= 10 ? 12 : 6)) : 0;
    fu.uDanger.value += (danger - fu.uDanger.value) * Math.min(1, rdt * 6);
    // the whole picture warms up a touch as the planet lights
    this.bloom.strength = this.bloomBase + W.spirit * 0.06 + (this.state === 'finale' ? 0.05 : 0);

    this.audio.update(W.spirit, clamp(g.speed / CFG.ghost.speed), playing && left <= 30 ? 1 : 0);
  }

  _rules(dt) {
    const W = this.world, K = CFG.king, H = this.humbugs;
    if (H.hold && (this.seen.loop || this.elapsed > CFG.guide.hold)) H.hold = this.pickups.hold = false;
    if (this.guideOn) {
      this.guideT += dt;
      if (this.guideT > CFG.guide.again && !this._hinting()) {
        this.guideT = 0;
        if (this.guideFor !== 'tree') this.ui.hint(t('hint.loopAgain'), 7);
        else if (this.guideTold < CFG.guide.tree) this.ui.hint(t('hint.treeReady'), 7);
        this.guideTold++;
      }
    }
    if (W.params.classic || this.ending) return;
    if (W.params.boss && !this.kingCame && (W.spirit >= K.at || this.elapsed > this.duration * K.late)) this._summonKing();
    this.goalT -= dt;
    if (this.goalT > 0) return;
    this.goalT = GOAL_CHECK;
    this._checkGoals();
    if (this.tellGoals && this.elapsed > 9 && !this._hinting()) {
      this.tellGoals = false;
      this.ui.hint(`<b>${t('goal.title')}</b>: ${this.goals.list.map((goal) => this.ui.goalText(goal)).join(' · ')}`, 8);
    }
    if (this.seen.hole || this._hinting() || (this.night === 1 && this.elapsed < 60)) return;
    const hole = this._nearHole();
    if (!hole || Math.acos(clamp(hole.n.dot(this.ghost.p), -1, 1)) * CFG.R > CFG.rules.holeHint) return;
    this.seen.hole = true;
    this.ui.hint(t('hint.burrow'), 7);
  }

  _onBoo(p) {
    _v.copy(this.ghost.pos).project(this.camera);
    const x = (_v.x * 0.5 + 0.5) * view.w, y = (0.5 - _v.y * 0.5) * view.h;
    return Math.hypot(p.x - x, p.y - y) < Math.max(90, Math.min(view.w, view.h) * 0.24);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
    if (!this.retired) return;
    this.retired.dispose();
    this.retired = null;
  }
}

// ------------------------------------------------------------------ boot

let game;
try {
  game = new Game();
} catch (err) {
  console.error(err);
  const f = document.getElementById('fade');
  if (f) f.innerHTML = `<span style="max-width:30em;text-align:center;padding:1em">${t('err.start')}<br><small>${String(err && err.message ? err.message : err)}</small></span>`;
}

// A small console API, because you were going to open the dev tools anyway.
if (game) {
  try { sessionStorage.removeItem('boomas.retry'); } catch (_) { /* fine */ } // loaded: forget any reload attempts
  window.boo = {
    game,
    /** Advance the simulation by `seconds` in fixed steps (used by the headless screenshot tests). */
    step(seconds = 1, dt = 1 / 60) {
      const n = Math.max(1, Math.round(seconds / dt));
      for (let i = 0; i < n; i++) {
        const inp = game.input;
        if (game.paused) continue;
        game.time += dt;
        U.uTime.value += dt;
        game.update(dt, dt);
        void inp;
      }
      game.render();
    },
    /** Light a fraction of the planet instantly. boo.light(1) wins the night. */
    light(frac = 1) {
      const W = game.world;
      const want = Math.round(W.lightables.length * frac);
      for (const o of W.lightables) { if (W.litCount >= want) break; W.setLit(o, true); }
      game._spiritChanged();
    },
    bug() { return game.humbugs.spawn(); },
    king() { game._summonKing(); },
    /** Drop a power-up: 'star', 'wreath' or 'cane'. */
    pickup(kind = 'wreath') { return game.pickups.spawn(kind); },
    autopilot(on = true) { game.autopilot = on; },
    night(n) { game.state = 'title'; game.startNight(n); },
    seed: game.seed,
  };
  for (const [key, value] of Object.entries(window.boo)) {
    if (typeof value === 'function') {
      window.boo[key] = (...args) => {
        game.online.ranked = false;
        return value.apply(window.boo, args);
      };
    }
  }
  console.log(
    '%c  .-.\n (o o)   BOO-CHRISTMAS  by Lucas Lima (opZywl) · github.com/opZywl\n | O \\   looking for bugs? they\'re called Humbugs here.\n  \\   \\  try: boo.light(0.5)  boo.bug()  boo.pickup(\'wreath\')  boo.night(3)\n   `~~~\'',
    'color:#bfe3ff;font-family:monospace;line-height:1.25'
  );
}
