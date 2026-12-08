// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full time.
//
// ?shot=start|play|goal|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady so a
// screenshot tool knows the frame is settled.
import { BEST_KEY, BUTTONS, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BAR, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_PASS,
  EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE, createWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createEffects } from './effects.js';
import {
  SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const effects = createEffects(createRandom(seed + 7));
const renderer = createRenderer(canvas, effects);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: scene.best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes, the goals and the final whistle.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.begin();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(true);
    announce('Kickoff. Garuda FC versus Komodo FC. Three minutes on the clock.');
  }

  function endGame() {
    screen = SCREEN_FULLTIME;
    if (world.state.score[0] > best) {
      best = world.state.score[0];
      saveBest(best);
    }
    const s = world.state.score;
    announce(`Full time. Garuda FC ${s[0]}, Komodo FC ${s[1]}. Best Garuda goals ${best}.`);
  }

  function inside(rect, point) {
    return point.x >= rect.x && point.x <= rect.x + rect.width
      && point.y >= rect.y && point.y <= rect.y + rect.height;
  }

  function handleActions(actions, clicks) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      const clickedStart = clicks.some((point) => inside(BUTTONS.start, point));
      if ((actions & ACTION_CONFIRM) || clickedStart) startGame();
      return;
    }
    if (screen === SCREEN_FULLTIME) {
      const clickedAgain = clicks.some((point) => inside(BUTTONS.again, point));
      if ((actions & ACTION_CONFIRM) || clickedAgain) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // Playing.
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  }

  function playSounds(events) {
    if (events & EVENT_GOAL) {
      audio.cheer();
      const scorer = world.state.goalTeam === 0 ? 'Garuda FC' : 'Komodo FC';
      const s = world.state.score;
      announce(`Goal! ${scorer} scores. Garuda ${s[0]}, Komodo ${s[1]}.`);
    }
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      endGame();
    }
    if (events & EVENT_SHOT) audio.kick();
    else if (events & EVENT_KICK) audio.kick();
    else if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.tackle();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_BAR) audio.bar();
    // The same events drive the feel layer: dust where the boot met the
    // ball, a sparkle and a shout when the keeper gets there, a groan
    // for the woodwork. (Goal confetti and the shake come from the
    // renderer, which sees the celebration start.)
    const ball = world.state.ball;
    const speed = Math.hypot(ball.vx, ball.vy) || 1;
    if (events & (EVENT_SHOT | EVENT_KICK)) {
      effects.kickDust(ball.x, ball.y, ball.vx / speed, ball.vy / speed);
    }
    if (events & EVENT_SAVE) {
      effects.saveSparkle(ball.x, ball.y);
      effects.floatText(ball.x, ball.y - 44, 'SAVED!', '#fde047');
    }
    if (events & EVENT_BAR) {
      effects.floatText(ball.x, ball.y - 44, 'OFF THE BAR!', '#ffffff');
    }
  }

  function step(actions) {
    const control = {
      mx: input.direction().x,
      my: input.direction().y,
      sprint: input.sprinting(),
      pass: Boolean(actions & ACTION_PASS),
      shootHeld: input.shootHeld(),
      shootRelease: Boolean(actions & ACTION_SHOOT),
    };
    const events = world.step(STEP, control);
    playSounds(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are read once per frame and shared: handleActions spends the
    // screen keys, step spends the play keys, and neither eats the other's.
    const actions = input.takeActions();
    const clicks = input.takeClicks();
    handleActions(actions, clicks);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { best });
  }

  // Leaving the tab pauses a running game rather than letting the clock
  // run down unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Garuda FC versus Komodo FC. Press Enter or Space, or click, to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
