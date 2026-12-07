// input.js — keyboard and mouse, the two ways to play.
// WASD/arrows move, Shift sprints, Space/X passes, C shoots; a mouse click
// passes toward the click (or shoots when it lands near the far goal).

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(), // edge-triggered: consumed once per keydown
    click: null, // {x, y} in canvas coordinates, consumed once
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    Space: 'pass', KeyX: 'pass',
    KeyC: 'shoot',
    KeyR: 'restart',
  };

  window.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (!action) return;
    e.preventDefault();
    if (!e.repeat) input.pressed.add(action);
    input.keys.add(action);
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) input.keys.delete(action);
  });
  // Losing the window must not leave a key stuck down.
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.pressed.clear();
  });

  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    input.click = { x, y };
  });

  return input;
}

/** Held movement direction, normalised, or null when no key is down. */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('left')) x -= 1;
  if (input.keys.has('right')) x += 1;
  if (input.keys.has('up')) y -= 1;
  if (input.keys.has('down')) y += 1;
  if (x === 0 && y === 0) return null;
  const d = Math.hypot(x, y);
  return { x: x / d, y: y / d };
}

/** True once per key press; callers consume it so it never double-fires. */
export function wasPressed(input, action) {
  if (!input.pressed.has(action)) return false;
  input.pressed.delete(action);
  return true;
}

export function takeClick(input) {
  const click = input.click;
  input.click = null;
  return click;
}
