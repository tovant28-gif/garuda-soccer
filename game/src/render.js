// All canvas drawing: pitch, goals, crowd, players, ball, HUD, and the
// four screens. It reads the world state and paints it; it never changes it.
import {
  BALL, BUTTONS, CENTRE, COLOURS, CORNER_RADIUS, FIELD, GOAL_AREA_DEPTH,
  GOAL_AREA_HALF, GOAL_DEPTH, GOAL_HALF, HINT_TEXT, PITCH, PENALTY_DEPTH,
  PENALTY_HALF, PLAYER_RADIUS, TEAMS,
} from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

// The crowd never moves between visits: one fixed seed lays out every dot.
function buildCrowd() {
  const rng = createRandom(20261207);
  const dots = [];
  const palette = COLOURS.crowd;
  function band(x0, x1, y0, y1, count) {
    for (let i = 0; i < count; i += 1) {
      dots.push({
        x: rng.range(x0, x1),
        y: rng.range(y0, y1),
        r: rng.range(2.2, 4.2),
        colour: palette[Math.floor(rng.next() * palette.length)],
        phase: rng.next() * Math.PI * 2,
      });
    }
  }
  band(8, FIELD.width - 8, 8, PITCH.y - 12, 260); // top stand
  band(8, FIELD.width - 8, PITCH.y + PITCH.height + 12, FIELD.height - 8, 260); // bottom stand
  band(8, PITCH.x - 10, PITCH.y, PITCH.y + PITCH.height, 130); // left stand
  band(PITCH.x + PITCH.width + 10, FIELD.width - 8, PITCH.y, PITCH.y + PITCH.height, 130); // right stand
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const crowd = buildCrowd();
  let frame = 0;

  function drawCrowd(bounce) {
    for (const dot of crowd) {
      const lift = bounce > 0 ? Math.abs(Math.sin(frame * 0.22 + dot.phase)) * 9 * bounce : 0;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - lift, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const stripes = 8;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? COLOURS.stripeA : COLOURS.stripeB;
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    ctx.strokeStyle = COLOURS.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(CENTRE.x, PITCH.y);
    ctx.lineTo(CENTRE.x, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLOURS.line;
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty and goal areas, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const edge = left ? PITCH.x : PITCH.x + PITCH.width;
      const dir = left ? 1 : -1;
      ctx.strokeRect(
        left ? edge : edge - PENALTY_DEPTH, CENTRE.y - PENALTY_HALF,
        PENALTY_DEPTH, PENALTY_HALF * 2,
      );
      ctx.strokeRect(
        left ? edge : edge - GOAL_AREA_DEPTH, CENTRE.y - GOAL_AREA_HALF,
        GOAL_AREA_DEPTH, GOAL_AREA_HALF * 2,
      );
      ctx.beginPath();
      ctx.arc(edge + dir * (PENALTY_DEPTH - 42), CENTRE.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs, one per corner, swept across the inside quadrant.
    const corners = [
      { cx: PITCH.x, cy: PITCH.y, a0: 0, a1: Math.PI / 2 }, // top left
      { cx: PITCH.x + PITCH.width, cy: PITCH.y, a0: Math.PI / 2, a1: Math.PI }, // top right
      { cx: PITCH.x, cy: PITCH.y + PITCH.height, a0: Math.PI * 1.5, a1: Math.PI * 2 }, // bottom left
      { cx: PITCH.x + PITCH.width, cy: PITCH.y + PITCH.height, a0: Math.PI, a1: Math.PI * 1.5 }, // bottom right
    ];
    for (const corner of corners) {
      ctx.beginPath();
      ctx.arc(corner.cx, corner.cy, CORNER_RADIUS, corner.a0, corner.a1);
      ctx.stroke();
    }
  }

  function drawGoal(side) {
    // side 0 is the left goal, side 1 the right goal.
    const left = side === 0;
    const edge = left ? PITCH.x : PITCH.x + PITCH.width;
    const x0 = left ? edge - GOAL_DEPTH : edge;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, CENTRE.y - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, CENTRE.y - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (let gx = x0 + 6; gx < x0 + GOAL_DEPTH; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, CENTRE.y - GOAL_HALF);
      ctx.lineTo(gx, CENTRE.y + GOAL_HALF);
      ctx.stroke();
    }
    for (let gy = CENTRE.y - GOAL_HALF + 8; gy < CENTRE.y + GOAL_HALF; gy += 8) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + GOAL_DEPTH, gy);
      ctx.stroke();
    }
  }

  function drawPlayer(player, isControlled) {
    // Soft shadow on the grass.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = COLOURS.controlRing;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = TEAMS[player.team].colour;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x + player.fx * (PLAYER_RADIUS - 2), player.y + player.fy * (PLAYER_RADIUS - 2));
    ctx.lineTo(player.x + player.fx * (PLAYER_RADIUS + 6), player.y + player.fy * (PLAYER_RADIUS + 6));
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), player.x, player.y + 0.5);
  }

  function drawStamina(player) {
    const w = 44;
    const h = 6;
    const x = player.x - w / 2;
    const y = player.y + PLAYER_RADIUS + 8;
    ctx.fillStyle = COLOURS.staminaBg;
    roundRect(ctx, x - 1, y - 1, w + 2, h + 2, 3);
    ctx.fill();
    const ratio = player.stamina / 100;
    ctx.fillStyle = player.stamina < 25 ? COLOURS.staminaLow : COLOURS.staminaFill;
    if (ratio > 0) {
      roundRect(ctx, x, y, w * ratio, h, 2);
      ctx.fill();
    }
  }

  function drawCharge(player) {
    if (!player.charging || player.charge <= 0) return;
    const w = 52;
    const h = 8;
    const x = player.x - w / 2;
    const y = player.y - PLAYER_RADIUS - 18;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - 1, y - 1, w + 2, h + 2, 4);
    ctx.fill();
    ctx.fillStyle = COLOURS.chargeFill;
    roundRect(ctx, x, y, w * player.charge, h, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('POWER', player.x, y - 3);
  }

  function drawBall(ball) {
    // The shadow stays on the grass; the ball itself rises with its lift.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, BALL.radius, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    const lift = ball.z;
    const radius = BALL.radius + lift * 0.035;
    const cy = ball.y - lift;
    ctx.fillStyle = COLOURS.ball;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ball.x, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLOURS.ballSpot;
    ctx.beginPath();
    ctx.arc(ball.x, cy, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - radius * 0.5, cy - radius * 0.4, radius * 0.16, 0, Math.PI * 2);
    ctx.arc(ball.x + radius * 0.5, cy + radius * 0.35, radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const w = 300;
    const h = 64;
    const x = (FIELD.width - w) / 2;
    const y = 6;
    ctx.fillStyle = COLOURS.panel;
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 12);
    ctx.stroke();
    ctx.fillStyle = COLOURS.title;
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `${TEAMS[0].short} ${state.score[0]} - ${state.score[1]} ${TEAMS[1].short}`,
      FIELD.width / 2, y + 22,
    );
    ctx.fillStyle = COLOURS.gold;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(formatClock(state.time), FIELD.width / 2, y + 48);
  }

  function drawHint() {
    ctx.fillStyle = COLOURS.hint;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(HINT_TEXT, FIELD.width / 2, FIELD.height - 6);
  }

  function drawButton(rect, label) {
    ctx.fillStyle = '#16a34a';
    roundRect(ctx, rect.x, rect.y, rect.width, rect.height, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    roundRect(ctx, rect.x, rect.y, rect.width, rect.height, 12);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.width / 2, rect.y + rect.height / 2 + 1);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = COLOURS.panel;
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 18);
    ctx.stroke();
  }

  function drawTitle(state, best) {
    panel(290, 130, 700, 440);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.title;
    ctx.font = `bold 46px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('Garuda FC vs Komodo FC', FIELD.width / 2, 185);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `20px ${FONT}`;
    const lines = [
      '5-a-side soccer — Garuda FC (red) vs Komodo FC (blue).',
      'Move with WASD or arrows. The ring marks the player you control.',
      'Space passes to a teammate, X shoots (hold to charge), Shift sprints.',
      'Sprinting drains stamina — tired players are slower until it recovers.',
      'First to the final whistle wins. Three minutes on the clock.',
      `Best Garuda goals in a match: ${best}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 250 + i * 32));
    ctx.fillStyle = COLOURS.gold;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Press Enter or Space, or click START MATCH', FIELD.width / 2, 520);
    drawButton(BUTTONS.start, '▶  START MATCH');
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam] || TEAMS[0];
    panel(400, 235, 480, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', FIELD.width / 2, 285);
    ctx.fillStyle = '#ffffff';
    ctx.font = `26px ${FONT}`;
    ctx.fillText(`${team.name} scores!`, FIELD.width / 2, 340);
  }

  function drawPaused() {
    panel(440, 250, 400, 170);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.title;
    ctx.font = `bold 44px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', FIELD.width / 2, 300);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press P or Esc to resume', FIELD.width / 2, 360);
  }

  function drawFullTime(state, best) {
    panel(320, 130, 640, 440);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.title;
    ctx.font = `bold 48px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('FULL TIME', FIELD.width / 2, 185);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `24px ${FONT}`;
    const gar = state.score[0];
    const kom = state.score[1];
    ctx.fillText(`Garuda FC ${gar} — ${kom} Komodo FC`, FIELD.width / 2, 250);
    const result = gar > kom ? 'Garuda FC win!' : gar < kom ? 'Komodo FC win!' : "It's a draw!";
    ctx.fillText(result, FIELD.width / 2, 288);
    const s = state.stats;
    ctx.fillText(
      `Shots ${s.shots[0]}–${s.shots[1]}  ·  Passes ${s.passes[0]}–${s.passes[1]}  ·  Tackles ${s.tackles[0]}–${s.tackles[1]}`,
      FIELD.width / 2, 330,
    );
    ctx.fillText(`Best Garuda goals in a match: ${best}`, FIELD.width / 2, 380);
    ctx.fillStyle = COLOURS.gold;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Press Enter or click PLAY AGAIN', FIELD.width / 2, 440);
    drawButton(BUTTONS.again, '↻  PLAY AGAIN');
  }

  function draw(state, screen, extras = {}) {
    frame += 1;
    const best = extras.best ?? 0;
    ctx.fillStyle = COLOURS.surround;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawCrowd(state.crowdBounce);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    const controlledPlayer = state.players[state.controlled];
    for (const player of state.players) {
      drawPlayer(player, screen === SCREEN_PLAY && player === controlledPlayer);
    }
    drawBall(state.ball);
    if (screen === SCREEN_PLAY && controlledPlayer) {
      drawStamina(controlledPlayer);
      drawCharge(controlledPlayer);
    }
    if (screen !== SCREEN_TITLE) drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHint();
    if (state.phase === 'celebrate' && screen === SCREEN_PLAY) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_FULLTIME) drawFullTime(state, best);
  }

  return { draw };
}
