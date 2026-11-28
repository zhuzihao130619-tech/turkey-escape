// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (jump when a
// ground obstacle is close, flap over the oven, duck under a low branch, jump when a knife
// is about to land on the turkey), so the frame is what a short game really looks like and
// the same seed always gives the same frame.
import { FIELD, OBSTACLE, PLAYER, STEP } from './config.js';
import { EVENT_ESCAPED, EVENT_OVER, KIND_LINE, KIND_OVEN } from './world.js';
import { SCREEN_ESCAPED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 20;
const END_GOOD_SECONDS = 15;
const END_LIMIT_SECONDS = 180;
const SAMPLE = 1 / 30;

/** The nearest falling knife whose landing point is near the turkey, or null. */
function threateningKnife(state) {
  const cx = state.player.x + PLAYER.width / 2;
  for (let i = 0; i < state.falls.length; i += 1) {
    const f = state.falls[i];
    if (!f.active) continue;
    const timeToLand = (FIELD.groundY - 72 - f.y) / 950;
    if (timeToLand > 0 && timeToLand < 0.45 && Math.abs(f.x - cx) < 70) return f;
  }
  return null;
}

/**
 * One step of input for the autopilot. It looks at every obstacle ahead, not just the
 * nearest: a fence in front must not hide the oven behind it, or the flap never fires.
 * `skill` is how early it reacts: a good pilot jumps late and flaps over the oven; a
 * clumsy one reacts too late and never flaps.
 * (Exported so a headless harness can drive the world for tuning.)
 */
export function autopilot(state, skill) {
  const player = state.player;
  const input = { jump: false, duck: false };
  const front = player.x + PLAYER.width;
  // Jump late, not early: the turkey should be near its apex as it crosses the
  // obstacle, so it is still high on the far edge. (Jumping at 0.30 s out made it
  // descend onto the far edge of fences and stuck knives.)
  const react = skill === 'good' ? state.speed * 0.22 : 70;
  let nearestDist = Infinity;
  let ovenNear = false;
  let branchNear = false;
  for (let i = 0; i < state.obstacles.length; i += 1) {
    const o = state.obstacles[i];
    if (!o.active || o.hit) continue;
    if (o.x + o.width < player.x) continue;
    const dist = o.x - front;
    if (o.kind === KIND_OVEN && dist < 180) ovenNear = true;
    // The branch is wide: keep ducking (or stay high) for its whole span under the turkey.
    if (o.kind === KIND_LINE && dist < 190 && dist > -200) branchNear = true;
    if (o.kind === KIND_LINE) continue;
    if (dist < nearestDist) nearestDist = dist;
  }
  if (branchNear) {
    if (player.grounded) input.duck = true;
    // Airborne and low over a branch: flap to rise above it instead of landing on it.
    else if (!player.flapUsed && player.y > FIELD.groundY - 95) input.jump = true;
  }
  if (player.grounded && nearestDist < react) input.jump = true;
  // Flap over any oven ahead, even when another obstacle is nearer: the oven is too
  // tall and wide for one jump.
  if (!player.grounded && !player.flapUsed && ovenNear && skill === 'good' && player.vy > -350) {
    input.jump = true;
  }
  // Dodge a knife by jumping — but never into a ground obstacle just ahead; the
  // obstacle jump takes priority and gets the turkey airborne anyway.
  const knife = threateningKnife(state);
  if (knife !== null && player.grounded && nearestDist > 240) input.jump = true;
  return input;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score/distance to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { jump: false, duck: false }, true);
    return { screen: SCREEN_TITLE, best: { score: 0, distanceM: 0 } };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, autopilot(world.state, 'good'), false);
      if (events & (EVENT_OVER | EVENT_ESCAPED)) break;
    }
    // Then keep playing until the turkey is caught mid-jump over something (or 3 s
    // pass), and let it rise to near the top of the jump: the cover frame should show
    // the game in motion, not standing still.
    if (!world.state.over && !world.state.escaped) {
      let airborne = false;
      for (let i = 0; i < 3 / STEP; i += 1) {
        const events = world.step(STEP, autopilot(world.state, 'good'), false);
        if (events & (EVENT_OVER | EVENT_ESCAPED)) break;
        if (!world.state.player.grounded) { airborne = true; break; }
      }
      if (airborne) {
        for (let i = 0; i < 12; i += 1) {
          const events = world.step(STEP, autopilot(world.state, 'good'), false);
          if (events & (EVENT_OVER | EVENT_ESCAPED)) break;
          if (world.state.player.grounded) break;
        }
      }
    }
    const state = world.state;
    if (state.escaped) return { screen: SCREEN_ESCAPED, best: { score: state.score, distanceM: state.distanceM } };
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: { score: state.score, distanceM: state.distanceM } };
  }
  // End: a good run first, then the pilot gives up — the turkey is caught.
  for (let i = 0; i < END_GOOD_SECONDS / STEP; i += 1) {
    if (world.step(STEP, autopilot(world.state, 'good'), false) & (EVENT_OVER | EVENT_ESCAPED)) break;
  }
  if (!world.state.over && !world.state.escaped) {
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, { jump: false, duck: false }, false);
      if (events & EVENT_OVER) break;
      if (events & EVENT_ESCAPED) break;
    }
  }
  const state = world.state;
  if (state.escaped) return { screen: SCREEN_ESCAPED, best: { score: state.score, distanceM: state.distanceM } };
  return { screen: SCREEN_OVER, best: { score: state.score, distanceM: state.distanceM } };
}
