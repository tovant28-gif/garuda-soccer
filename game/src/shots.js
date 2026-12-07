// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot that
// drives Garuda's controlled player (chase the ball, pass when pressed, shoot
// in range) while the world's own AI runs Komodo, so the frame is what a
// real match looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 60; // the play scene is about a minute into the match
const GOAL_LIMIT_SECONDS = 300; // how long the goal scene hunts for a real goal
const END_LIMIT_SECONDS = 600; // the end scene plays until the final whistle
const CELEBRATE_HOLD_SECONDS = 0.6; // stay inside the celebration for the shot
const PASS_COOLDOWN_STEPS = 36; // 0.6 s between the autopilot's passes under pressure

let autopilotPassCooldown = 0;

/** The autopilot's control for Garuda's controlled player this step. */
function autopilot(state) {
  if (autopilotPassCooldown > 0) autopilotPassCooldown -= 1;
  const control = { mx: 0, my: 0, sprint: false, pass: false, shootHeld: false, shootRelease: false };
  const me = state.players[state.controlled];
  const ball = state.ball;
  const goalX = me.team === 0 ? 1184 : 96; // the goal Garuda attacks / defends against
  const centreY = 360;

  function moveToward(tx, ty, sprint = false) {
    const dx = tx - me.x;
    const dy = ty - me.y;
    const len = Math.hypot(dx, dy);
    if (len > 6) {
      control.mx = dx / len;
      control.my = dy / len;
      control.sprint = sprint && len > 90;
    }
  }

  if (ball.owner === me) {
    const distGoal = Math.hypot(goalX - me.x, centreY - me.y);
    let nearestFoe = null;
    let nearestDist = Infinity;
    for (const other of state.players) {
      if (other.team === me.team) continue;
      const d = Math.hypot(other.x - me.x, other.y - me.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestFoe = other;
      }
    }
    if (distGoal <= 280) {
      control.shootHeld = true;
      if (me.charge >= 0.6) control.shootRelease = true;
      moveToward(goalX, me.y < centreY ? centreY - 40 : centreY + 40);
      return control;
    }
    // Under pressure the autopilot weighs a pass, but only once in a
    // while — without the pause it would ping the ball around forever
    // instead of dribbling into range.
    if (nearestFoe && nearestDist < 55 && autopilotPassCooldown <= 0) {
      autopilotPassCooldown = PASS_COOLDOWN_STEPS;
      control.pass = true;
      return control;
    }
    moveToward(goalX, centreY + (me.y - centreY) * 0.4, true);
    return control;
  }

  if (ball.owner && ball.owner.team === 0) {
    // A teammate has it: push up in support.
    moveToward(me.homeX + 90, me.homeY + (ball.y - centreY) * 0.2);
    return control;
  }

  // Loose ball, or Komodo has it: chase it down.
  moveToward(ball.x, ball.y, true);
  return control;
}

function holdCelebration(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, { mx: 0, my: 0, sprint: false, pass: false, shootHeld: false, shootRelease: false });
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  autopilotPassCooldown = 0;
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }

  world.begin();
  if (name === 'play') {
    const steps = Math.round(PLAY_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      if (world.step(STEP, autopilot(world.state)) & EVENT_FULLTIME) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'goal') {
    const limit = Math.round(GOAL_LIMIT_SECONDS / STEP);
    let scored = false;
    for (let i = 0; i < limit; i += 1) {
      const events = world.step(STEP, autopilot(world.state));
      if (events & EVENT_GOAL) {
        scored = true;
        break;
      }
      if (events & EVENT_FULLTIME) break;
    }
    if (!scored && world.state.phase !== 'celebrate') {
      // No goal came in a long simulated stretch: force one so the scene
      // always exists, scored by Garuda.
      world.forceGoal(0);
    }
    holdCelebration(world, CELEBRATE_HOLD_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // end: play until the clock runs out.
  const limit = Math.round(END_LIMIT_SECONDS / STEP);
  for (let i = 0; i < limit; i += 1) {
    if (world.step(STEP, autopilot(world.state)) & EVENT_FULLTIME) break;
  }
  return { screen: SCREEN_FULLTIME, best: world.state.score[0] };
}
