// Keyboard plus mouse, mapped to logical pitch coordinates. The world reads
// only the plain object this returns; the DOM stays in here.
//
// Action bits (edges, consumed by takeActions):
//   ACTION_CONFIRM — Enter, Space (when not passing) or a click: start / play again
//   ACTION_PAUSE   — P or Escape
//   ACTION_MUTE    — M
//   ACTION_PASS    — Space while the ball is live
//   ACTION_SHOOT   — X released, or the left mouse button released
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_PASS = 8;
export const ACTION_SHOOT = 16;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const clicks = [];
  let mouse = { x: FIELD.width / 2, y: FIELD.height / 2, held: false };
  let shootWasHeld = false;

  function logical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const point = logical(event);
    mouse = { x: point.x, y: point.y, held: mouse.held };
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const point = logical(event);
    mouse = { x: point.x, y: point.y, held: true };
    clicks.push(point);
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse = { x: mouse.x, y: mouse.y, held: false };
  });

  // The movement direction right now, normalised, from WASD or the arrows.
  function direction() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const delta = MOVE_KEYS[code];
      if (delta) {
        x += delta[0];
        y += delta[1];
      }
    }
    const length = Math.hypot(x, y);
    return length > 0 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
  }

  function sprinting() {
    return held.has('ShiftLeft') || held.has('ShiftRight');
  }

  function shootHeld() {
    return held.has('KeyX') || mouse.held;
  }

  // Edge-triggered actions since the last call; also reports whether the
  // shoot button is currently held, for the charge bar.
  function takeActions() {
    let actions = 0;
    if (pressed.has('Enter') || pressed.has('NumpadEnter')) actions |= ACTION_CONFIRM;
    if (pressed.has('KeyP') || pressed.has('Escape')) actions |= ACTION_PAUSE;
    if (pressed.has('KeyM')) actions |= ACTION_MUTE;
    if (pressed.has('Space')) actions |= ACTION_PASS | ACTION_CONFIRM;
    if (pressed.has('KeyX') || clicks.length > 0) actions |= ACTION_CONFIRM;
    const shooting = shootHeld();
    if (shootWasHeld && !shooting) actions |= ACTION_SHOOT;
    shootWasHeld = shooting;
    pressed.clear();
    return actions;
  }

  function takeClicks() {
    return clicks.splice(0, clicks.length);
  }

  return { direction, sprinting, shootHeld, takeActions, takeClicks, mouse: () => mouse };
}
