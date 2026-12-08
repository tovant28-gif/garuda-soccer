// All canvas drawing: pitch, goals, crowd, players, ball, HUD, and the
// four screens. It reads the world state and paints it; it never changes
// it — except for the effects it is handed, which it updates and paints
// (kick dust, goal confetti, floating calls, screen shake).
import {
  BALL, BUTTONS, CENTRE, CELEBRATION_SECONDS, COLOURS, CORNER_RADIUS, FIELD,
  GOAL_AREA_DEPTH, GOAL_AREA_HALF, GOAL_DEPTH, GOAL_HALF, HINT_TEXT, PITCH,
  PENALTY_DEPTH, PENALTY_HALF, PLAYER_RADIUS, STEP, TEAMS,
} from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

// The crowd never moves between visits: one fixed seed lays out every dot
// and every little flag, so the stands look the same every time.
function buildCrowd() {
  const rng = createRandom(20261207);
  const dots = [];
  const flags = [];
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
  // Little supporter flags along both long stands, red and blue alternating.
  for (let i = 0; i < 9; i += 1) {
    const x = 120 + i * 130;
    flags.push({ x, y: 26, colour: i % 2 === 0 ? TEAMS[0].colour : TEAMS[1].colour });
    flags.push({ x: x + 65, y: FIELD.height - 26, colour: i % 2 === 0 ? TEAMS[1].colour : TEAMS[0].colour });
  }
  return { dots, flags };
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

export function createRenderer(canvas, effects) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const crowd = buildCrowd();
  let frame = 0;
  let lastPhase = 'idle';
  let trail = [];

  function drawCrowd(bounce) {
    for (const dot of crowd.dots) {
      const lift = bounce > 0 ? Math.abs(Math.sin(frame * 0.22 + dot.phase)) * 9 * bounce : 0;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - lift, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Flags wave a little when the crowd bounces.
    for (const flag of crowd.flags) {
      const wave = bounce > 0 ? Math.sin(frame * 0.3 + flag.x * 0.05) * 4 * bounce : 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(flag.x, flag.y + 8);
      ctx.lineTo(flag.x, flag.y - 8);
      ctx.stroke();
      ctx.fillStyle = flag.colour;
      ctx.beginPath();
      ctx.moveTo(flag.x, flag.y - 8);
      ctx.lineTo(flag.x + 16, flag.y - 4 + wave);
      ctx.lineTo(flag.x, flag.y);
      ctx.closePath();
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
    // Corner flags: a little pole and a triangle at each corner.
    for (const corner of corners) {
      const poleX = corner.cx;
      const poleY = corner.cy;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(poleX, poleY);
      ctx.lineTo(poleX, poleY - 16);
      ctx.stroke();
      ctx.fillStyle = COLOURS.gold;
      ctx.beginPath();
      ctx.moveTo(poleX, poleY - 16);
      ctx.lineTo(poleX + 12, poleY - 12);
      ctx.lineTo(poleX, poleY - 8);
      ctx.closePath();
      ctx.fill();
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
    const speed = Math.hypot(player.vx, player.vy);
    // A running bob: the faster the player, the more he bounces.
    const bob = speed > 40 ? Math.abs(Math.sin(frame * 0.32 + player.num * 1.3)) * 2.5 : 0;
    const y = player.y - bob;
    // Soft shadow on the grass.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = COLOURS.controlRing;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Keepers wear yellow, outfielders wear their team colour — so the
    // keeper reads at a glance even in a crowded box.
    const isKeeper = player.role === 'keeper';
    ctx.fillStyle = isKeeper ? COLOURS.keeper : TEAMS[player.team].colour;
    ctx.strokeStyle = isKeeper ? COLOURS.keeperDark : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // A small wedge shows which way the player faces; the controlled
    // player's wedge is gold so he is never lost in a crowd.
    const angle = Math.atan2(player.fy, player.fx);
    ctx.fillStyle = isControlled ? COLOURS.controlRing : 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(player.x + Math.cos(angle) * (PLAYER_RADIUS + 7), y + Math.sin(angle) * (PLAYER_RADIUS + 7));
    ctx.lineTo(player.x + Math.cos(angle + 2.5) * (PLAYER_RADIUS - 3), y + Math.sin(angle + 2.5) * (PLAYER_RADIUS - 3));
    ctx.lineTo(player.x + Math.cos(angle - 2.5) * (PLAYER_RADIUS - 3), y + Math.sin(angle - 2.5) * (PLAYER_RADIUS - 3));
    ctx.closePath();
    ctx.fill();
    // Shirt number.
    ctx.fillStyle = isKeeper ? COLOURS.keeperDark : '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), player.x, y + 0.5);
  }

  function drawStamina(player) {
    const w = 48;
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
    // A fading trail while the ball flies: it is what makes a hard shot
    // read as fast instead of just teleporting across the pitch.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (ball.owner === null && speed > 350) {
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(ball.x - last.x, ball.y - last.y) > 14) {
        trail.push({ x: ball.x, y: ball.y - ball.z, life: 1 });
        if (trail.length > 10) trail.shift();
      }
    } else if (trail.length > 0) {
      trail.shift();
    }
    for (let i = 0; i < trail.length; i += 1) {
      const point = trail[i];
      const alpha = (i / trail.length) * 0.35;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3 + (i / trail.length) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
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
    const w = 320;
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
    // Team colour chips so the score reads even before the names do.
    ctx.fillStyle = TEAMS[0].colour;
    roundRect(ctx, x + 14, y + 14, 14, 36, 4);
    ctx.fill();
    ctx.fillStyle = TEAMS[1].colour;
    roundRect(ctx, x + w - 28, y + 14, 14, 36, 4);
    ctx.fill();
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
    ctx.font = `15px ${FONT}`;
    const text = HINT_TEXT;
    const width = ctx.measureText(text).width;
    const x = (FIELD.width - width) / 2 - 12;
    const y = FIELD.height - 30;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, y, width + 24, 24, 12);
    ctx.fill();
    ctx.fillStyle = COLOURS.hint;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, FIELD.width / 2, y + 12);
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

  function drawTeamChips(y) {
    const chipW = 150;
    const chipH = 40;
    const gap = 46;
    const total = chipW * 2 + gap;
    const x0 = (FIELD.width - total) / 2;
    ctx.fillStyle = TEAMS[0].colour;
    roundRect(ctx, x0, y, chipW, chipH, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GARUDA', x0 + chipW / 2, y + chipH / 2 + 1);
    ctx.fillStyle = COLOURS.gold;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('VS', FIELD.width / 2, y + chipH / 2 + 1);
    ctx.fillStyle = TEAMS[1].colour;
    roundRect(ctx, x0 + chipW + gap, y, chipW, chipH, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('KOMODO', x0 + chipW + gap + chipW / 2, y + chipH / 2 + 1);
  }

  function drawTitle(state, best) {
    // A slimmer panel than before: the kickoff formation stays visible
    // around it, so the first frame already reads as a soccer game.
    panel(340, 110, 600, 430);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.title;
    ctx.font = `bold 44px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('Garuda FC vs Komodo FC', FIELD.width / 2, 168);
    drawTeamChips(200);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `20px ${FONT}`;
    const lines = [
      '5-a-side soccer · 3 minutes on the clock.',
      'Move with WASD or arrows. The ring marks the player you control.',
      'Space passes to a teammate, X shoots (hold to charge), Shift sprints.',
      'Sprinting drains stamina — tired players are slower until it recovers.',
      `Best Garuda goals in a match: ${best}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 282 + i * 32));
    ctx.fillStyle = COLOURS.gold;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Press Enter or Space, or click START MATCH', FIELD.width / 2, 478);
    drawButton(BUTTONS.start, '▶  START MATCH');
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam] || TEAMS[0];
    // The banner pops in on the goal, then settles.
    const pop = 1 + 0.22 * Math.max(0, (state.celebrateT - (CELEBRATION_SECONDS - 0.35)) / 0.35);
    ctx.save();
    ctx.translate(FIELD.width / 2, 310);
    ctx.scale(pop, pop);
    ctx.translate(-FIELD.width / 2, -310);
    ctx.fillStyle = COLOURS.panel;
    roundRect(ctx, 400, 235, 480, 150, 18);
    ctx.fill();
    ctx.strokeStyle = team.colour;
    ctx.lineWidth = 4;
    roundRect(ctx, 400, 235, 480, 150, 18);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', FIELD.width / 2, 285);
    ctx.fillStyle = '#ffffff';
    ctx.font = `26px ${FONT}`;
    ctx.fillText(`${team.name} scores!`, FIELD.width / 2, 340);
    ctx.restore();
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
    if (effects) effects.update(STEP);
    // A goal that just happened rains confetti over the scoring end —
    // this also fires for the staged goal screenshot, which never runs
    // the main loop's event handling.
    if (state.phase === 'celebrate' && lastPhase !== 'celebrate' && effects) {
      const team = TEAMS[state.goalTeam] || TEAMS[0];
      const goalX = state.goalTeam === 0 ? PITCH.x + PITCH.width : PITCH.x;
      effects.goalConfetti(goalX, CENTRE.y, team.colour);
      effects.shake(7, 0.5);
    }
    lastPhase = state.phase;

    const shake = effects ? effects.offset() : { x: 0, y: 0 };
    ctx.save();
    ctx.translate(shake.x, shake.y);
    ctx.fillStyle = COLOURS.surround;
    ctx.fillRect(-12, -12, FIELD.width + 24, FIELD.height + 24);
    drawCrowd(state.crowdBounce);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    const controlledPlayer = state.players[state.controlled];
    for (const player of state.players) {
      drawPlayer(player, screen === SCREEN_PLAY && player === controlledPlayer);
    }
    drawBall(state.ball);
    if (effects) effects.draw(ctx);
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
    ctx.restore();
  }

  return { draw };
}
