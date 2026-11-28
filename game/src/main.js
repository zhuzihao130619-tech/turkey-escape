// Boot and the one loop: input is read once per frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, caught and escaped.
//
// ?seed=N fixes the spawn pattern. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CLOSECALL, EVENT_CORN, EVENT_ESCAPED, EVENT_FEATHER, EVENT_HIT, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_JUMP, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_ESCAPED, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
    if (raw && typeof raw.score === 'number') return { score: raw.score, distanceM: raw.distanceM || 0 };
    return { score: 0, distanceM: 0 };
  } catch {
    return { score: 0, distanceM: 0 };
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, sound.isMuted());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, () => renderer.muteRect());
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // A jump pressed on a frame where no physics step runs (common on 120 Hz
  // displays, where a step runs only every other frame) must not be lost:
  // keep it until a step consumes it.
  let pendingJump = false;

  // A read-only hook for automated smoke tests (and curious players): the current
  // screen and the world's live state. It changes nothing about the game.
  window.__turkeyRun = {
    get screen() { return screen; },
    get state() { return world.state; },
    get best() { return best; },
    get muted() { return sound.isMuted(); },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.click();
    announce('Playing. Three lives. Reach 1200 metres to escape.');
  }

  function finishRun(escaped) {
    screen = escaped ? SCREEN_ESCAPED : SCREEN_OVER;
    if (world.state.score > best.score || world.state.distanceM > best.distanceM) {
      best = {
        score: Math.max(best.score, world.state.score),
        distanceM: Math.max(best.distanceM, world.state.distanceM),
      };
      saveBest(best);
    }
    if (escaped) {
      sound.escaped();
      announce(`Escaped! Score ${world.state.score}. Best ${best.score}.`);
    } else {
      sound.caught();
      announce(`Caught for dinner. Score ${world.state.score}. Best ${best.score}.`);
    }
  }

  /**
   * Handle this frame's one-shot actions. Returns the jump flag the world step should
   * see: a press that started the game is spent on starting, not on jumping.
   */
  function handleActions(actions) {
    let jump = (actions & ACTION_JUMP) !== 0;
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMuted();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_ESCAPED)) {
      startGame();
      jump = false;
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & (ACTION_JUMP | ACTION_CONFIRM)) sound.unlock();
    return jump;
  }

  function step(jump) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { jump: false, duck: false }, true);
      return;
    }
    const events = world.step(STEP, { jump, duck: input.duckHeld() }, false);
    if (events & EVENT_ESCAPED) finishRun(true);
    else if (events & EVENT_OVER) finishRun(false);
    else if (events & EVENT_HIT) {
      sound.hit();
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    } else if (events & EVENT_CORN) sound.corn();
    if (events & EVENT_CLOSECALL) sound.closeCall();
    if (events & EVENT_FEATHER) sound.feather();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are read exactly once per frame. The jump edge is spent on the first
    // sub-step only, never twice, never lost: if no sub-step runs this frame, the
    // pending jump carries over to the next frame's first sub-step.
    const actions = input.takeActions();
    pendingJump = handleActions(actions) || pendingJump;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(pendingJump);
        pendingJump = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      pendingJump = false;
    }
    renderer.draw(world.state, screen, best, sound.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch up unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Turkey Run. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
