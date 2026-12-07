// main.js — Valley Kickoff: the match itself.
// Owns the state machine (kickoff → play → goal → half time → full time),
// passing and shooting, possession switches, and the render loop. The pitch,
// players, ball, scoreboard, crowd, input and audio each own one job in their
// own files; this file only conducts them.

import { GOAL_Y, PITCH, VIEW, drawPitch } from './pitch.js';
import {
  TEAMS,
  makeTeams,
  teamOf,
  goalkeeperOf,
  nearestPlayer,
  playerSpeed,
  updateTeamAI,
  tryTackles,
  tryTrap,
  drawPlayers,
} from './players.js';
import { makeBall, updateBall, kickBall, ballSpeed, drawBall, CROSSBAR_Z } from './ball.js';
import { drawScoreboard, drawHud, drawBanner, drawFullTime } from './scoreboard.js';
import { makeCrowd, drawCrowd } from './crowd.js';
import { createInput, moveVector, wasPressed, takeClick } from './input.js';
import { createAudio } from './audio.js';

const MATCH_SECONDS = 90; // a full 90 minutes, compressed into 90 seconds
const GOAL_PAUSE = 3.0;
const HALF_PAUSE = 2.5;
const IDLE_ASSIST_AFTER = 2.5; // seconds without input before the game helps

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

const game = {
  state: 'play', // play | goal | halftime | fulltime
  elapsed: 0,
  score: { ember: 0, harbor: 0 },
  players: makeTeams(),
  ball: makeBall(),
  crowd: makeCrowd(),
  controlled: null,
  goalTimer: 0,
  halfTimer: 0,
  halfShown: false,
  goalScorer: null,
  lastInputAt: 0,
  harborPassCd: 0,
  harborShotCd: 0,
  time: 0, // render clock, always runs (crowd, pulses)
  frozen: false, // demo screenshots: hold the frame still
  stats: { shots: { ember: 0, harbor: 0 }, saves: { ember: 0, harbor: 0 }, steals: { ember: 0, harbor: 0 }, possession: { ember: 0, harbor: 0, loose: 0 } },
};

function setStatus(text) {
  statusEl.textContent = text;
}

function kickoff(teamKey) {
  game.players = makeTeams();
  game.ball = makeBall();
  const kickers = teamOf(game.players, teamKey);
  const striker = kickers.find((p) => p.role === 'FW') ?? kickers[0];
  striker.x = 640 - TEAMS[teamKey].attackDir * 24;
  striker.y = GOAL_Y;
  striker.faceX = TEAMS[teamKey].attackDir;
  striker.faceY = 0;
  game.ball.owner = striker;
  game.ball.x = striker.x + striker.faceX * 16;
  game.ball.y = GOAL_Y;
  game.controlled = teamKey === 'ember' ? striker : nearestPlayer(game.players, 640, GOAL_Y, 'ember');
  game.state = 'play';
}

function resetMatch() {
  game.elapsed = 0;
  game.score = { ember: 0, harbor: 0 };
  game.halfShown = false;
  game.crowd.excitement = 0;
  kickoff('ember');
  setStatus('Kickoff. Ember Foxes versus Harbor Gulls.');
}

