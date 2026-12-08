// Every tuning number, pitch geometry, colour and team definition for
// Garuda FC vs Komodo FC. The simulation reads only this file (plus the RNG),
// so a balance tweak never touches the rules themselves.

export const STEP = 1 / 60;
export const MATCH_SECONDS = 180;
export const CELEBRATION_SECONDS = 2.8;

// Logical playfield: the canvas is always drawn at this size and scaled.
export const FIELD = { width: 1280, height: 720 };

// The pitch sits inside a dark surround filled with crowd dots.
export const PITCH = { x: 96, y: 76, width: 1088, height: 568 };
export const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
export const GOAL_HALF = 78; // half the height of a goal mouth
export const GOAL_DEPTH = 30;
export const PENALTY_DEPTH = 150;
export const PENALTY_HALF = 170; // half the height of a penalty box
export const GOAL_AREA_DEPTH = 70;
export const GOAL_AREA_HALF = 100;
export const CENTRE_RADIUS = 80;
export const CORNER_RADIUS = 18;
// A shot whose lift is at or above this height when it reaches the line
// clatters the crossbar instead of scoring.
export const BAR_HEIGHT = 90;

export const COLOURS = {
  surround: '#0a2417',
  stripeA: '#2f9e4f',
  stripeB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  crowd: ['#f4d35e', '#ee964b', '#e4572e', '#17c3b2', '#f7f7f7', '#ff6b9d', '#8ac926', '#a06cd5', '#f2a541', '#4cc9f0'],
  ball: '#f8fafc',
  ballSpot: '#1e293b',
  keeper: '#facc15', // keepers wear yellow so they read at a glance
  keeperDark: '#854d0e',
  controlRing: '#ffd60a',
  staminaBg: 'rgba(0,0,0,0.55)',
  staminaFill: '#4ade80',
  staminaLow: '#f87171',
  chargeFill: '#facc15',
  panel: 'rgba(6,32,20,0.88)',
  panelEdge: '#2f9e4f',
  hint: 'rgba(255,255,255,0.75)',
  title: '#ffffff',
  gold: '#ffd60a',
};

export const TEAMS = [
  {
    name: 'Garuda FC',
    short: 'GAR',
    colour: '#d7263d',
    dark: '#8f1220',
    attack: 1, // attacks the right-hand goal
  },
  {
    name: 'Komodo FC',
    short: 'KOM',
    colour: '#2563eb',
    dark: '#12275e',
    attack: -1, // attacks the left-hand goal
  },
];

export const ROLES = ['keeper', 'defender', 'defender', 'midfielder', 'forward'];
export const NUMBERS = [1, 2, 3, 4, 5];

// Kickoff spots for the team attacking right, as offsets from the pitch's
// left edge (x) and from the pitch centre line (y). The other team mirrors
// them across the centre spot.
export const FORMATION = [
  { dx: 36, dy: 0 }, // keeper, close to his own goal
  { dx: 250, dy: -140 }, // left defender
  { dx: 250, dy: 140 }, // right defender
  { dx: 400, dy: 0 }, // midfielder
  { dx: 520, dy: 0 }, // forward, just behind the centre spot
];

export const SPEED = {
  base: 205,
  sprint: 1.45,
  carrier: 0.94,
  charging: 0.55,
  tired: 0.82,
  keeper: 235,
  keeperDive: 430,
};

export const STAMINA = {
  max: 100,
  drain: 24, // per second while sprinting
  recover: 14, // per second while moving
  recoverIdle: 20, // per second while standing still
  tiredBelow: 25, // under this the player is tired...
  tiredUntil: 45, // ...until stamina climbs back to this
};

export const BALL = {
  radius: 10,
  passSpeed: 560,
  passMinSpeed: 380,
  passLead: 0.5, // seconds of the receiver's run to aim ahead by: passes lead into space
  passMaxRange: 560,
  shotBase: 640,
  shotCharge: 460, // extra speed at full charge
  liftBase: 100,
  liftCharge: 190, // extra lift at full charge: charged shots stay under the bar from range
  gravity: 520, // pulls a lifted ball back to the grass
  friction: 240, // rolling deceleration, px/s^2, while the ball is on the grass
  drag: 0.12, // proportional drag, per second
  bounce: 0.55, // how much speed survives a wall bounce
  trapLockout: 0.12, // seconds after a kick during which nobody traps it
  trapRadius: 26,
  interceptRadius: 24,
};

export const SHOOT = {
  range: 280, // shots only charge within this distance of the goal
  fullCharge: 1.0, // seconds of holding to reach full power: long enough to be tackled mid-charge
};

export const TACKLE = {
  range: 24,
  interval: 0.4, // seconds between attempts while in range
  success: 0.45, // dribbling past a defender is possible, not a coin flip every step
};

export const KEEPER = {
  saveRadius: 30, // how close the keeper must get to a shot to stop it
  parryChance: 0.45, // very hard shots are parried loose this often
  hardSpeed: 950, // above this a shot counts as very hard
  lineOffset: 26, // how far off his goal line the keeper stands
  trackClamp: 58, // how far along the line he tracks the ball
  rushDist: 150, // an opponent carrier this close to my goal pulls me off my line
  rushOut: 40, // how far off the line I come to cut the angle down
};

export const PLAYER_RADIUS = 16; // big enough to read the shirt number at a glance
export const CONTROL_SWITCH_DELAY = 0.25; // seconds before control may switch again

// Buttons drawn by the renderer; main.js tests clicks against these rects.
export const BUTTONS = {
  start: { x: 490, y: 598, width: 300, height: 58 },
  again: { x: 490, y: 598, width: 300, height: 58 },
};

export const BEST_KEY = 'garuda-soccer-best-goals';
export const HINT_TEXT = 'WASD / arrows move · Space pass · X shoot (hold to charge) · Shift sprint · P pause · M mute';
