// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A parallax farmyard (sky, sun, clouds, hills, trees, barn, fence, ground) that
// shifts from morning to dusk as the run goes on; a squash-and-stretch turkey, a farmer
// chasing from the left, the oven, knives and corn; particles, screen shake, HUD and panels.
// Text that holds a number is rebuilt only when the number changes.
import { FIELD, FONT, LIVES, OBSTACLE, PALETTE, PLAYER, RUN } from './config.js';
import { KIND_FENCE, KIND_HAY, KIND_KNIFE, KIND_LINE, KIND_OVEN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_ESCAPED = 'escaped';

const LIFE_SIZE = 26;
const MUTE_RECT = { x: FIELD.width - 48, y: 14, width: 36, height: 36 };

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function css(rgb, alpha) {
  const r = Math.round(rgb[0]);
  const g = Math.round(rgb[1]);
  const b = Math.round(rgb[2]);
  return alpha === undefined ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

/** Pick the sky's three stops for run progress p (0 = morning, 1 = dusk). */
function skyStops(p) {
  const sets = PALETTE.sky;
  const a = p < 0.5 ? 0 : 1;
  const b = p < 0.5 ? 1 : 2;
  const t = p < 0.5 ? p * 2 : (p - 0.5) * 2;
  return {
    top: css(mixRgb(hexRgb(sets[a].top), hexRgb(sets[b].top), t)),
    mid: css(mixRgb(hexRgb(sets[a].mid), hexRgb(sets[b].mid), t)),
    low: css(mixRgb(hexRgb(sets[a].low), hexRgb(sets[b].low), t)),
  };
}

function shade(index, p) {
  const sets = PALETTE[index];
  const a = p < 0.5 ? 0 : 1;
  const b = p < 0.5 ? 1 : 2;
  const t = p < 0.5 ? p * 2 : (p - 0.5) * 2;
  return css(mixRgb(hexRgb(sets[a]), hexRgb(sets[b]), t));
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const distLabel = cachedLabel('');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, bold) {
    const key = size + (bold ? 'b' : '');
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  // ---------- background ----------

  function drawSky(state) {
    const p = Math.min(1, state.distanceM / RUN.escapeM);
    const stops = skyStops(p);
    const grad = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, stops.top);
    grad.addColorStop(0.55, stops.mid);
    grad.addColorStop(1, stops.low);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);

    // The sun sinks and reddens as the day wears on.
    const sunRgb = mixRgb(hexRgb(PALETTE.sun[0]), hexRgb(PALETTE.sun[2]), p);
    const sunX = 1060 - p * 780;
    const sunY = 96 + p * 210;
    context.fillStyle = css(sunRgb, 0.25);
    context.beginPath();
    context.arc(sunX, sunY, 62, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = css(sunRgb);
    context.beginPath();
    context.arc(sunX, sunY, 44, 0, Math.PI * 2);
    context.fill();

    // Clouds drift slowly on their own parallax.
    context.fillStyle = PALETTE.cloud;
    for (let i = 0; i < 5; i += 1) {
      const span = FIELD.width + 360;
      const cx = ((i * 397 + 120 - state.distancePx * 0.12) % span + span) % span - 180;
      const cy = 60 + i * 34 + Math.sin(i * 2.1) * 12;
      const s = 0.8 + hash(i * 7) * 0.5;
      context.beginPath();
      context.ellipse(cx, cy, 52 * s, 16 * s, 0, 0, Math.PI * 2);
      context.ellipse(cx + 34 * s, cy + 5, 36 * s, 13 * s, 0, 0, Math.PI * 2);
      context.ellipse(cx - 36 * s, cy + 6, 30 * s, 12 * s, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawHills(state) {
    const p = Math.min(1, state.distanceM / RUN.escapeM);
    context.fillStyle = shade('hillFar', p);
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 40) {
      const wx = x + state.distancePx * 0.25;
      context.lineTo(x, FIELD.groundY - 120 - Math.sin(wx * 0.004) * 46 - Math.sin(wx * 0.011) * 18);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();

    context.fillStyle = shade('hillNear', p);
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 40) {
      const wx = x + state.distancePx * 0.4;
      context.lineTo(x, FIELD.groundY - 62 - Math.sin(wx * 0.006 + 2) * 30 - Math.sin(wx * 0.017) * 10);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();

    // Trees on the near hill line.
    context.fillStyle = shade('tree', p);
    const spacing = 260;
    const start = Math.floor((state.distancePx * 0.4 - 100) / spacing);
    for (let i = start; i < start + 8; i += 1) {
      const wx = i * spacing + hash(i * 3) * 120;
      const x = wx - state.distancePx * 0.4;
      if (x < -80 || x > FIELD.width + 80) continue;
      const h = 54 + hash(i * 5) * 40;
      const base = FIELD.groundY - 52 - Math.sin(wx * 0.006 + 2) * 30;
      context.beginPath();
      context.moveTo(x, base - h);
      context.lineTo(x - 26, base);
      context.lineTo(x + 26, base);
      context.closePath();
      context.fill();
      context.fillRect(x - 3, base, 6, 14);
    }
  }

  function drawBarn(state) {
    const span = 1150;
    const start = Math.floor((state.distancePx * 0.55 - 200) / span);
    for (let i = start; i < start + 3; i += 1) {
      const bx = i * span + 420 + hash(i * 11) * 200;
      const x = bx - state.distancePx * 0.55;
      if (x < -260 || x > FIELD.width + 60) continue;
      const by = FIELD.groundY - 8;
      context.fillStyle = PALETTE.barn;
      context.fillRect(x, by - 128, 190, 128);
      // Gambrel roof.
      context.fillStyle = '#8e2b20';
      context.beginPath();
      context.moveTo(x - 12, by - 128);
      context.lineTo(x + 95, by - 178);
      context.lineTo(x + 202, by - 128);
      context.closePath();
      context.fill();
      // Door, window, trim.
      context.fillStyle = PALETTE.barnTrim;
      context.fillRect(x + 70, by - 84, 50, 84);
      context.fillStyle = '#5a1f16';
      context.beginPath();
      context.moveTo(x + 70, by - 84);
      context.lineTo(x + 95, by - 104);
      context.lineTo(x + 120, by - 84);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.barnTrim;
      context.fillRect(x + 22, by - 108, 26, 26);
      context.fillRect(x + 142, by - 108, 26, 26);
      context.strokeStyle = PALETTE.barnTrim;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + 70, by - 42);
      context.lineTo(x + 120, by - 42);
      context.moveTo(x + 95, by - 84);
      context.lineTo(x + 95, by);
      context.stroke();
      // A windmill beside every second barn.
      if (i % 2 === 0) {
        const wx = x + 250;
        context.strokeStyle = '#6b4a2f';
        context.lineWidth = 5;
        context.beginPath();
        context.moveTo(wx - 14, by);
        context.lineTo(wx, by - 150);
        context.moveTo(wx + 14, by);
        context.lineTo(wx, by - 150);
        context.stroke();
        const spin = state.elapsed * 0.7 + i;
        context.strokeStyle = '#f3ead8';
        context.lineWidth = 4;
        for (let b = 0; b < 4; b += 1) {
          const a = spin + (b * Math.PI) / 2;
          context.beginPath();
          context.moveTo(wx, by - 150);
          context.lineTo(wx + Math.cos(a) * 42, by - 150 + Math.sin(a) * 42);
          context.stroke();
        }
      }
    }
  }

  function drawGround(state) {
    const p = Math.min(1, state.distanceM / RUN.escapeM);
    // Grass strip and dirt.
    context.fillStyle = shade('groundTop', p);
    context.fillRect(0, FIELD.groundY, FIELD.width, 16);
    context.fillStyle = shade('ground', p);
    context.fillRect(0, FIELD.groundY + 16, FIELD.width, FIELD.height - FIELD.groundY - 16);

    // The fence rails run the whole field at ground speed.
    context.fillStyle = PALETTE.fence;
    const spacing = 92;
    const start = Math.floor((state.distancePx - 100) / spacing);
    for (let i = start; i < start + 16; i += 1) {
      const x = i * spacing - state.distancePx;
      if (x < -20 || x > FIELD.width + 20) continue;
      const wob = (hash(i * 13) - 0.5) * 6;
      context.fillRect(x + wob, FIELD.groundY - 46, 8, 46);
      // Grass tufts and the odd flower beside each post.
      context.strokeStyle = shade('grass', p);
      context.lineWidth = 2;
      for (let t = -1; t <= 1; t += 1) {
        context.beginPath();
        context.moveTo(x + 14 + t * 5, FIELD.groundY);
        context.lineTo(x + 14 + t * 5 + (t - 0.5) * 4, FIELD.groundY - 12 - hash(i * 7 + t) * 6);
        context.stroke();
      }
      if (hash(i * 17) > 0.72) {
        context.fillStyle = hash(i * 19) > 0.5 ? '#e86a8a' : '#f2f2f2';
        context.beginPath();
        context.arc(x + 26, FIELD.groundY - 10, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.fillStyle = PALETTE.fence;
    context.fillRect(0, FIELD.groundY - 40, FIELD.width, 6);
    context.fillRect(0, FIELD.groundY - 22, FIELD.width, 6);

    // Pebbles in the dirt.
    context.fillStyle = 'rgba(0,0,0,0.18)';
    const pstart = Math.floor((state.distancePx - 100) / 130);
    for (let i = pstart; i < pstart + 12; i += 1) {
      const x = i * 130 + hash(i * 23) * 80 - state.distancePx;
      if (x < -20 || x > FIELD.width + 20) continue;
      context.beginPath();
      context.ellipse(x, FIELD.groundY + 34 + hash(i * 29) * 34, 7, 4, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  // ---------- actors and things ----------

  function drawCorn(c) {
    const bob = Math.sin(c.phase) * 3;
    const cx = c.x + 13;
    const cy = c.y + 13 + bob;
    context.fillStyle = PALETTE.cornHusk;
    context.beginPath();
    context.moveTo(cx - 12, cy + 8);
    context.lineTo(cx - 16, cy + 18);
    context.lineTo(cx - 4, cy + 12);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(cx + 12, cy + 8);
    context.lineTo(cx + 16, cy + 18);
    context.lineTo(cx + 4, cy + 12);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.corn;
    context.beginPath();
    context.ellipse(cx, cy, 10, 14, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#d9a92c';
    context.lineWidth = 1.5;
    for (let r = -1; r <= 1; r += 1) {
      context.beginPath();
      context.moveTo(cx + r * 5, cy - 12);
      context.lineTo(cx + r * 5, cy + 12);
      context.stroke();
    }
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.beginPath();
    context.arc(cx - 4, cy - 6, 2.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawKnifeBlade(x, y, w, h, angle) {
    context.save();
    context.translate(x + w / 2, y + h / 2);
    context.rotate(angle);
    context.fillStyle = PALETTE.handle;
    context.fillRect(-w * 0.12, -h / 2, w * 0.24, h * 0.32);
    context.fillStyle = PALETTE.knife;
    context.beginPath();
    context.moveTo(-w / 2, -h * 0.18);
    context.lineTo(w / 2, -h * 0.18);
    context.lineTo(0, h / 2);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.knifeEdge;
    context.beginPath();
    context.moveTo(-w / 2 + 3, -h * 0.18);
    context.lineTo(0, h / 2 - 4);
    context.lineTo(-w / 2 + 8, -h * 0.18);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawFallingKnife(f, state) {
    // Warning shadow on the ground where it will land.
    const near = Math.max(0, 1 - (FIELD.groundY - 72 - f.y) / 500);
    context.fillStyle = `rgba(60,10,10,${0.12 + near * 0.35})`;
    context.beginPath();
    context.ellipse(f.x, FIELD.groundY + 4, 16 + near * 14, 5 + near * 2, 0, 0, Math.PI * 2);
    context.fill();
    drawKnifeBlade(f.x - 14, f.y, 28, 72, Math.sin(state.elapsed * 6 + f.x) * 0.12);
  }

  function drawObstacle(o, state) {
    if (o.kind === KIND_FENCE) {
      context.fillStyle = '#8a5a33';
      for (let i = 0; i < 4; i += 1) {
        const px = o.x + 4 + i * 9;
        context.beginPath();
        context.moveTo(px, o.y);
        context.lineTo(px + 4, o.y - 8);
        context.lineTo(px + 8, o.y);
        context.lineTo(px + 8, o.y + o.height);
        context.lineTo(px, o.y + o.height);
        context.closePath();
        context.fill();
      }
      context.fillStyle = '#6b4423';
      context.fillRect(o.x, o.y + 16, o.width, 7);
      context.fillRect(o.x, o.y + 40, o.width, 7);
    } else if (o.kind === KIND_HAY) {
      const cx = o.x + o.width / 2;
      const cy = o.y + o.height / 2 + 8;
      context.fillStyle = '#d9a83c';
      context.beginPath();
      context.arc(cx, cy, o.width / 2, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#a87c22';
      context.lineWidth = 2.5;
      for (let r = 8; r < o.width / 2; r += 9) {
        context.beginPath();
        context.arc(cx, cy, r, 0.4, Math.PI * 1.7);
        context.stroke();
      }
      context.strokeStyle = '#e8c85a';
      context.lineWidth = 2;
      for (let s = 0; s < 5; s += 1) {
        const a = o.seed * 6 + s * 1.3;
        context.beginPath();
        context.moveTo(cx + Math.cos(a) * (o.width / 2 - 4), cy + Math.sin(a) * (o.width / 2 - 4));
        context.lineTo(cx + Math.cos(a) * (o.width / 2 + 8), cy + Math.sin(a) * (o.width / 2 + 8));
        context.stroke();
      }
    } else if (o.kind === KIND_OVEN) {
      const flick = Math.sin(state.elapsed * 11 + o.x) * 0.5 + 0.5;
      context.fillStyle = PALETTE.ovenBrick;
      context.fillRect(o.x, o.y, o.width, o.height);
      context.strokeStyle = 'rgba(0,0,0,0.35)';
      context.lineWidth = 2;
      for (let r = 0; r < 5; r += 1) {
        context.beginPath();
        context.moveTo(o.x, o.y + r * 28);
        context.lineTo(o.x + o.width, o.y + r * 28);
        context.stroke();
        const off = (r % 2) * 28;
        for (let c = -1; c < 2; c += 1) {
          context.beginPath();
          context.moveTo(o.x + off + c * 56 + 28, o.y + r * 28);
          context.lineTo(o.x + off + c * 56 + 28, o.y + (r + 1) * 28);
          context.stroke();
        }
      }
      // Chimney with smoke.
      context.fillStyle = '#5a2a20';
      context.fillRect(o.x + o.width - 34, o.y - 34, 24, 36);
      context.fillStyle = `rgba(200,200,200,${0.35 + flick * 0.2})`;
      for (let s = 0; s < 3; s += 1) {
        const sy = o.y - 44 - ((state.elapsed * 26 + s * 22 + o.seed * 40) % 66);
        context.beginPath();
        context.arc(o.x + o.width - 22 + Math.sin(s * 2 + state.elapsed) * 4, sy, 7 + s * 2, 0, Math.PI * 2);
        context.fill();
      }
      // Arched door with fire.
      context.fillStyle = PALETTE.ovenDoor;
      context.beginPath();
      context.moveTo(o.x + 22, o.y + o.height);
      context.lineTo(o.x + 22, o.y + 78);
      context.arc(o.x + o.width / 2, o.y + 78, 34, Math.PI, 0);
      context.lineTo(o.x + o.width - 22, o.y + o.height);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.fire[0];
      context.beginPath();
      context.moveTo(o.x + 34, o.y + o.height);
      context.lineTo(o.x + 44 + flick * 8, o.y + 92);
      context.lineTo(o.x + 56, o.y + o.height);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.fire[1];
      context.beginPath();
      context.moveTo(o.x + 56, o.y + o.height);
      context.lineTo(o.x + 66 - flick * 8, o.y + 96);
      context.lineTo(o.x + 78, o.y + o.height);
      context.closePath();
      context.fill();
      context.fillStyle = '#f3ead8';
      context.font = `700 15px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('HOT!', o.x + o.width / 2, o.y + 22);
    } else if (o.kind === KIND_KNIFE) {
      drawKnifeBlade(o.x - 6, o.y - 6, 30, o.height + 6, 0.28);
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.ellipse(o.x + o.width / 2, FIELD.groundY + 4, 14, 4, 0, 0, Math.PI * 2);
      context.fill();
    } else if (o.kind === KIND_LINE) {
      // A low branch between two posts: duck under it.
      context.fillStyle = '#5a3a22';
      context.fillRect(o.x + 2, FIELD.groundY - 74, 7, 74);
      context.fillRect(o.x + o.width - 9, FIELD.groundY - 74, 7, 74);
      context.strokeStyle = '#4e7d3a';
      context.lineWidth = 7;
      context.beginPath();
      context.moveTo(o.x + 5, FIELD.groundY - 72);
      context.quadraticCurveTo(o.x + o.width / 2, FIELD.groundY - 58, o.x + o.width - 5, FIELD.groundY - 72);
      context.stroke();
      context.fillStyle = '#3f7d3a';
      for (let l = 0; l < 6; l += 1) {
        const lx = o.x + 18 + l * 20 + hash(o.seed * 31 + l) * 8;
        const ly = FIELD.groundY - 76 + hash(o.seed * 17 + l) * 10;
        context.beginPath();
        context.ellipse(lx, ly, 12, 7, (hash(l) - 0.5) * 0.6, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawTurkey(player, state) {
    const cx = player.x + PLAYER.width / 2;
    const feet = player.y;
    const ducking = player.ducking;
    const airborne = !player.grounded;
    const squash = player.squash;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;

    context.save();
    context.translate(cx, feet);
    context.scale(1 - squash * 0.55, 1 + squash);
    const bob = player.grounded && !ducking ? Math.sin(player.runPhase * 2) * 2 : 0;
    context.translate(0, bob);

    const bodyY = ducking ? -20 : -34;
    const bodyRx = ducking ? 34 : 28;
    const bodyRy = ducking ? 16 : 22;

    // Legs (tucked when airborne, running when grounded).
    context.strokeStyle = PALETTE.leg;
    context.lineWidth = 4;
    context.lineCap = 'round';
    if (airborne) {
      context.beginPath();
      context.moveTo(-8, bodyY + 14);
      context.lineTo(-12, -6);
      context.moveTo(8, bodyY + 14);
      context.lineTo(12, -6);
      context.stroke();
    } else if (!ducking) {
      const swing = Math.sin(player.runPhase) * 12;
      const swing2 = Math.sin(player.runPhase + Math.PI) * 12;
      context.beginPath();
      context.moveTo(-8, bodyY + 16);
      context.lineTo(-8 + swing, -2);
      context.moveTo(8, bodyY + 16);
      context.lineTo(8 + swing2, -2);
      context.stroke();
      // Dust puffs on the stride.
      if (Math.abs(Math.sin(player.runPhase)) > 0.96) {
        context.fillStyle = 'rgba(201,177,138,0.5)';
        context.beginPath();
        context.arc(-8 + swing, -4, 5, 0, Math.PI * 2);
        context.fill();
      }
    }

    // Tail fan (fanned wide while running, lowered while ducking).
    const fan = ducking ? 0.35 : 1;
    for (let i = 0; i < 5; i += 1) {
      const a = (-0.9 + i * 0.45) * fan + Math.sin(player.runPhase * 0.8 + i) * 0.04;
      const len = 34 + (i === 2 ? 8 : 0);
      context.save();
      context.translate(-bodyRx + 4, bodyY - 2);
      context.rotate(a + Math.PI / 2 + 0.5);
      context.fillStyle = PALETTE.tail[i];
      context.beginPath();
      context.ellipse(0, -len / 2, 9, len / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    // Body.
    context.fillStyle = PALETTE.turkey;
    context.beginPath();
    context.ellipse(0, bodyY, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(-4, bodyY + 6, bodyRx - 8, bodyRy - 8, 0, 0, Math.PI * 2);
    context.fill();

    // Wing (flaps hard when airborne).
    const wingAngle = airborne ? -0.9 + Math.sin(state.elapsed * 22) * 0.5 : Math.sin(player.runPhase) * 0.12;
    context.save();
    context.translate(2, bodyY - 4);
    context.rotate(wingAngle);
    context.fillStyle = '#7a4526';
    context.beginPath();
    context.ellipse(-6, 0, 16, 9, -0.4, 0, Math.PI * 2);
    context.fill();
    context.restore();

    // Head, beak, wattle, eye.
    const headX = ducking ? 30 : 24;
    const headY = ducking ? bodyY + 2 : bodyY - 24;
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.arc(headX, headY, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(headX + 8, headY - 2);
    context.lineTo(headX + 20, headY + 2);
    context.lineTo(headX + 8, headY + 5);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(headX + 6, headY + 10, 4, 7, 0.3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1c1c1c';
    context.beginPath();
    context.arc(headX + 4, headY - 3, 2.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(headX + 5, headY - 4, 0.9, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawFarmer(state) {
    const player = state.player;
    const gap = state.gap;
    const fx = player.x - gap - 56;
    if (fx < -80) return;
    const feet = FIELD.groundY;
    const phase = state.elapsed * 11;
    const bob = Math.abs(Math.sin(phase)) * 3;

    context.save();
    context.translate(fx + 28, feet - bob);
    // Legs.
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 9;
    context.lineCap = 'round';
    const swing = Math.sin(phase) * 14;
    const swing2 = Math.sin(phase + Math.PI) * 14;
    context.beginPath();
    context.moveTo(-6, -52);
    context.lineTo(-6 + swing, -4);
    context.moveTo(6, -52);
    context.lineTo(6 + swing2, -4);
    context.stroke();
    // Boots.
    context.fillStyle = '#4a2f1d';
    context.fillRect(-6 + swing - 6, -8, 14, 7);
    context.fillRect(6 + swing2 - 6, -8, 14, 7);
    // Overalls.
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(-16, -92, 32, 44);
    context.fillRect(-16, -96, 7, 12);
    context.fillRect(9, -96, 7, 12);
    // Shirt and arms.
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(-17, -108, 34, 20);
    const armSwing = Math.sin(phase) * 10;
    context.strokeStyle = PALETTE.farmerShirt;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(-14, -102);
    context.lineTo(-26, -82 + armSwing);
    context.stroke();
    // Raised arm holding the carving knife.
    context.beginPath();
    context.moveTo(14, -102);
    context.lineTo(26, -128 - armSwing * 0.5);
    context.stroke();
    drawKnifeBlade(26 - 6, -160 - armSwing * 0.5, 12, 34, -0.5);
    // Head.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(2, -122, 14, 0, Math.PI * 2);
    context.fill();
    // Angry brows, eyes, moustache.
    context.strokeStyle = '#3a2415';
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(-4, -128);
    context.lineTo(2, -125);
    context.moveTo(10, -128);
    context.lineTo(4, -125);
    context.stroke();
    context.fillStyle = '#1c1c1c';
    context.beginPath();
    context.arc(-1, -123, 1.8, 0, Math.PI * 2);
    context.arc(7, -123, 1.8, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#5a3a22';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-4, -114);
    context.quadraticCurveTo(3, -110, 10, -114);
    context.stroke();
    // Straw hat.
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(2, -134, 22, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(2, -136, 11, Math.PI, 0);
    context.fill();
    context.restore();
  }

  function drawParticles(state) {
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      context.save();
      context.translate(p.x, p.y);
      context.rotate(p.rot);
      context.globalAlpha = alpha;
      context.fillStyle = p.color;
      if (p.kind === 0) {
        context.beginPath();
        context.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 1) {
        context.beginPath();
        context.moveTo(0, -p.size);
        context.lineTo(p.size * 0.3, 0);
        context.lineTo(0, p.size);
        context.lineTo(-p.size * 0.3, 0);
        context.closePath();
        context.fill();
      } else {
        context.beginPath();
        context.arc(0, 0, p.size, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function drawField(state) {
    drawSky(state);
    drawHills(state);
    drawBarn(state);
    drawGround(state);
    for (let i = 0; i < state.corns.length; i += 1) {
      if (state.corns[i].active) drawCorn(state.corns[i]);
    }
    for (let i = 0; i < state.obstacles.length; i += 1) {
      if (state.obstacles[i].active) drawObstacle(state.obstacles[i], state);
    }
    for (let i = 0; i < state.falls.length; i += 1) {
      if (state.falls[i].active) drawFallingKnife(state.falls[i], state);
    }
    drawFarmer(state);
    drawTurkey(state.player, state);
    drawParticles(state);
  }

  function drawMuteButton(muted) {
    context.fillStyle = 'rgba(24,28,40,0.6)';
    roundRect(MUTE_RECT.x, MUTE_RECT.y, MUTE_RECT.width, MUTE_RECT.height, 8);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(MUTE_RECT.x + 8, MUTE_RECT.y + 14);
    context.lineTo(MUTE_RECT.x + 13, MUTE_RECT.y + 14);
    context.lineTo(MUTE_RECT.x + 18, MUTE_RECT.y + 9);
    context.lineTo(MUTE_RECT.x + 18, MUTE_RECT.y + 27);
    context.lineTo(MUTE_RECT.x + 13, MUTE_RECT.y + 22);
    context.lineTo(MUTE_RECT.x + 8, MUTE_RECT.y + 22);
    context.closePath();
    context.fillStyle = PALETTE.text;
    context.fill();
    if (muted) {
      context.strokeStyle = PALETTE.danger;
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(MUTE_RECT.x + 22, MUTE_RECT.y + 12);
      context.lineTo(MUTE_RECT.x + 30, MUTE_RECT.y + 24);
      context.moveTo(MUTE_RECT.x + 30, MUTE_RECT.y + 12);
      context.lineTo(MUTE_RECT.x + 22, MUTE_RECT.y + 24);
      context.stroke();
    } else {
      context.strokeStyle = PALETTE.text;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(MUTE_RECT.x + 21, MUTE_RECT.y + 18, 5, -0.9, 0.9);
      context.stroke();
      context.beginPath();
      context.arc(MUTE_RECT.x + 21, MUTE_RECT.y + 18, 9, -0.9, 0.9);
      context.stroke();
    }
  }

  function drawHud(state, muted) {
    const p = Math.min(1, state.distanceM / RUN.escapeM);
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 18, 30, PALETTE.text, 'left', true);
    // Distance and the escape progress bar, centred.
    const barW = 300;
    const barX = FIELD.width / 2 - barW / 2;
    text(`${state.distanceM} m`, FIELD.width / 2, 16, 30, PALETTE.text, 'center', true);
    context.fillStyle = 'rgba(24,28,40,0.6)';
    roundRect(barX, 52, barW, 12, 6);
    context.fill();
    context.fillStyle = PALETTE.gold;
    roundRect(barX, 52, Math.max(12, barW * p), 12, 6);
    context.fill();
    text(`ESCAPE AT ${RUN.escapeM} m`, FIELD.width / 2, 68, 14, PALETTE.muted, 'center');
    // Lives: little turkey heads.
    const firstLife = MUTE_RECT.x - 16 - LIVES * (LIFE_SIZE + 8) + 8;
    for (let life = 0; life < LIVES; life += 1) {
      const lx = firstLife + life * (LIFE_SIZE + 8);
      context.fillStyle = life < state.lives ? PALETTE.head : 'rgba(255,255,255,0.25)';
      context.beginPath();
      context.arc(lx + LIFE_SIZE / 2, 32, LIFE_SIZE / 2 - 2, 0, Math.PI * 2);
      context.fill();
      if (life < state.lives) {
        context.fillStyle = PALETTE.wattle;
        context.beginPath();
        context.arc(lx + LIFE_SIZE / 2 + 3, 40, 3, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#1c1c1c';
        context.beginPath();
        context.arc(lx + LIFE_SIZE / 2 + 2, 30, 2, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Farmer closeness meter, under the score.
    const fw = 190;
    text('FARMER', 24, 56, 14, PALETTE.muted, 'left', true);
    context.fillStyle = 'rgba(24,28,40,0.6)';
    roundRect(24, 76, fw, 10, 5);
    context.fill();
    const closeness = 1 - state.gap / 150;
    context.fillStyle = closeness > 0.66 ? PALETTE.danger : closeness > 0.33 ? '#ff9e2c' : '#7dc24a';
    roundRect(24, 76, Math.max(10, fw * closeness), 10, 5);
    context.fill();
    drawMuteButton(muted);
  }

  function drawPanel(title, lines, prompt) {
    const width = 780;
    const lineH = 32;
    const height = 150 + lines.length * lineH + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 3;
    roundRect(x, y, width, height, 18);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 50, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 142 + index * lineH, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 24, PALETTE.gold, 'center', true);
  }

  const TITLE_LINES = [
    'Thanksgiving is coming. The farmer is coming faster.',
    'Jump fences, hay bales and the oven — flap again mid-air.',
    'Duck under the low branches. Dodge the falling carving knives.',
    'Grab corn for points. Reach 1200 m and you are free.',
    'Space / ↑ / click: jump (twice to flap) · ↓: duck · P: pause · M: mute',
    '',
  ];
  const PAUSED_LINES = ['The farmer is catching his breath too.'];
  const OVER_LINES = ['', '', ''];
  const ESCAPED_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = best.distanceM > 0
        ? `Best escape: ${best.distanceM} m · Best score: ${best.score}`
        : '';
      drawPanel('TURKEY RUN', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = `Distance ${state.distanceM} m · Corn ${state.corn}`;
      OVER_LINES[2] = bestLabel(best.score);
      drawPanel('CAUGHT FOR DINNER!', OVER_LINES, 'Press Space or click to run again');
    } else if (screen === SCREEN_ESCAPED) {
      ESCAPED_LINES[0] = finalLabel(state.score);
      ESCAPED_LINES[1] = `You outran the farmer for ${RUN.escapeM} m!`;
      ESCAPED_LINES[2] = bestLabel(best.score);
      drawPanel('YOU ESCAPED!', ESCAPED_LINES, 'Press Space or click to run again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, muteRect: () => ({ ...MUTE_RECT }) };
}
