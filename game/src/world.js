// Rules and state only: players, ball, AI, stamina, goals, clock, event
// flags. No drawing, no browser APIs — Node can import this file directly,
// which is how the logic self-test exercises it.
//
// A step takes one control object for Garuda's controlled player:
//   { mx, my, sprint, pass, shootHeld, shootRelease }
// Every other player is driven by the AI inside this file, using the same
// control shape, so the autopilot in shots.js steers Garuda through it too.
import {
  BALL, BAR_HEIGHT, CELEBRATION_SECONDS, CENTRE, FIELD, FORMATION, GOAL_AREA_HALF, GOAL_DEPTH,
  GOAL_HALF, KEEPER, MATCH_SECONDS, NUMBERS, PITCH, PLAYER_RADIUS, ROLES,
  SHOOT, SPEED, STAMINA, STEP, TACKLE, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_TACKLE = 4;
export const EVENT_PASS = 8;
export const EVENT_SHOT = 16;
export const EVENT_KICK = 32;
export const EVENT_SAVE = 64;
export const EVENT_BAR = 128;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Goal-line x for the goal `team` defends, and the x it attacks.
function defendedLine(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.width;
}
function attackedLine(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}
function goalCentre(team) {
  return { x: attackedLine(team), y: CENTRE.y };
}

function makePlayer(team, index) {
  return {
    team,
    role: ROLES[index],
    num: NUMBERS[index],
    x: 0, y: 0, vx: 0, vy: 0,
    fx: TEAMS[team].attack, fy: 0, // facing direction
    homeX: 0, homeY: 0,
    stamina: STAMINA.max,
    tired: false,
    tackleTimer: 0,
    passTimer: 0, // cooldown between AI pass decisions while under pressure
    charge: 0,
    charging: false,
    aiShootAt: 0,
    holdTimer: 0, // keeper holds a caught ball this long before clearing
    diveT: 0,
    diveTargetY: null, // the height this dive committed to; null when not diving
  };
}

export function createWorld(rng) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) players.push(makePlayer(team, i));
  }

  const state = {
    time: MATCH_SECONDS,
    score: [0, 0],
    phase: 'idle', // idle | live | celebrate | fulltime
    celebrateT: 0,
    goalTeam: -1,
    kickoffTeam: 0,
    players,
    ball: { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, target: null, lockout: 0 },
    controlled: 4, // index into team 0's five players
    switchTimer: 0,
    charge: 0,
    stats: { shots: [0, 0], passes: [0, 0], tackles: [0, 0] },
    crowdBounce: 0,
  };

  function teamPlayers(team) {
    return players.filter((p) => p.team === team);
  }

  function formationSpot(team, index) {
    const spot = FORMATION[index];
    const x = PITCH.x + spot.dx;
    const y = CENTRE.y + spot.dy;
    // The team attacking left mirrors its spots across the centre spot.
    return TEAMS[team].attack === 1 ? { x, y } : { x: PITCH.x + PITCH.width - (x - PITCH.x), y };
  }

  function placeKickoff(kickoffTeam) {
    for (let team = 0; team < 2; team += 1) {
      for (let i = 0; i < 5; i += 1) {
        const player = players[team * 5 + i];
        const spot = formationSpot(team, i);
        player.x = spot.x;
        player.y = spot.y;
        player.homeX = spot.x;
        player.homeY = spot.y;
        player.vx = 0;
        player.vy = 0;
        player.fx = TEAMS[team].attack;
        player.fy = 0;
        player.stamina = STAMINA.max;
        player.tired = false;
        player.charge = 0;
        player.charging = false;
        player.diveT = 0;
        player.diveTargetY = null;
        player.passTimer = 0;
        player.holdTimer = 0;
      }
    }
    const forward = players[kickoffTeam * 5 + 4];
    state.ball.x = CENTRE.x;
    state.ball.y = CENTRE.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = forward;
    state.ball.target = null;
    state.ball.lockout = 0.2;
    state.controlled = kickoffTeam === 0 ? 4 : nearestToBall(0);
    state.switchTimer = 0;
    state.charge = 0;
  }

  function nearestToBall(team) {
    const squad = teamPlayers(team);
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < squad.length; i += 1) {
      const d = distance(squad[i].x, squad[i].y, state.ball.x, state.ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  function reset() {
    state.time = MATCH_SECONDS;
    state.score = [0, 0];
    state.phase = 'idle';
    state.celebrateT = 0;
    state.goalTeam = -1;
    state.kickoffTeam = 0;
    state.stats = { shots: [0, 0], passes: [0, 0], tackles: [0, 0] };
    state.crowdBounce = 0;
    placeKickoff(0);
  }

  function begin() {
    if (state.phase === 'idle') state.phase = 'live';
  }

  // A goal without playing it out: the screenshot scenes use this as a
  // fallback so the goal frame always exists.
  function forceGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.phase = 'celebrate';
    state.celebrateT = CELEBRATION_SECONDS;
    state.crowdBounce = 1;
    const line = attackedLine(team);
    state.ball.x = line + (team === 0 ? -12 : 12);
    state.ball.y = CENTRE.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = null;
    state.ball.target = null;
  }

  function goalScored(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.phase = 'celebrate';
    state.celebrateT = CELEBRATION_SECONDS;
    state.crowdBounce = 1;
    return EVENT_GOAL;
  }

  // --- passing -------------------------------------------------------------
  function bestReceiver(passer) {
    const squad = teamPlayers(passer.team);
    const facing = { x: passer.fx, y: passer.fy };
    let best = null;
    let bestScore = -Infinity;
    for (const mate of squad) {
      if (mate === passer) continue;
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const dist = Math.hypot(dx, dy);
      if (dist > BALL.passMaxRange) continue;
      const align = (dx * facing.x + dy * facing.y) / (dist || 1);
      // Prefer a teammate ahead of the play, in the direction faced, not too far.
      const forward = (mate.x - passer.x) * TEAMS[passer.team].attack;
      // ...and one with room around him: a pass into space beats a pass into a crowd.
      let nearestFoeDist = Infinity;
      for (const foe of players) {
        if (foe.team === passer.team) continue;
        nearestFoeDist = Math.min(nearestFoeDist, distance(mate.x, mate.y, foe.x, foe.y));
      }
      const space = Math.min(nearestFoeDist, 220) / 220;
      const score = align * 2 + forward / 400 - dist / BALL.passMaxRange + space * 0.8;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    // The best available teammate always gets the pass — even a backwards
    // ball to the midfielder beats standing still under pressure.
    return best;
  }

  function releasePass(passer) {
    const receiver = bestReceiver(passer);
    if (!receiver) return 0;
    const leadX = receiver.x + receiver.vx * BALL.passLead;
    const leadY = receiver.y + receiver.vy * BALL.passLead;
    const dx = leadX - state.ball.x;
    const dy = leadY - state.ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = clamp(dist * 1.4, BALL.passMinSpeed, BALL.passSpeed);
    state.ball.owner = null;
    state.ball.target = receiver;
    state.ball.vx = (dx / dist) * speed;
    state.ball.vy = (dy / dist) * speed;
    state.ball.vz = 0;
    state.ball.lockout = BALL.trapLockout;
    state.stats.passes[passer.team] += 1;
    return EVENT_PASS | EVENT_KICK;
  }

  // --- shooting -------------------------------------------------------------
  function shootAtGoal(shooter, charge) {
    const goal = goalCentre(shooter.team);
    const keeper = players[(1 - shooter.team) * 5];
    // Aim at the far post from where the keeper stands, with a little error:
    // a well-placed shot beats him, a sloppy one drifts back toward him.
    const aimY = keeper.y > CENTRE.y ? CENTRE.y - 58 : CENTRE.y + 58;
    const noisyAimY = aimY + (rng.next() - 0.5) * 36;
    const dx = goal.x - state.ball.x;
    const dy = noisyAimY - state.ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = BALL.shotBase + BALL.shotCharge * charge;
    state.ball.owner = null;
    state.ball.target = null;
    state.ball.vx = (dx / dist) * speed;
    state.ball.vy = (dy / dist) * speed;
    state.ball.vz = BALL.liftBase + BALL.liftCharge * charge;
    state.ball.lockout = BALL.trapLockout;
    state.stats.shots[shooter.team] += 1;
    shooter.charge = 0;
    shooter.charging = false;
    return EVENT_SHOT | EVENT_KICK;
  }

  // --- one player's movement, stamina and actions for this step ------------
  function applyControl(player, control, dt) {
    const isCarrier = state.ball.owner === player;
    const moving = control.mx !== 0 || control.my !== 0;
    const wantSprint = control.sprint && moving && !player.tired && player.stamina > 0;
    if (player.passTimer > 0) player.passTimer -= dt;

    // Stamina: sprinting drains, standing still recovers fastest.
    if (wantSprint) {
      player.stamina = Math.max(0, player.stamina - STAMINA.drain * dt);
      if (player.stamina <= 0) player.tired = true;
    } else {
      const rate = moving ? STAMINA.recover : STAMINA.recoverIdle;
      player.stamina = Math.min(STAMINA.max, player.stamina + rate * dt);
    }
    if (player.stamina < STAMINA.tiredBelow) player.tired = true;
    if (player.tired && player.stamina >= STAMINA.tiredUntil) player.tired = false;

    let speed = player.role === 'keeper' ? SPEED.keeper : SPEED.base;
    if (wantSprint) speed *= SPEED.sprint;
    if (isCarrier) speed *= SPEED.carrier;
    if (player.charging) speed *= SPEED.charging;
    if (player.tired) speed *= SPEED.tired;
    if (player.diveT > 0) speed = SPEED.keeperDive;

    const desiredVx = control.mx * speed;
    const desiredVy = control.my * speed;
    const blend = Math.min(1, dt * 12);
    player.vx += (desiredVx - player.vx) * blend;
    player.vy += (desiredVy - player.vy) * blend;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = clamp(player.x, PITCH.x, PITCH.x + PITCH.width);
    player.y = clamp(player.y, PITCH.y, PITCH.y + PITCH.height);

    if (moving) {
      player.fx = control.mx;
      player.fy = control.my;
    } else if (state.ball.owner !== player) {
      // Idle players watch the ball.
      const dx = state.ball.x - player.x;
      const dy = state.ball.y - player.y;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        player.fx = dx / len;
        player.fy = dy / len;
      }
    }

    let events = 0;
    if (isCarrier) {
      if (control.pass) events |= releasePass(player);
      const goal = goalCentre(player.team);
      const distGoal = distance(player.x, player.y, goal.x, goal.y);
      if (control.shootHeld && distGoal <= SHOOT.range) {
        player.charging = true;
        player.charge = Math.min(1, player.charge + dt / SHOOT.fullCharge);
      } else if (player.charging && !control.shootHeld) {
        // Released the button (or drifted out of range): shoot with what was charged.
        events |= shootAtGoal(player, player.charge);
      } else if (!control.shootHeld) {
        player.charging = false;
        player.charge = 0;
      }
      if (control.shootRelease && player.charge > 0) {
        events |= shootAtGoal(player, player.charge);
      }
    } else {
      player.charging = false;
      player.charge = 0;
    }
    return events;
  }

  // --- AI: one control object per player ------------------------------------
  function aiControl(player) {
    const control = { mx: 0, my: 0, sprint: false, pass: false, shootHeld: false, shootRelease: false };
    const ball = state.ball;
    const myGoal = defendedLine(player.team);
    const oppGoal = goalCentre(player.team);
    const weOwn = ball.owner && ball.owner.team === player.team;
    const theyOwn = ball.owner && ball.owner.team !== player.team;
    const squad = teamPlayers(player.team);
    const carrier = ball.owner;

    function moveToward(tx, ty, sprint = false) {
      const dx = tx - player.x;
      const dy = ty - player.y;
      const len = Math.hypot(dx, dy);
      if (len > 6) {
        control.mx = dx / len;
        control.my = dy / len;
        control.sprint = sprint && len > 90;
      }
    }

    if (player.role === 'keeper') {
      if (ball.owner === player) {
        // Caught it: hold briefly, then clear upfield to a teammate.
        player.holdTimer -= STEP;
        if (player.holdTimer <= 0) control.pass = true;
        return control;
      }
      // A shot is flying at my goal: dive at the line, toward a guessed
      // height the keeper commits to. He always gets there in time — the
      // question is whether he guessed right. A straight shot is easy to
      // read, so he is almost always on it; a ball bending for the corner
      // leaves him guessing, and a wrong guess is a goal. The guess is
      // fixed when the dive starts — he cannot correct it mid-flight.
      const line = defendedLine(player.team);
      const flyingAtMe = ball.owner === null && ball.z >= 0
        && ((player.team === 0 && ball.vx < -350) || (player.team === 1 && ball.vx > 350))
        && Math.abs(ball.x - line) < 300;
      if (flyingAtMe) {
        if (player.diveTargetY === null) {
          const timeToLine = Math.abs((line - ball.x) / (ball.vx || 1));
          const predicted = clamp(ball.y + ball.vy * timeToLine, CENTRE.y - GOAL_HALF - 10, CENTRE.y + GOAL_HALF + 10);
          // Guessing error grows with how far the shot is from the centre:
          // the ball's path crosses the keeper's line, so a save needs his
          // guess within his 30 px reach of the ball's height at the line.
          const cornerRatio = Math.abs(predicted - CENTRE.y) / GOAL_HALF;
          player.diveTargetY = predicted + (rng.next() - 0.5) * 2 * (8 + 38 * cornerRatio);
        }
        moveToward(line + (player.team === 0 ? KEEPER.lineOffset : -KEEPER.lineOffset), player.diveTargetY);
        player.diveT = 0.25;
        return control;
      }
      player.diveTargetY = null;
      player.diveT = Math.max(0, player.diveT - STEP);
      if (ball.owner === null && distance(player.x, player.y, ball.x, ball.y) < 150) {
        moveToward(ball.x, ball.y); // loose ball near my goal: come and claim it
        return control;
      }
      // A carrier bearing down on my goal pulls me off my line: coming out
      // narrows the angle and gives me a chance against point-blank shots.
      if (theyOwn && Math.abs(carrier.x - myGoal) < KEEPER.rushDist) {
        const outX = myGoal + (player.team === 0 ? KEEPER.rushOut : -KEEPER.rushOut);
        const guardY = clamp(carrier.y, CENTRE.y - GOAL_HALF, CENTRE.y + GOAL_HALF);
        moveToward(outX, guardY);
        return control;
      }
      // Otherwise hold the line, tracking the ball's height.
      const trackY = clamp(CENTRE.y + (ball.y - CENTRE.y) * 0.35, CENTRE.y - KEEPER.trackClamp, CENTRE.y + KEEPER.trackClamp);
      moveToward(myGoal + (player.team === 0 ? KEEPER.lineOffset : -KEEPER.lineOffset), trackY);
      return control;
    }

    if (player.charging) {
      // Once a shot is being charged, commit to it: dropping the button the
      // moment a defender closes in used to spray weak shots at the keeper.
      // Finish the run, release at the planned power, and let the keeper earn it.
      control.shootHeld = true;
      if (player.charge >= player.aiShootAt) control.shootRelease = true;
      moveToward(oppGoal.x, player.y < CENTRE.y ? CENTRE.y - 40 : CENTRE.y + 40);
      return control;
    }

    if (ball.owner === player) {
      // I have it: drive at their goal, pass when pressed, shoot in range.
      const distGoal = distance(player.x, player.y, oppGoal.x, oppGoal.y);
      const nearestFoe = nearestOpponent(player);
      const pressed = nearestFoe && distance(player.x, player.y, nearestFoe.x, nearestFoe.y) < 60;
      if (distGoal <= SHOOT.range * 0.92 && !pressed) {
        if (player.charge === 0) player.aiShootAt = 0.55 + rng.next() * 0.2;
        control.shootHeld = true;
        moveToward(oppGoal.x, player.y < CENTRE.y ? CENTRE.y - 40 : CENTRE.y + 40);
        return control;
      }
      if (pressed && player.passTimer <= 0) {
        // Under pressure the carrier weighs a pass, but only once in a
        // while: without the pause he would ping the ball around forever
        // instead of dribbling or shooting. Keep the ball moving, though:
        // a side that holds it under pressure loses it.
        player.passTimer = 0.5;
        if (rng.next() < 0.65) {
          control.pass = true;
          return control;
        }
      }
      moveToward(oppGoal.x, CENTRE.y + (player.y - CENTRE.y) * 0.4, true);
      return control;
    }

    if (weOwn) {
      // Support: shape the attack by role instead of drifting home.
      // The forward crashes the box, the midfielder pushes up to the edge
      // of it, and the far-side defender overlaps — so a pass always has
      // somewhere dangerous to go, and the carrier is never alone.
      const attack = TEAMS[player.team].attack;
      const boxX = attackedLine(player.team) - attack * 250;
      const edgeX = attackedLine(player.team) - attack * 380;
      if (player.role === 'forward') {
        moveToward(boxX, CENTRE.y + (ball.y - CENTRE.y) * 0.45);
      } else if (player.role === 'midfielder') {
        moveToward(edgeX, CENTRE.y + (ball.y - CENTRE.y) * 0.25);
      } else if (player.role === 'defender') {
        const farSide = (player.homeY > CENTRE.y) === (ball.y > CENTRE.y) ? 0 : 1;
        const push = farSide ? 70 : 20;
        moveToward(player.homeX + attack * push, player.homeY + (ball.y - CENTRE.y) * 0.15);
      } else {
        moveToward(player.homeX, player.homeY);
      }
      return control;
    }

    if (theyOwn) {
      // Press the carrier with the nearest outfielder; the rest hold shape.
      // One presser, not two: the controlled player is the second presser,
      // so two AI pressers would leave the other side outnumbered three
      // to one whenever the human (or the autopilot) also chases the ball.
      const rank = squad
        .filter((p) => p.role !== 'keeper')
        .map((p) => ({ p, d: distance(p.x, p.y, carrier.x, carrier.y) }))
        .sort((a, b) => a.d - b.d);
      const pressing = rank.slice(0, 1).some((entry) => entry.p === player);
      if (pressing) {
        moveToward(carrier.x + carrier.vx * 0.35, carrier.y + carrier.vy * 0.35, true);
      } else {
        moveToward(player.homeX, player.homeY + (ball.y - CENTRE.y) * 0.2);
      }
      return control;
    }

    // Loose ball: the nearest outfielder chases it, the rest hold shape.
    const chaser = squad
      .filter((p) => p.role !== 'keeper')
      .map((p) => ({ p, d: distance(p.x, p.y, ball.x, ball.y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (chaser && chaser.p === player) moveToward(ball.x, ball.y, true);
    else moveToward(player.homeX, player.homeY);
    return control;
  }

  function nearestOpponent(player) {
    let best = null;
    let bestDist = Infinity;
    for (const other of players) {
      if (other.team === player.team) continue;
      const d = distance(player.x, player.y, other.x, other.y);
      if (d < bestDist) {
        bestDist = d;
        best = other;
      }
    }
    return best;
  }

  // Keeper save: a shot reaching the keeper is stopped. Very hard shots
  // are parried loose about half the time instead of caught. Called before
  // the goal-line check, so a keeper standing on the ball's path gets his
  // chance on the same step the ball would cross the line.
  function keeperSave(team) {
    const ball = state.ball;
    if (ball.owner !== null || ball.lockout > 0) return 0;
    const keeper = players[team * 5];
    const towardGoal = (team === 0 && ball.vx < 0) || (team === 1 && ball.vx > 0);
    if (!towardGoal) return 0;
    const line = defendedLine(team);
    if (Math.abs(ball.x - line) > 80) return 0;
    if (distance(keeper.x, keeper.y, ball.x, ball.y) >= KEEPER.saveRadius) return 0;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (ballSpeed > KEEPER.hardSpeed && rng.next() < KEEPER.parryChance) {
      // Parried loose: the ball spills sideways into play.
      ball.vx = -ball.vx * 0.35;
      ball.vy = (rng.next() - 0.5) * 500;
      ball.vz = 80;
      ball.lockout = BALL.trapLockout;
      return EVENT_SAVE;
    }
    ball.owner = keeper;
    ball.target = null;
    ball.z = 0;
    ball.vz = 0;
    keeper.holdTimer = 0.35;
    return EVENT_SAVE;
  }

  // --- ball physics, walls, goals, traps ------------------------------------
  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + owner.fx * 16;
      ball.y = owner.y + owner.fy * 16;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return 0;
    }
    if (ball.lockout > 0) ball.lockout -= dt;

    ball.vx *= Math.max(0, 1 - BALL.drag * dt);
    ball.vy *= Math.max(0, 1 - BALL.drag * dt);
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const next = Math.max(0, speed - BALL.friction * dt);
      ball.vx *= next / speed;
      ball.vy *= next / speed;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.vz -= BALL.gravity * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }

    let events = 0;
    events |= keeperSave(0);
    events |= keeperSave(1);
    if (state.ball.owner) return events;
    // Goal lines: through a mouth below the bar is a goal; above the bar
    // the ball clatters off the crossbar; anywhere else it bounces.
    if (ball.x < PITCH.x) {
      if (Math.abs(ball.y - CENTRE.y) < GOAL_HALF) {
        if (ball.z >= BAR_HEIGHT) {
          ball.x = PITCH.x;
          ball.vx = Math.abs(ball.vx) * BALL.bounce;
          events |= EVENT_BAR;
        } else {
          return goalScored(1); // Komodo attacks the left goal
        }
      } else {
        ball.x = PITCH.x;
        ball.vx = Math.abs(ball.vx) * BALL.bounce;
      }
    } else if (ball.x > PITCH.x + PITCH.width) {
      if (Math.abs(ball.y - CENTRE.y) < GOAL_HALF) {
        if (ball.z >= BAR_HEIGHT) {
          ball.x = PITCH.x + PITCH.width;
          ball.vx = -Math.abs(ball.vx) * BALL.bounce;
          events |= EVENT_BAR;
        } else {
          return goalScored(0); // Garuda attacks the right goal
        }
      } else {
        ball.x = PITCH.x + PITCH.width;
        ball.vx = -Math.abs(ball.vx) * BALL.bounce;
      }
    }
    if (ball.y < PITCH.y) {
      ball.y = PITCH.y;
      ball.vy = Math.abs(ball.vy) * BALL.bounce;
    } else if (ball.y > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height;
      ball.vy = -Math.abs(ball.vy) * BALL.bounce;
    }

    // Traps: the intended receiver, anyone on a slow loose ball, and a
    // keeper claiming a ball near his goal.
    if (ball.lockout <= 0 && ball.z < 25) {
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      if (ball.target) {
        const receiver = ball.target;
        if (distance(receiver.x, receiver.y, ball.x, ball.y) < BALL.trapRadius) {
          ball.owner = receiver;
          ball.target = null;
          if (receiver.role === 'keeper') receiver.holdTimer = 0.35;
          return events;
        }
      }
      for (const player of players) {
        const d = distance(player.x, player.y, ball.x, ball.y);
        const isKeeperClaim = player.role === 'keeper' && d < BALL.trapRadius + 6;
        const isInterception = ball.target && player.team !== ball.target.team
          && d < BALL.interceptRadius;
        if ((ballSpeed < 380 && d < BALL.trapRadius) || isKeeperClaim || isInterception) {
          // An opponent standing on the pass lane intercepts it.
          ball.owner = player;
          ball.target = null;
          if (player.role === 'keeper') player.holdTimer = 0.35;
          return events;
        }
      }
    }

    return events;
  }

  // --- tackles ---------------------------------------------------------------
  function stepTackles(dt) {
    const carrier = state.ball.owner;
    if (!carrier) return 0;
    let events = 0;
    for (const player of players) {
      if (player.team === carrier.team) continue;
      const d = distance(player.x, player.y, carrier.x, carrier.y);
      if (d > TACKLE.range) continue;
      player.tackleTimer -= dt;
      if (player.tackleTimer > 0) continue;
      player.tackleTimer = TACKLE.interval;
      if (rng.next() < TACKLE.success) {
        // Won it: the ball spills loose in a random direction.
        const angle = rng.next() * Math.PI * 2;
        state.ball.owner = null;
        state.ball.target = null;
        state.ball.vx = Math.cos(angle) * 190;
        state.ball.vy = Math.sin(angle) * 190;
        state.ball.vz = 0;
        state.ball.lockout = BALL.trapLockout;
        state.stats.tackles[player.team] += 1;
        events |= EVENT_TACKLE;
        break;
      }
    }
    return events;
  }

  // --- control switching ------------------------------------------------------
  function updateControlled(dt) {
    state.switchTimer -= dt;
    const ball = state.ball;
    if (ball.owner && ball.owner.team === 0) {
      state.controlled = players.indexOf(ball.owner);
      return;
    }
    if (state.switchTimer > 0) return;
    const nearest = nearestToBall(0);
    if (nearest !== state.controlled) {
      state.controlled = nearest;
      state.switchTimer = 0.25;
    }
  }

  // --- the step ----------------------------------------------------------------
  function step(dt, control) {
    if (state.phase === 'idle' || state.phase === 'fulltime') return 0;
    if (state.crowdBounce > 0) state.crowdBounce = Math.max(0, state.crowdBounce - dt / 1.6);

    if (state.phase === 'celebrate') {
      state.celebrateT -= dt;
      if (state.celebrateT <= 0) {
        // The conceding team kicks off again.
        const conceding = 1 - state.goalTeam;
        state.kickoffTeam = conceding;
        placeKickoff(conceding);
        state.phase = 'live';
      }
      return 0;
    }

    // Live play: the clock only runs while the ball is live.
    state.time -= dt;
    if (state.time <= 0) {
      state.time = 0;
      state.phase = 'fulltime';
      return EVENT_FULLTIME;
    }

    updateControlled(dt);
    let events = 0;
    const safeControl = control || { mx: 0, my: 0, sprint: false, pass: false, shootHeld: false, shootRelease: false };
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      const isControlled = player.team === 0 && i === state.controlled;
      const ctl = isControlled ? safeControl : aiControl(player);
      events |= applyControl(player, ctl, dt);
    }
    if (state.ball.owner) {
      // Keep the controlled player's charge bar in sync for the HUD.
      const controlledPlayer = players[state.controlled];
      state.charge = controlledPlayer ? controlledPlayer.charge : 0;
    }
    events |= stepTackles(dt);
    events |= stepBall(dt);
    return events;
  }

  reset();

  return {
    state,
    reset,
    begin,
    step,
    forceGoal,
    goalCentre,
    defendedLine,
    attackedLine,
  };
}

// Re-exported for the test harness and shots.js.
export { CENTRE, STEP };
