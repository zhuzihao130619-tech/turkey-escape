// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  x: 230,
  width: 62,
  /** The collision box is narrower than the drawing: a forgiving hitbox, as in most runners. */
  hitWidth: 48,
  height: 66,
  duckHeight: 36,
  gravity: 2100,
  jumpV: 920,
  flapV: 620,
  invulnerable: 2.0,
};

/** Scroll speed, the escape goal and the farmer's leash. */
export const RUN = {
  baseSpeed: 280,
  maxSpeed: 500,
  rampPerSec: 3.0,
  escapeM: 1200,
  pxPerM: 12,
};

export const LIVES = 3;

export const FARMER = {
  startGap: 140,
  maxGap: 170,
  recoverPerSec: 8,
  obstacleGain: 30,
  knifeGain: 35,
  cornGain: -2,
};

/** Obstacle sizes (heights above the ground). The oven is the tall one: a single jump
 *  (apex ~154px) only just clears it, a jump plus a mid-air flap clears it comfortably. */
export const OBSTACLE = {
  fence: { width: 36, height: 62 },
  hay: { width: 66, height: 88 },
  oven: { width: 100, height: 136 },
  knife: { width: 18, height: 72 },
  // The low branch: its collision box is the branch itself, 52-72px above the ground,
  // so a ducking turkey (36px tall) slips under it while a standing one (66px) is caught.
  line: { width: 150, height: 20, top: 72 },
};

export const KNIFE_FALL = {
  speed: 950,
  interval: 3.4,
  intervalJitter: 1.5,
  targetChance: 0.15,
  stuckSeconds: 1.6,
};

export const CORN = {
  size: 26,
  points: 10,
  interval: 1.7,
  intervalJitter: 1.1,
};

export const CLEAR_POINTS = 5;

/** Named stages of the 1200 m run: shown on the HUD progress bar and announced
 *  with a banner when the turkey enters a new one. Presentation only — the farm
 *  scenery does not change per stage. */
export const STAGES = [
  { at: 0, name: 'FARMYARD' },
  { at: 400, name: 'BARN' },
  { at: 800, name: 'KITCHEN' },
];

/** Close-call bonus: dodging a ground obstacle by a whisker (vertical clearance
 *  at its closest pass at most this many pixels) is worth these points, once. */
export const CLOSE_CALL_POINTS = 50;
export const CLOSE_CALL_GAP = 60;

/** Corn combo: consecutive corn pickups without taking a hit raise the multiplier
 *  (each corn is worth 10 x combo); a hit resets it to x1. */
export const COMBO_MAX = 5;

/** The golden feather: a rare pickup that grants this many seconds of
 *  invincibility. At most one spawns per run (a small chance per corn arc). */
export const FEATHER = { chance: 0.12, seconds: 3 };

/** How far apart, in pixels, one ground obstacle is from the next. */
export const SPAWN = { minGap: 520, gapJitter: 360 };

/** How many things can exist at once; the pools are allocated once, at boot. */
export const POOL = { obstacles: 24, corns: 40, falls: 8, particles: 120 };

export const PALETTE = {
  backdrop: '#1c2436',
  // Sky gradient stops, morning -> noon -> dusk (the run goes morning to dusk).
  sky: [
    { top: '#79c6f2', mid: '#bfe6fb', low: '#ffe9b8' },
    { top: '#3f9fe0', mid: '#a8d8f8', low: '#fff3c4' },
    { top: '#35245e', mid: '#c65b7c', low: '#ff9e5e' },
  ],
  sun: ['#fff3a0', '#ffd94d', '#ff8c42'],
  cloud: 'rgba(255,255,255,0.85)',
  hillFar: ['#8fbf7a', '#7fb06e', '#6b4a7a'],
  hillNear: ['#6da355', '#5d9248', '#4e3560'],
  tree: ['#3f7d3a', '#35702f', '#33254e'],
  barn: '#b23a2e',
  barnTrim: '#f3ead8',
  fence: '#7a5230',
  grass: ['#5da24a', '#54963f', '#3d5a34'],
  ground: ['#8a5a33', '#7d4f2c', '#4a2f22'],
  groundTop: ['#6da355', '#5d9248', '#3d4a2e'],
  turkey: '#8a5230',
  turkeyDark: '#6b3f24',
  tail: ['#a0522d', '#d2691e', '#e8a33c', '#c96a3b', '#f0b45a'],
  head: '#e8e4da',
  beak: '#e8912d',
  wattle: '#e5534b',
  leg: '#e8912d',
  farmerHat: '#d9b64a',
  farmerShirt: '#c0392b',
  farmerOveralls: '#2e5fa3',
  farmerSkin: '#e8b98a',
  ovenBrick: '#7a3b2e',
  ovenDoor: '#2b1a12',
  fire: ['#ff9e2c', '#ff6b1a', '#ffd94d'],
  knife: '#d7dce4',
  knifeEdge: '#f4f6f9',
  handle: '#5a3a22',
  corn: '#f2c94c',
  cornHusk: '#4e9b3a',
  panel: 'rgba(24, 28, 40, 0.88)',
  panelBorder: '#f2c94c',
  panelInner: 'rgba(244, 241, 230, 0.35)',
  chip: 'rgba(24, 28, 40, 0.62)',
  chipBorder: 'rgba(242, 201, 76, 0.55)',
  cream: '#fff3d6',
  pumpkin: '#e07b2e',
  pumpkinDark: '#b85c1a',
  leaf: ['#e07b2e', '#d94f3d', '#e8a33c'],
  silo: '#b8bcc4',
  siloDark: '#8f959e',
  titleGold: '#f2c94c',
  titleOrange: '#e07b2e',
  escapeGreen: '#7dc24a',
  text: '#f4f1e6',
  muted: '#c9c2ae',
  danger: '#ff5a4e',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score and distance are kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';
