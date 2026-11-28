// The game's rules and state, with no drawing and no browser in it: the turkey, the farmer
// chasing from the left, ground obstacles (fence, hay bale, oven, stuck knife, washing line),
// falling carving knives, corn pickups, particles, score, lives and distance. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Pools are allocated once, at boot.
import { CORN, CLEAR_POINTS, FARMER, FIELD, KNIFE_FALL, LIVES, OBSTACLE, PLAYER, POOL, RUN, SPAWN } from './config.js';

export const KIND_FENCE = 0;
export const KIND_HAY = 1;
export const KIND_OVEN = 2;
export const KIND_KNIFE = 3;
export const KIND_LINE = 4;
export const KIND_FALL = 5;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_OVER = 4;
export const EVENT_ESCAPED = 8;
export const EVENT_CLEAR = 16;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function turkeyBox(player) {
  const height = player.ducking ? PLAYER.duckHeight : PLAYER.height;
  const inset = (PLAYER.width - PLAYER.hitWidth) / 2;
  return { x: player.x + inset, y: player.y - height, width: PLAYER.hitWidth, height };
}

export function createWorld(random) {
  const player = {
    x: PLAYER.x, y: FIELD.groundY, vy: 0, grounded: true, ducking: false,
    flapUsed: false, invulnerable: 0, squash: 0, runPhase: 0, stumble: 0,
  };
  const obstacles = [];
  for (let i = 0; i < POOL.obstacles; i += 1) {
    obstacles.push({ active: false, kind: KIND_FENCE, x: 0, y: 0, width: 0, height: 0, counted: false, hit: false, stuck: 0, seed: 0 });
  }
  const corns = [];
  for (let i = 0; i < POOL.corns; i += 1) {
    corns.push({ active: false, x: 0, y: 0, baseY: 0, phase: 0 });
  }
  const falls = [];
  for (let i = 0; i < POOL.falls; i += 1) {
    falls.push({ active: false, x: 0, y: 0, vy: 0, targeted: false });
  }
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) {
    particles.push({ active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff', rot: 0, vr: 0 });
  }
  const state = {
    player, obstacles, corns, falls, particles,
    score: 0, corn: 0, lives: LIVES, elapsed: 0, distancePx: 0, distanceM: 0,
    speed: RUN.baseSpeed, gap: FARMER.startGap, shake: 0,
    spawnTimer: 1.1, knifeTimer: 1.6, cornTimer: 0.9, over: false, escaped: false,
  };

  function free(list) {
    for (let i = 0; i < list.length; i += 1) if (!list[i].active) return list[i];
    return null;
  }

  function burst(x, y, kind, count, color) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      p.active = true;
      p.kind = kind;
      p.x = x + (random() - 0.5) * 20;
      p.y = y + (random() - 0.5) * 14;
      p.vx = (random() - 0.5) * 320;
      p.vy = -random() * 260 - 40;
      p.maxLife = 0.5 + random() * 0.5;
      p.life = p.maxLife;
      p.size = kind === 0 ? 5 + random() * 6 : 3 + random() * 4;
      p.color = color;
      p.rot = random() * Math.PI * 2;
      p.vr = (random() - 0.5) * 12;
    }
  }

  function reset() {
    player.x = PLAYER.x;
    player.y = FIELD.groundY;
    player.vy = 0;
    player.grounded = true;
    player.ducking = false;
    player.flapUsed = false;
    player.invulnerable = 0;
    player.squash = 0;
    player.runPhase = 0;
    player.stumble = 0;
    for (const o of obstacles) o.active = false;
    for (const c of corns) c.active = false;
    for (const f of falls) f.active = false;
    for (const p of particles) p.active = false;
    state.score = 0;
    state.corn = 0;
    state.cleared = 0;
    state.lives = LIVES;
    state.elapsed = 0;
    state.distancePx = 0;
    state.distanceM = 0;
    state.speed = RUN.baseSpeed;
    state.gap = FARMER.startGap;
    state.shake = 0;
    state.spawnTimer = 1.1;
    state.knifeTimer = 1.6;
    state.cornTimer = 0.9;
    state.over = false;
    state.escaped = false;
  }

  function spawnObstacle() {
    const o = free(obstacles);
    if (o === null) return;
    const roll = random();
    let kind = KIND_FENCE;
    let size = OBSTACLE.fence;
    if (roll < 0.32) { kind = KIND_FENCE; size = OBSTACLE.fence; }
    else if (roll < 0.60) { kind = KIND_HAY; size = OBSTACLE.hay; }
    else if (roll < 0.78) { kind = KIND_OVEN; size = OBSTACLE.oven; }
    else { kind = KIND_LINE; size = OBSTACLE.line; }
    o.active = true;
    o.kind = kind;
    o.width = size.width;
    o.height = size.height;
    o.x = FIELD.width + 80;
    o.y = FIELD.groundY - (size.top ?? size.height);
    o.counted = false;
    o.hit = false;
    o.stuck = 0;
    o.seed = random();
  }

  function spawnFallingKnife() {
    const f = free(falls);
    if (f === null) return;
    const targeted = random() < KNIFE_FALL.targetChance;
    f.active = true;
    f.targeted = targeted;
    f.x = targeted
      ? player.x + (random() - 0.3) * 60
      : player.x + 170 + random() * 460;
    f.y = -90;
    f.vy = KNIFE_FALL.speed;
  }

  function spawnCornArc() {
    const baseX = FIELD.width + 80;
    const arc = random() < 0.5;
    const count = 4;
    for (let i = 0; i < count; i += 1) {
      const c = free(corns);
      if (c === null) return;
      c.active = true;
      c.x = baseX + i * 46;
      if (arc) {
        // An arc peaking above a jump's height: worth jumping for.
        const t = i / (count - 1);
        c.baseY = FIELD.groundY - 60 - Math.sin(t * Math.PI) * 130;
      } else {
        c.baseY = FIELD.groundY - 58;
      }
      c.y = c.baseY;
      c.phase = random() * Math.PI * 2;
    }
  }

  function hit() {
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    player.stumble = 0.6;
    state.gap = Math.max(0, state.gap - FARMER.obstacleGain);
    state.shake = 13;
    burst(player.x + PLAYER.width / 2, player.y - 40, 0, 14, '#a0522d');
    burst(player.x + PLAYER.width / 2, player.y - 40, 0, 6, '#e8e4da');
    if (state.lives <= 0) {
      state.over = true;
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  /**
   * One fixed step. `input` is { jump: boolean (edge), duck: boolean (held) }.
   * With `harmless` set (the title screen's backdrop) things scroll but nothing
   * touches the player, nothing scores, and the farmer never gains.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.over || state.escaped) return events;
    state.elapsed += dt;
    state.speed = Math.min(RUN.maxSpeed, RUN.baseSpeed + RUN.rampPerSec * state.elapsed);
    const speed = player.stumble > 0 ? state.speed * 0.55 : state.speed;
    state.distancePx += speed * dt;
    state.distanceM = Math.floor(state.distancePx / RUN.pxPerM);
    state.score = state.distanceM + state.corn * CORN.points + state.cleared * CLEAR_POINTS;

    if (!harmless && state.distanceM >= RUN.escapeM) {
      state.escaped = true;
      burst(player.x + PLAYER.width / 2, player.y - 50, 1, 24, '#f2c94c');
      return EVENT_ESCAPED;
    }

    // --- the turkey ---
    if (input.duck && player.grounded) player.ducking = true;
    else if (!input.duck) player.ducking = false;
    if (input.jump && !player.ducking) {
      if (player.grounded) {
        player.vy = -PLAYER.jumpV;
        player.grounded = false;
        player.flapUsed = false;
        player.squash = -0.22;
      } else if (!player.flapUsed) {
        player.vy = -PLAYER.flapV;
        player.flapUsed = true;
        player.squash = -0.14;
        burst(player.x + 8, player.y - 20, 0, 4, '#e8e4da');
      }
    }
    player.vy += PLAYER.gravity * dt;
    player.y += player.vy * dt;
    if (player.y >= FIELD.groundY) {
      if (!player.grounded && player.vy > 500) {
        player.squash = 0.2;
        burst(player.x + PLAYER.width / 2, FIELD.groundY, 2, 6, '#c9b18a');
      }
      player.y = FIELD.groundY;
      player.vy = 0;
      player.grounded = true;
      player.flapUsed = false;
    }
    if (player.grounded && !player.ducking) player.runPhase += speed * dt * 0.045;
    player.squash += (0 - player.squash) * Math.min(1, dt * 10);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.stumble > 0) player.stumble = Math.max(0, player.stumble - dt);

    // --- the farmer ---
    if (!harmless) state.gap = Math.min(FARMER.maxGap, state.gap + FARMER.recoverPerSec * dt);
    if (state.gap <= 0) {
      state.over = true;
      return EVENT_OVER;
    }

    // --- spawning ---
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnObstacle();
      state.spawnTimer = (SPAWN.minGap + random() * SPAWN.gapJitter) / state.speed;
    }
    state.knifeTimer -= dt;
    if (state.knifeTimer <= 0) {
      spawnFallingKnife();
      state.knifeTimer = (KNIFE_FALL.interval + random() * KNIFE_FALL.intervalJitter)
        * Math.max(0.6, 1 - state.elapsed / 150);
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      spawnCornArc();
      state.cornTimer = CORN.interval + random() * CORN.intervalJitter;
    }

    const box = turkeyBox(player);

    // --- ground obstacles ---
    for (let i = 0; i < obstacles.length; i += 1) {
      const o = obstacles[i];
      if (!o.active) continue;
      o.x -= speed * dt;
      if (o.kind === KIND_KNIFE && o.stuck > 0) {
        o.stuck -= dt;
        if (o.stuck <= 0) o.active = false;
      }
      if (o.x + o.width < -60) { o.active = false; continue; }
      if (!o.counted && o.x + o.width < player.x) {
        o.counted = true;
        state.cleared += 1;
        events |= EVENT_CLEAR;
      }
      if (harmless || o.hit) continue;
      // The washing line only catches a turkey that is standing up.
      if (o.kind === KIND_LINE && player.ducking) continue;
      if (overlaps(o, box)) {
        o.hit = true;
        o.active = false;
        events |= hit();
        if (events & EVENT_OVER) return events;
      }
    }

    // --- falling knives ---
    for (let i = 0; i < falls.length; i += 1) {
      const f = falls[i];
      if (!f.active) continue;
      f.y += f.vy * dt;
      if (f.y >= FIELD.groundY - 72) {
        f.active = false;
        const cx = player.x + PLAYER.width / 2;
        if (!harmless && player.grounded && player.invulnerable === 0
          && f.x > cx - 44 && f.x < cx + 44) {
          state.gap = Math.max(0, state.gap - FARMER.knifeGain);
          events |= hit();
          if (events & EVENT_OVER) return events;
          continue;
        }
        // It clatters into the dirt and is gone: a stuck knife where the turkey just
        // dodged would be a hazard exactly where it is about to land.
        burst(f.x, FIELD.groundY, 2, 5, '#c9b18a');
      }
    }

    // --- corn ---
    for (let i = 0; i < corns.length; i += 1) {
      const c = corns[i];
      if (!c.active) continue;
      c.x -= speed * dt;
      c.phase += dt * 5;
      c.y = c.baseY + Math.sin(c.phase) * 4;
      if (c.x < -40) { c.active = false; continue; }
      if (harmless) continue;
      if (c.x + CORN.size > box.x && c.x < box.x + box.width
        && c.y + CORN.size > box.y && c.y < box.y + box.height) {
        c.active = false;
        state.corn += 1;
        state.gap = Math.min(FARMER.maxGap, state.gap + -FARMER.cornGain);
        burst(c.x + CORN.size / 2, c.y + CORN.size / 2, 1, 7, '#f2c94c');
        events |= EVENT_CORN;
      }
    }

    // --- particles ---
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 0 ? 500 : 120) * dt;
      p.vx *= 0.98;
      p.rot += p.vr * dt;
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);

    return events;
  }

  state.cleared = 0;
  reset();
  return { state, reset, step, burst };
}
