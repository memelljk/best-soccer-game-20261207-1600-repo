// players.js — the two teams: formations, stamina, pressing AI, tackles.
// Ember Foxes (orange) attack right and are the human's team; Harbor Gulls
// (teal) attack left. One job per function, so the dossier outline reads
// like a team sheet.

import { GOAL_Y, PITCH, clampToPitch } from './pitch.js';

export const TEAMS = {
  ember: {
    key: 'ember', name: 'EMBER FOXES', short: 'EMBER',
    shirt: '#ff7a1a', trim: '#7a2d00', socks: '#ffb066',
    attackDir: 1, goalX: PITCH.left, targetX: PITCH.right,
  },
  harbor: {
    key: 'harbor', name: 'HARBOR GULLS', short: 'HARBOR',
    shirt: '#0fb5a6', trim: '#043d38', socks: '#7fe3d8',
    attackDir: -1, goalX: PITCH.right, targetX: PITCH.left,
  },
};

const BASE_SPEED = 205;
const SPRINT_SPEED = 305;
const TIRED_SPEED = 150;
const SPRINT_DRAIN = 24; // stamina per second while sprinting
const STAMINA_REGEN = 11;
const TACKLE_RANGE = 17;
const TACKLE_COOLDOWN = 1.2;

// Home spots, as fractions of the pitch, from each team's own goal.
// GK, two defenders, two forwards — a 5-a-side shape that reads at a glance.
const SHAPE = [
  { role: 'GK', num: 1, fx: 0.045, fy: 0.5 },
  { role: 'DF', num: 4, fx: 0.30, fy: 0.28 },
  { role: 'DF', num: 5, fx: 0.30, fy: 0.72 },
  { role: 'FW', num: 9, fx: 0.55, fy: 0.32 },
  { role: 'FW', num: 11, fx: 0.55, fy: 0.68 },
];

export function makeTeams() {
  const players = [];
  for (const teamKey of ['ember', 'harbor']) {
    const team = TEAMS[teamKey];
    for (const spot of SHAPE) {
      const homeX = team.attackDir === 1
        ? PITCH.left + spot.fx * (PITCH.right - PITCH.left)
        : PITCH.right - spot.fx * (PITCH.right - PITCH.left);
      const homeY = PITCH.top + spot.fy * (PITCH.bottom - PITCH.top);
      players.push({
        id: `${teamKey}-${spot.num}`,
        team: teamKey,
        role: spot.role,
        num: spot.num,
        x: homeX, y: homeY,
        homeX, homeY,
        vx: 0, vy: 0, faceX: team.attackDir, faceY: 0,
        stamina: 100,
        sprinting: false,
        tackleCd: 0,
        trapCd: 0,
      });
    }
  }
  return players;
}

export function teamOf(players, teamKey) {
  return players.filter((p) => p.team === teamKey);
}

export function goalkeeperOf(players, teamKey) {
  return players.find((p) => p.team === teamKey && p.role === 'GK');
}

export function nearestPlayer(players, x, y, teamKey) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (teamKey && p.team !== teamKey) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/** Speed a player can run at right now: sprinting costs stamina, tired legs crawl. */
export function playerSpeed(p, wantSprint) {
  p.sprinting = wantSprint && p.stamina > 8;
  if (p.sprinting) return SPRINT_SPEED;
  if (p.stamina < 20) return TIRED_SPEED;
  return BASE_SPEED;
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx = 0; p.vy = 0; return; }
  const step = Math.min(d, speed * dt);
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.faceX = dx / d;
  p.faceY = dy / d;
}

function spendStamina(p, dt) {
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  else p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
  if (p.tackleCd > 0) p.tackleCd -= dt;
  if (p.trapCd > 0) p.trapCd -= dt;
}

/**
 * Where a player should stand when their team does not have the ball and they
 * are not the one pressing: their home spot, shifted toward the ball so the
 * whole shape slides as a unit instead of chasing it.
 */
