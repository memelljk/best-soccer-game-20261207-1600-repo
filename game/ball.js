// ball.js — the ball: ground physics, loft, bounce, goal detection.
// The ball lives in 3D (x, y, z): shots rise, the shadow stays on the grass,
// and a goal only counts while the ball is under the crossbar.

import { GOAL_Y, PITCH, inGoalMouth } from './pitch.js';

export const CROSSBAR_Z = 46;
const GRAVITY = 620; // px/s^2, pulls a lofted ball back to the grass
const GROUND_FRICTION = 1.0; // per second, rolling on grass
const AIR_DRAG = 0.12;
const WALL_BOUNCE = 0.55;

export function makeBall() {
  return {
    x: 640, y: GOAL_Y, z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null, // the player dribbling it, or null while it travels
    receiver: null, // the teammate a pass is meant for
    spin: 0,
  };
}

/**
 * Step the ball one frame. Returns 'ember' when the Gulls' goal (right) is
 * scored on, 'harbor' when the Foxes' goal (left) is scored on, else null.
 */
export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribbled: the carrier places the ball, so it never integrates here.
    ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    return null;
  }
  const drag = ball.z > 0 ? AIR_DRAG : GROUND_FRICTION;
  const keep = Math.max(0, 1 - drag * dt);
  ball.vx *= keep;
  ball.vy *= keep;
  // The intended receiver cushions the pass as it arrives, so a driven
  // ball does not roll straight past them.
  if (ball.receiver) {
    const rd = Math.hypot(ball.receiver.x - ball.x, ball.receiver.y - ball.y);
    if (rd < 120) {
      const cushion = Math.max(0, 1 - 3.5 * dt);
      ball.vx *= cushion;
      ball.vy *= cushion;
    }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z <= 0) {
    // The ball is on the grass: never let it sink under it.
    ball.z = 0;
    if (ball.vz < 0) {
      ball.vz = -ball.vz * 0.35; // small bounce, then it settles
      if (Math.abs(ball.vz) < 40) ball.vz = 0;
    }
  } else {
    ball.vz -= GRAVITY * dt;
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  // Goal mouths: the ball crosses the line inside the mouth and under the bar.
  if (ball.x < PITCH.left - 2 && inGoalMouth(ball.y) && ball.z < CROSSBAR_Z) return 'harbor';
  if (ball.x > PITCH.right + 2 && inGoalMouth(ball.y) && ball.z < CROSSBAR_Z) return 'ember';
  // Touchlines and the goal line outside the mouth: bounce back in.
  // Behind the line, the ball may travel the depth of the net before the
  // netting stops it (a shot over the bar lands in the net, not on the line).
  if (ball.x < PITCH.left - PITCH.goalDepth) { ball.x = PITCH.left - PITCH.goalDepth; ball.vx = -ball.vx * WALL_BOUNCE; }
  if (ball.x > PITCH.right + PITCH.goalDepth) { ball.x = PITCH.right + PITCH.goalDepth; ball.vx = -ball.vx * WALL_BOUNCE; }
  if (ball.y < PITCH.top) { ball.y = PITCH.top; ball.vy = -ball.vy * WALL_BOUNCE; }
  if (ball.y > PITCH.bottom) { ball.y = PITCH.bottom; ball.vy = -ball.vy * WALL_BOUNCE; }
  return null;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/** Kick the ball toward (tx, ty) at speed, with optional loft. */
export function kickBall(ball, tx, ty, speed, loft) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = loft || 0;
}

export function drawBall(ctx, ball) {
  const speed = ballSpeed(ball);
  // Shadow stays on the grass and shrinks as the ball climbs.
  const shadowScale = Math.max(0.45, 1 - ball.z / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, 11 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Motion streak while the ball flies fast, so it still reads at speed.
  if (speed > 380 && ball.z < 120) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - ball.z - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x, ball.y - ball.z);
    ctx.stroke();
  }
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ball.x, by, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1c1c1c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Patches rotate with the roll, so the spin is visible.
  ctx.fillStyle = '#1c1c1c';
  const a = ball.spin;
  for (let i = 0; i < 3; i++) {
    const pa = a + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(pa) * 5, by + Math.sin(pa) * 5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
