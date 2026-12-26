import { RNG } from './utils.js';

const HALF = 0.5;
const HAT_SPIRIT = 0.75;
const calm = (world) => !world.params.boss;

const GOALS = {
  half: { level: 0, need: () => 1, have: (g) => (g.world.shown >= HALF ? 1 : 0), lost: (g) => g.elapsed > g.duration / 2 },
  plug: { level: 0, need: () => 2, have: (g) => g.stats.plugged },
  gifts: { level: 0, need: (n) => (n > 3 ? 6 : 4), have: (g) => g.stats.presents },
  big: { level: 1, need: (n) => Math.min(12, 7 + Math.floor(n / 3)), have: (g) => g.stats.biggest },
  wrap: { level: 1, need: (n) => Math.min(12, 5 + n), have: (g) => g.stats.wrapped, when: calm },
  streak: { level: 1, need: () => 4, have: (g) => g.stats.bestStreak },
  mark: { level: 1, need: () => 1, have: (g) => (g.world.landmark?.used || g.world.landmark?.lit ? 1 : 0), when: (world) => !!world.landmark },
  live: { level: 2, need: (n) => (n >= 5 ? 3 : 2), have: (g) => g.stats.live, when: calm },
  circle: { level: 2, need: () => 1, have: (g) => g.stats.circles },
  pack: { level: 2, need: () => 1, have: (g) => g.stats.packs, when: calm },
  hat: { level: 2, need: () => 1, have: (g, end) => (end && g.world.shown >= HAT_SPIRIT ? 1 : 0), lost: (g) => g.stats.hats > 0 },
};

export class Goals {
  constructor() {
    this.list = [];
  }

  reset(world, wanted) {
    this.list = [];
    if (!wanted) return;
    const rng = new RNG(`${world.seed}:goals:${world.night}`);
    for (let level = 0; level < 3; level++) {
      const ids = Object.keys(GOALS).filter((id) => GOALS[id].level === level && (!GOALS[id].when || GOALS[id].when(world)));
      const id = rng.pick(ids);
      this.list.push({ id, need: GOALS[id].need(world.night), have: 0, done: false, lost: false });
    }
  }

  check(game, end = false) {
    const fresh = [];
    for (const goal of this.list) {
      if (goal.done || goal.lost) continue;
      const def = GOALS[goal.id];
      goal.lost = !!def.lost && def.lost(game);
      if (goal.lost) continue;
      goal.have = def.have(game, end);
      if (goal.have < goal.need) continue;
      goal.done = true;
      fresh.push(goal);
    }
    return fresh;
  }

  get all() {
    return this.list.length > 0 && this.list.every((goal) => goal.done);
  }
}