export function supportSpot(p, ball) {
  const shiftX = (ball.x - 640) * 0.22;
  const shiftY = (ball.y - GOAL_Y) * 0.18;
  // Forwards hold high up the pitch even without the ball, so the first pass
  // after winning it can go long to them instead of sideways to a defender.
  const high = p.role === 'FW' ? TEAMS[p.team].attackDir * 130 : 0;
  return {
    x: p.homeX + shiftX + high,
    y: p.homeY + shiftY,
  };
}

/**
 * Off-the-ball AI for one team. `hasBall` is the team key with possession (or
 * null for a loose ball). The pressers hunt the carrier; the keeper shadows
 * the ball on his line; everyone else holds the shifted shape, and a forward
 * makes a run upfield when a teammate has the ball.
 */
export function updateTeamAI(players, teamKey, ball, hasBall, dt, controlledId) {
  const mine = teamOf(players, teamKey);
  const foeKey = teamKey === 'ember' ? 'harbor' : 'ember';
  const foeHasBall = hasBall === foeKey;
  const weHaveBall = hasBall === teamKey;
  const carrier = ball.owner;
  const pressers = [...mine]
    .filter((p) => p.role !== 'GK' && p.id !== controlledId)
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  // Three pressers when the ball is in our defensive third, two elsewhere:
  // the box gets crowded exactly where a goal is on the line.
  const ownThird = teamKey === 'ember' ? ball.x < 480 : ball.x > 800;
  const pressCount = foeHasBall || !hasBall ? (ownThird ? 3 : 2) : 0;

  for (const p of mine) {
    if (p.id === controlledId) { spendStamina(p, dt); continue; }
    let tx = p.homeX;
    let ty = p.homeY;
    let speed = BASE_SPEED;
    if (p.role === 'GK') {
      // Keeper stays on his line, shuffling with the ball's height up the pitch.
      const gx = p.homeX;
      const gy = GOAL_Y + (ball.y - GOAL_Y) * 0.85;
      const comeOut = Math.abs(ball.x - gx) < 260 ? 48 : 0;
      tx = gx + (teamKey === 'ember' ? comeOut : -comeOut);
      ty = gy;
      speed = BASE_SPEED * 1.05;
    } else if (!hasBall) {
      // Loose ball: the two nearest outfielders chase — and the intended
      // receiver of a pass always chases their own ball, so passes connect
      // instead of rolling away from a teammate who holds their shape.
      const chasing = pressers[0] === p || pressers[1] === p
        || (ball.receiver && ball.receiver.id === p.id);
      if (chasing) { tx = ball.x; ty = ball.y; speed = SPRINT_SPEED * 0.92; }
      else { const s = supportSpot(p, ball); tx = s.x; ty = s.y; }
    } else if (weHaveBall) {
      if (carrier && carrier.team === teamKey && p.role === 'FW' && p !== carrier) {
        // A forward makes a run beyond the carrier, into space upfield.
        const dir = TEAMS[teamKey].attackDir;
        tx = p.homeX + dir * 260;
        ty = p.homeY + (ball.y > GOAL_Y ? -60 : 60) * (p.num === 9 ? 1 : -1);
        speed = BASE_SPEED * 1.15;
      } else if (carrier === p) {
        // The carrier dribbles upfield toward the far goal, drifting toward
        // the centre — and veers away from the nearest presser instead of
        // running straight into the tackle.
        const dir = TEAMS[teamKey].attackDir;
        let tx = p.x + dir * 160;
        let ty = p.y + (GOAL_Y - p.y) * 0.25;
        const foe = nearestPlayer(players, p.x, p.y, teamKey === 'ember' ? 'harbor' : 'ember');
        // Veer only when the presser is actually ahead, between carrier and
        // goal — a foe on the shoulder is outrun, not dodged sideways.
        if (foe && Math.hypot(foe.x - p.x, foe.y - p.y) < 70
          && (foe.x - p.x) * TEAMS[teamKey].attackDir > 0) {
          const away = p.y > foe.y ? 1 : -1;
          ty = p.y + away * 90;
          tx = p.x + dir * 90;
        }
        // In the attacking half the carrier commits to the run.
        const inAttackingHalf = teamKey === 'ember' ? p.x > 640 : p.x < 640;
        speed = inAttackingHalf ? BASE_SPEED * 1.12 : BASE_SPEED;
      } else {
        const s = supportSpot(p, ball); tx = s.x; ty = s.y;
      }
    } else if (foeHasBall) {
      const rank = pressers.indexOf(p);
      if (rank >= 0 && rank < pressCount) {
        tx = ball.x; ty = ball.y; speed = SPRINT_SPEED * 0.85;
      } else {
        const s = supportSpot(p, ball); tx = s.x; ty = s.y;
      }
    }
    const spot = clampToPitch(tx, ty);
    moveToward(p, spot.x, spot.y, speed, dt);
    spendStamina(p, dt);
  }
}

