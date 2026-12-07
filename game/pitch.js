// pitch.js — the valley ground: geometry, stripes, markings and goals.
// Every other module reads the pitch from here, so the field is one source
// of truth and the goals, boxes and touchlines can never drift apart.

export const VIEW = { w: 1280, h: 800 };

export const PITCH = {
  left: 50,
  top: 112,
  right: 1230,
  bottom: 688,
  // Goal mouth: centred vertically, 110 px tall, 26 px deep behind the line.
  mouthHalf: 55,
  goalDepth: 26,
};

export const GOAL_Y = 400;

export function pitchCenterX() {
  return (PITCH.left + PITCH.right) / 2;
}

export function pitchCenterY() {
  return (PITCH.top + PITCH.bottom) / 2;
}

/** True when y is inside the goal mouth opening. */
export function inGoalMouth(y) {
  return Math.abs(y - GOAL_Y) <= PITCH.mouthHalf;
}

/** Clamp a point to the playing field (inside the touchlines). */
export function clampToPitch(x, y) {
  return {
    x: Math.min(Math.max(x, PITCH.left), PITCH.right),
    y: Math.min(Math.max(y, PITCH.top), PITCH.bottom),
  };
}

function stripeGrass(ctx) {
  const { left, top, right, bottom } = PITCH;
  const stripes = 12;
  const w = (right - left) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(left + i * w, top, w + 1, bottom - top);
  }
}

function chalkLine(ctx, path) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  path();
  ctx.stroke();
}

function drawGoals(ctx) {
  const { left, right, top, bottom } = PITCH;
  // Net boxes behind each line, with a simple mesh.
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? left - PITCH.goalDepth : right;
    const x1 = side < 0 ? left : right + PITCH.goalDepth;
    const y0 = GOAL_Y - PITCH.mouthHalf;
    const y1 = GOAL_Y + PITCH.mouthHalf;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let gx = x0; gx <= x1; gx += 6) {
      ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke();
    }
    for (let gy = y0; gy <= y1; gy += 6) {
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side < 0 ? left : right, y0);
    ctx.lineTo(side < 0 ? left : right, y1);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(side < 0 ? left : right, y0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(side < 0 ? left : right, y1, 5, 0, Math.PI * 2); ctx.fill();
  }
  void top; void bottom;
}

export function drawPitch(ctx) {
  const { left, top, right, bottom } = PITCH;
  const cx = pitchCenterX();
  const cy = pitchCenterY();
  const boxDepth = 150;
  const boxHalf = 150;
  const sixDepth = 62;
  const sixHalf = 78;

  stripeGrass(ctx);

  // Touchline border.
  chalkLine(ctx, () => ctx.rect(left, top, right - left, bottom - top));
  // Halfway line and centre circle.
  chalkLine(ctx, () => { ctx.moveTo(cx, top); ctx.lineTo(cx, bottom); });
  chalkLine(ctx, () => ctx.arc(cx, cy, 78, 0, Math.PI * 2));
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();

  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const side of [-1, 1]) {
    const gx = side < 0 ? left : right;
    const dir = side < 0 ? 1 : -1;
    chalkLine(ctx, () => ctx.rect(
      side < 0 ? gx : gx - boxDepth, cy - boxHalf, boxDepth, boxHalf * 2));
    chalkLine(ctx, () => ctx.rect(
      side < 0 ? gx : gx - sixDepth, cy - sixHalf, sixDepth, sixHalf * 2));
    ctx.beginPath(); ctx.arc(gx + dir * 104, cy, 4, 0, Math.PI * 2); ctx.fill();
    chalkLine(ctx, () => ctx.arc(
      gx + dir * 104, cy, 62, side < 0 ? -0.93 : Math.PI - 0.93, side < 0 ? 0.93 : Math.PI + 0.93));
  }

  // Corner arcs.
  for (const [cxp, cyp, a0] of [
    [left, top, 0], [right, top, Math.PI / 2],
    [right, bottom, Math.PI], [left, bottom, -Math.PI / 2],
  ]) {
    chalkLine(ctx, () => ctx.arc(cxp, cyp, 18, a0, a0 + Math.PI / 2));
  }

  drawGoals(ctx);
}