function bestPassTarget(passer, aimX, aimY) {
  const mates = teamOf(game.players, passer.team).filter((p) => p !== passer);
  const foes = teamOf(game.players, passer.team === 'ember' ? 'harbor' : 'ember');
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Alignment with the aim: passes go where the player points.
    const align = (dx * aimX + dy * aimY) / dist;
    // Forward progress up the pitch matters more than sideways safety.
    const forward = (mate.x - passer.x) * TEAMS[passer.team].attackDir;
    // Openness: a marked mate is a bad pass.
    let nearestFoe = Infinity;
    for (const foe of foes) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    const openness = Math.min(nearestFoe, 220) / 220;
    const score = align * 2.2 + forward / 200 + openness * 1.4 - dist / 1500;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function doPass(passer, aimX, aimY) {
  const target = bestPassTarget(passer, aimX, aimY);
  if (!target) return;
  const dist = Math.hypot(target.x - game.ball.x, target.y - game.ball.y);
  // Lead the receiver — and play the ball into the space ahead of them, not
  // onto their feet: a pass to a standing man is a tackle waiting to happen.
  const lead = Math.min(0.35, dist / 600);
  const dir = TEAMS[passer.team].attackDir;
  const tx = target.x + target.vx * lead + dir * 100;
  const ty = target.y + target.vy * lead;
  game.ball.receiver = target;
  passer.trapCd = 0.4;
  kickBall(game.ball, tx, ty, Math.min(520, 340 + dist * 0.4), 0);
  audio.pass();
}

function doShoot(shooter, wild = false) {
  const team = TEAMS[shooter.team];
  const dist = Math.abs(team.targetX - shooter.x);
  // Aim across the mouth: sometimes near post, sometimes far, sometimes
  // central — a keeper who tracks the ball can reach most of them, and a
  // shot hit straight at him is his. An AI shot sometimes flies wide.
  const keeper = goalkeeperOf(game.players, shooter.team === 'ember' ? 'harbor' : 'ember');
  const farSide = keeper && keeper.y > GOAL_Y ? -1 : 1;
  const wide = wild && Math.random() < 0.3;
  const ty = wide
    ? GOAL_Y + farSide * (58 + Math.random() * 26)
    : GOAL_Y + (Math.random() * 2 - 1) * 44;
  game.ball.receiver = null;
  shooter.trapCd = 0.4;
  game.stats.shots[shooter.team]++;
  kickBall(game.ball, team.targetX, ty, 780, 130 + dist * 0.12);
  audio.kick();
}

function humanPassOrShoot() {
  const carrier = game.ball.owner;
  if (!carrier || carrier.team !== 'ember') return;
  const mv = moveVector(input);
  const aimX = mv ? mv.x : carrier.faceX;
  const aimY = mv ? mv.y : carrier.faceY;
  doPass(carrier, aimX, aimY);
}

function humanShoot() {
  const carrier = game.ball.owner;
  if (!carrier || carrier.team !== 'ember') return;
  doShoot(carrier);
}

function humanClick(click) {
  const carrier = game.ball.owner;
  if (!carrier || carrier.team !== 'ember') return;
  const team = TEAMS.ember;
  const nearFarGoal = Math.abs(click.x - team.targetX) < 220
    && Math.abs(click.y - GOAL_Y) < 170;
  if (nearFarGoal) {
    doShoot(carrier);
    return;
  }
  const dx = click.x - carrier.x;
  const dy = click.y - carrier.y;
  const d = Math.hypot(dx, dy) || 1;
  doPass(carrier, dx / d, dy / d);
}

/** The Gulls think for themselves: pass under pressure, shoot in range. */
function harborBrain(dt) {
  game.harborPassCd -= dt;
  game.harborShotCd -= dt;
  const carrier = game.ball.owner;
  if (!carrier || carrier.team !== 'harbor') return;
  const distToGoal = Math.abs(TEAMS.harbor.targetX - carrier.x);
  if (distToGoal < 500 && game.harborShotCd <= 0) {
    game.harborShotCd = 2.0;
    doShoot(carrier, true);
    return;
  }
  const presser = nearestPlayer(game.players, carrier.x, carrier.y, 'ember');
  if (presser && Math.hypot(presser.x - carrier.x, presser.y - carrier.y) < 70 && game.harborPassCd <= 0) {
    game.harborPassCd = 0.9;
    doPass(carrier, TEAMS.harbor.attackDir, (Math.random() - 0.5) * 1.4);
    return;
  }
  // Build the move like a human does: pass on a rhythm, forward to a runner,
  // instead of dribbling into the press until someone takes it.
  if (game.harborPassCd <= 0) {
    game.harborPassCd = 1.2;
    doPass(carrier, TEAMS.harbor.attackDir, (Math.random() - 0.5) * 1.2);
  }
}

function onGoal(scoringTeam) {
  game.score[scoringTeam]++;
  game.goalScorer = scoringTeam;
  game.state = 'goal';
  game.goalTimer = GOAL_PAUSE;
  game.crowd.excitement = 1;
  game.ball.owner = null;
  audio.cheer();
  audio.whistle(1);
  setStatus(`Goal! ${TEAMS[scoringTeam].name} score. ${game.score.ember}–${game.score.harbor}.`);
}

function update(dt) {
  game.time += dt;
  // Crowd excitement fades unless a goal just happened.
  if (game.state !== 'goal') {
    game.crowd.excitement = Math.max(0, game.crowd.excitement - dt * 0.25);
  }

  if (game.state === 'goal') {
    game.goalTimer -= dt;
    if (game.goalTimer <= 0) kickoff(game.goalScorer === 'ember' ? 'harbor' : 'ember');
    return;
  }
  if (game.state === 'halftime') {
    game.halfTimer -= dt;
    if (game.halfTimer <= 0) game.state = 'play';
    return;
  }
  if (game.state === 'fulltime') {
    if (wasPressed(input, 'restart')) resetMatch();
    return;
  }

  // --- play ---
  game.elapsed += dt;
  if (!game.halfShown && game.elapsed >= 45) {
    game.halfShown = true;
    game.state = 'halftime';
    game.halfTimer = HALF_PAUSE;
    audio.whistle(1);
    setStatus('Half time.');
    return;
  }
  if (game.elapsed >= MATCH_SECONDS) {
    game.elapsed = MATCH_SECONDS;
    game.state = 'fulltime';
    audio.whistle(2);
    setStatus(`Full time. Ember Foxes ${game.score.ember}, Harbor Gulls ${game.score.harbor}.`);
    return;
  }

  // Who is the human controlling? The carrier, or the nearest Fox to the ball.
  const carrier = game.ball.owner;
  if (carrier && carrier.team === 'ember') game.controlled = carrier;
  else game.controlled = nearestPlayer(game.players, game.ball.x, game.ball.y, 'ember');

  // Human movement (with idle assist: drift to the ball when hands are off).
  const me = game.controlled;
  if (me) {
    let mv = moveVector(input);
    if (mv) game.lastInputAt = game.time;
    else if (game.time - game.lastInputAt > IDLE_ASSIST_AFTER) {
      // Hands off: chase the ball — or, with the ball at their feet, carry
      // it upfield, so the match stays alive as an attract mode.
      if (game.ball.owner === me) {
        mv = { x: TEAMS.ember.attackDir * 0.6, y: (GOAL_Y - me.y > 0 ? 0.25 : -0.25) };
      } else {
        const dx = game.ball.x - me.x;
        const dy = game.ball.y - me.y;
        const d = Math.hypot(dx, dy);
        mv = d > 30 ? { x: (dx / d) * 0.6, y: (dy / d) * 0.6 } : null;
      }
    }
    if (mv) {
      const speed = playerSpeed(me, input.keys.has('sprint'));
      me.x += mv.x * speed * dt;
      me.y += mv.y * speed * dt;
      const spot = { x: me.x, y: me.y };
      const clamped = { x: Math.min(Math.max(spot.x, PITCH.left), PITCH.right), y: Math.min(Math.max(spot.y, PITCH.top), PITCH.bottom) };
      me.x = clamped.x;
      me.y = clamped.y;
      me.faceX = mv.x;
      me.faceY = mv.y;
      me.vx = mv.x * speed;
      me.vy = mv.y * speed;
    } else {
      me.vx = 0;
      me.vy = 0;
    }
    if (game.ball.owner === me) {
      game.ball.x = me.x + me.faceX * 16;
      game.ball.y = me.y + me.faceY * 16;
      game.ball.z = 0;
    }
  }

  // Actions.
  if (wasPressed(input, 'pass')) { game.lastInputAt = game.time; audio.unlock(); humanPassOrShoot(); }
  if (wasPressed(input, 'shoot')) { game.lastInputAt = game.time; audio.unlock(); humanShoot(); }
  const click = takeClick(input);
  if (click) { game.lastInputAt = game.time; audio.unlock(); humanClick(click); }

  // AI for both teams (the human's player is skipped inside updateTeamAI).
  updateTeamAI(game.players, 'ember', game.ball, game.ball.owner?.team ?? null, dt, game.controlled?.id);
  updateTeamAI(game.players, 'harbor', game.ball, game.ball.owner?.team ?? null, dt, null);
  harborBrain(dt);

  // Ball: dribble follows the carrier; loose ball integrates and may score.
  const ballCarrier = game.ball.owner;
  if (ballCarrier) {
    game.ball.x = ballCarrier.x + ballCarrier.faceX * 16;
    game.ball.y = ballCarrier.y + ballCarrier.faceY * 16;
    game.ball.z = 0;
  }
  const scored = updateBall(game.ball, dt);
  if (scored) {
    // The keeper's save: a shot at the keeper's reach, under the bar, is parried.
    const defending = scored === 'ember' ? 'harbor' : 'ember';
    const keeper = goalkeeperOf(game.players, defending);
    const ball = game.ball;
    game.stats.saveTried = (game.stats.saveTried ?? 0) + 1;
    const near = keeper && Math.abs(keeper.y - ball.y) < 56 && ball.z < CROSSBAR_Z;
    if (near) game.stats.saveNear = (game.stats.saveNear ?? 0) + 1;
    const inReach = near && Math.random() < 0.7;
    if (inReach) {
      game.stats.saves[defending]++;
      ball.vx = -ball.vx * 0.35;
      ball.vy = (Math.random() - 0.5) * 420;
      ball.vz = 90;
      ball.x = ball.x < 640 ? PITCH.left + 4 : PITCH.right - 4;
      audio.kick();
    } else {
      onGoal(scored);
      return;
    }
  }
  tryTrap(game.players, game.ball);
  const thief = tryTackles(game.players, game.ball);
  if (thief) game.stats.steals[thief.team]++;
  // Possession clock for the balance readout.
  if (game.ball.owner) game.stats.possession[game.ball.owner.team] += dt;
  else game.stats.possession.loose += dt;
}

function render() {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  drawCrowd(ctx, game.crowd, game.time);
  drawPitch(ctx);
  drawPlayers(ctx, game.players, game.controlled?.id, game.time);
  drawBall(ctx, game.ball);
  drawScoreboard(ctx, { score: game.score, elapsed: game.elapsed });
  drawHud(ctx, { controlled: game.controlled });
  if (game.state === 'goal' && game.goalScorer) {
    const team = TEAMS[game.goalScorer];
    drawBanner(ctx, 'GOAL!', `${team.name} — ${game.score.ember} : ${game.score.harbor}`, team.shirt);
  }
  if (game.state === 'halftime') {
    drawBanner(ctx, 'HALF TIME', `Ember ${game.score.ember} – ${game.score.harbor} Harbor`, '#ffffff');
  }
  if (game.state === 'fulltime') {
    drawFullTime(ctx, game);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  if (!game.frozen) update(dt);
  else game.time += dt; // crowd and pulses keep moving for the camera
  render();
  requestAnimationFrame(frame);
}

// Demo presets for screenshots: ?demo=pass | goal | end. The frame is frozen
// so the shot is deterministic; without a preset the match plays live.
function applyDemo() {
  const demo = new URLSearchParams(location.search).get('demo');
  if (!demo) return;
  game.frozen = true;
  if (demo === 'pass') {
    game.elapsed = 34;
    game.score = { ember: 0, harbor: 0 };
    const fw = game.players.find((p) => p.id === 'ember-9');
    const mate = game.players.find((p) => p.id === 'ember-11');
    fw.x = 700; fw.y = 380; fw.faceX = 1; fw.faceY = 0;
    mate.x = 940; mate.y = 300;
    game.ball.owner = null;
    game.ball.receiver = mate;
    game.ball.x = 820; game.ball.y = 340; game.ball.z = 6;
    game.ball.vx = 520; game.ball.vy = -120; game.ball.vz = 0;
    game.controlled = mate;
  } else if (demo === 'goal') {
    game.elapsed = 67;
    game.score = { ember: 2, harbor: 1 };
    game.state = 'goal';
    game.goalScorer = 'ember';
    game.goalTimer = 2.2;
    game.crowd.excitement = 1;
    game.ball.owner = null;
    game.ball.x = 1246; game.ball.y = 398; game.ball.z = 0;
    game.ball.vx = 0; game.ball.vy = 0; game.ball.vz = 0;
  } else if (demo === 'end') {
    game.elapsed = 90;
    game.score = { ember: 3, harbor: 2 };
    game.state = 'fulltime';
  }
}

resetMatch();
applyDemo();
// Debug hook for play-testing (CDP / harness): read-only view of match state.
window.__valleyKickoff = game;
requestAnimationFrame(frame);