/**
 * Tackles: a defender close to the carrier, off cooldown, wins the ball back
 * about half the time and otherwise knocks it loose. Returns the player who
 * won it, or null.
 */
export function tryTackles(players, ball) {
  if (!ball.owner) return null;
  const carrier = ball.owner;
  for (const p of players) {
    if (p.team === carrier.team || p.tackleCd > 0) continue;
    if (Math.hypot(p.x - ball.x, p.y - ball.y) > TACKLE_RANGE) continue;
    p.tackleCd = TACKLE_COOLDOWN;
    if (Math.random() < 0.35) {
      ball.owner = p;
      ball.receiver = null;
      // The new carrier gets a moment: every nearby opponent's tackle
      // goes on cooldown too, so a steal in a crowd is not stolen straight
      // back before the carrier can pass or turn.
      for (const foe of players) {
        if (foe.team === carrier.team && Math.hypot(foe.x - ball.x, foe.y - ball.y) < 60) {
          foe.tackleCd = Math.max(foe.tackleCd, 0.8);
        }
      }
      return p;
    }
    // Failed tackle: the ball pops loose in a random direction, and the
    // carrier cannot snatch it straight back — the loose ball is a contest.
    // (Never along the carrier's facing: a tackle must not carry the attack.)
    ball.owner = null;
    ball.receiver = null;
    const popAngle = Math.random() * Math.PI * 2;
    ball.vx = Math.cos(popAngle) * 150;
    ball.vy = Math.sin(popAngle) * 150;
    ball.vz = 40;
    carrier.trapCd = 0.6;
    return null;
  }
  return null;
}

/**
 * Trapping: a slow ball near a player (not the passer, briefly) is taken
 * under control. The intended receiver traps first.
 */
export function tryTrap(players, ball) {
  if (ball.owner) return null;
  if (Math.hypot(ball.vx, ball.vy) > 360) return null;
  const order = ball.receiver ? [ball.receiver, ...players] : players;
  for (const p of order) {
    if (p.trapCd > 0) continue;
    if (Math.hypot(p.x - ball.x, p.y - ball.y) < 26) {
      ball.owner = p;
      ball.receiver = null;
      ball.vx = 0; ball.vy = 0; ball.vz = 0;
      return p;
    }
  }
  return null;
}

export function drawPlayers(ctx, players, controlledId, time) {
  // Shadows first, then bodies, so nobody stands on a teammate's shadow.
  for (const p of players) {
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 13, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of players) {
    const team = TEAMS[p.team];
    const controlled = p.id === controlledId;
    // Kit: shirt disc, trim ring, shorts stripe.
    ctx.fillStyle = team.shirt;
    ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = team.socks;
    ctx.beginPath(); ctx.arc(p.x, p.y + 9, 6, 0, Math.PI); ctx.fill();
    // Facing tick, so the dribble direction reads.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * 13, p.y + p.faceY * 13);
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y - 1);
    // The human's player: a pulsing ring and a stamina arc.
    if (controlled) {
      const pulse = 3 + Math.sin(time * 5) * 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 18 + pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = p.stamina < 20 ? '#ff4444' : '#7CFC00';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
      ctx.stroke();
    }
  }
}
