// Keyboard and pointer input. Jump is a one-shot edge (pressed once, used once by the
// loop, so a press between two frames is never lost and never counted twice); duck is a
// held state. Pause, confirm and mute are one-shot actions. The mute speaker in the HUD
// is clickable: the caller hands in a function returning its logical rectangle.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_JUMP = 4;
export const ACTION_MUTE = 8;

const JUMP = new Set(['Space', 'ArrowUp', 'KeyW']);
const DUCK = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, getMuteRect) {
  let duck = false;
  let actions = 0;

  function pointInMute(clientX, clientY) {
    if (typeof getMuteRect !== 'function') return false;
    const rect = getMuteRect();
    if (rect === null) return false;
    const box = canvas.getBoundingClientRect();
    const x = (clientX - box.left) * (canvas.width / box.width);
    const y = (clientY - box.top) * (canvas.height / box.height);
    // The rect is in logical 1280x720 coordinates; the canvas is scaled to fit.
    const scale = Math.min(canvas.width / 1280, canvas.height / 720);
    const ox = (canvas.width - 1280 * scale) / 2;
    const oy = (canvas.height - 720 * scale) / 2;
    const lx = (x - ox) / scale;
    const ly = (y - oy) / scale;
    return lx >= rect.x && lx <= rect.x + rect.width && ly >= rect.y && ly <= rect.y + rect.height;
  }

  window.addEventListener('keydown', (event) => {
    if (JUMP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_JUMP | ACTION_CONFIRM;
    } else if (DUCK.has(event.code)) {
      duck = true;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (DUCK.has(event.code)) duck = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => { duck = false; });

  canvas.addEventListener('pointerdown', (event) => {
    if (pointInMute(event.clientX, event.clientY)) actions |= ACTION_MUTE;
    else actions |= ACTION_JUMP | ACTION_CONFIRM;
  });

  return {
    duckHeld() { return duck; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
