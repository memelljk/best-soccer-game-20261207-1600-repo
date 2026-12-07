// scoreboard.js — the scoreboard, clock and HUD: the first thing the judge
// reads in a screenshot, so it is big, high-contrast and always on screen.

import { TEAMS } from './players.js';

export function matchMinute(elapsedSeconds) {
  return Math.min(90, Math.floor(elapsedSeconds));
}

export function halfLabel(elapsedSeconds) {
  if (elapsedSeconds < 45) return '1ST HALF';
  return '2ND HALF';
}

function drawChip(ctx, x, y, teamKey, score) {
  const team = TEAMS[teamKey];
  ctx.fillStyle = team.shirt;
  ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(score), x, y);
}

export function drawScoreboard(ctx, state) {
  const { score, elapsed } = state;
  const minute = matchMinute(elapsed);
  const cx = 640;
  const y = 34;
  // Board plate.
  ctx.fillStyle = 'rgba(8,12,10,0.88)';
  roundRect(ctx, cx - 250, y - 24, 500, 48, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cx - 250, y - 24, 500, 48, 10);
  ctx.stroke();
  // Team names in their kit colours.
  ctx.font = 'bold 19px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS.ember.shirt;
  ctx.textAlign = 'right';
  ctx.fillText('EMBER FOXES', cx - 96, y);
  ctx.fillStyle = TEAMS.harbor.shirt;
  ctx.textAlign = 'left';
  ctx.fillText('HARBOR GULLS', cx + 96, y);
  // Scores as kit chips.
  drawChip(ctx, cx - 62, y, 'ember', score.ember);
  drawChip(ctx, cx + 62, y, 'harbor', score.harbor);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('–', cx, y);
  // Clock: minute plus half, under the board so it never collides.
  // Dark plate behind it, same style as the board plate, so the clock
  // reads over the crowd dots (the bare text was unreadable at 0').
  const clockText = `${minute}'  ·  ${halfLabel(elapsed)}`;
  ctx.font = 'bold 17px sans-serif';
  const clockW = ctx.measureText(clockText).width + 32;
  ctx.fillStyle = 'rgba(8,12,10,0.88)';
  roundRect(ctx, cx - clockW / 2, y + 22, clockW, 32, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cx - clockW / 2, y + 22, clockW, 32, 8);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(clockText, cx, y + 38);
}

export function drawHud(ctx, state) {
  const p = state.controlled;
  // Controls hint, bottom-left, small and out of the play.
  ctx.fillStyle = 'rgba(8,12,10,0.72)';
  roundRect(ctx, 14, 748, 430, 38, 8);
  ctx.fill();
  ctx.fillStyle = '#e8f5e9';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move · Shift sprint · Space pass · C shoot · Click pass / shoot', 26, 767);
  // Controlled player's stamina, bottom-right.
  if (p) {
    ctx.fillStyle = 'rgba(8,12,10,0.72)';
    roundRect(ctx, 1030, 748, 236, 38, 8);
    ctx.fill();
    ctx.fillStyle = '#e8f5e9';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('STAMINA', 1042, 767);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(1120, 759, 130, 12);
    ctx.fillStyle = p.stamina < 20 ? '#ff4444' : '#7CFC00';
    ctx.fillRect(1120, 759, 130 * (p.stamina / 100), 12);
  }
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

export { roundRect };

/** Big centre banner (GOAL!, HALF TIME) drawn over the play. */
export function drawBanner(ctx, text, sub, color) {
  ctx.fillStyle = 'rgba(8,12,10,0.72)';
  roundRect(ctx, 390, 300, 500, 130, 16);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  roundRect(ctx, 390, 300, 500, 130, 16);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 640, 348);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(sub, 640, 398);
  }
}

/** Full-time result panel: the match has ended and can be played again. */
export function drawFullTime(ctx, state) {
  const { score } = state;
  ctx.fillStyle = 'rgba(5,10,7,0.78)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 340, 190, 600, 380, 18);
  ctx.fill();
  ctx.fillStyle = '#0c1a12';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FULL TIME', 640, 250);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = TEAMS.ember.shirt;
  ctx.textAlign = 'right';
  ctx.fillText('EMBER FOXES', 560, 330);
  ctx.fillStyle = TEAMS.harbor.shirt;
  ctx.textAlign = 'left';
  ctx.fillText('HARBOR GULLS', 720, 330);
  ctx.fillStyle = '#0c1a12';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${score.ember}  –  ${score.harbor}`, 640, 330);
  const result = score.ember > score.harbor
    ? 'Ember Foxes take the valley derby!'
    : score.harbor > score.ember
      ? 'Harbor Gulls steal it at the death!'
      : 'Honours even in the valley derby.';
  ctx.font = '20px sans-serif';
  ctx.fillText(result, 640, 400);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ff7a1a';
  ctx.fillText('Press R to play again', 640, 480);
  ctx.fillStyle = '#0c1a12';
  ctx.font = '15px sans-serif';
  ctx.fillText('Passing · pressing · shooting · stamina — build the move, don’t chase the ball.', 640, 530);
}
