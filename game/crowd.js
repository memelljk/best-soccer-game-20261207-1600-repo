// crowd.js — the valley stands: two banks of supporters who watch the match
// and erupt when a goal goes in. Seeded, so the same crowd shows every load.

const STAND_TOP = { y0: 8, y1: 100 };
const STAND_BOTTOM = { y0: 700, y1: 792 };
const SHIRT_COLORS = [
  '#ff7a1a', '#0fb5a6', '#f4d35e', '#ef476f', '#ffffff',
  '#118ab2', '#ffd166', '#e07a5f', '#81b29a', '#f2cc8f',
];

// Tiny deterministic PRNG (mulberry32) so the crowd never reshuffles.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCrowd() {
  const rand = mulberry32(20261207);
  const fans = [];
  for (const stand of [STAND_TOP, STAND_BOTTOM]) {
    for (let row = 0; row < 4; row++) {
      const y = stand.y0 + 14 + row * 22;
      for (let x = 60; x < 1220; x += 17) {
        fans.push({
          x: x + (rand() - 0.5) * 8,
          y,
          color: SHIRT_COLORS[Math.floor(rand() * SHIRT_COLORS.length)],
          phase: rand() * Math.PI * 2,
          jump: 0.6 + rand() * 0.8,
        });
      }
    }
  }
  return { fans, excitement: 0 };
}

export function drawCrowd(ctx, crowd, time) {
  // Stand backdrops.
  ctx.fillStyle = '#17301f';
  ctx.fillRect(0, STAND_TOP.y0 - 8, 1280, STAND_TOP.y1 - STAND_TOP.y0 + 8);
  ctx.fillRect(0, STAND_BOTTOM.y0, 1280, STAND_BOTTOM.y1 - STAND_BOTTOM.y0 + 8);
  // Advertising boards between stands and pitch.
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(0, 100, 1280, 12);
  ctx.fillRect(0, 688, 1280, 12);
  ctx.fillStyle = '#0c1a12';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VALLEY KICKOFF  ·  EMBER FOXES vs HARBOR GULLS  ·  NO COMMERCIAL CLUBS, JUST THE VALLEY DERBY', 640, 106);
  ctx.fillText('VALLEY KICKOFF  ·  PASS IT, DON’T CHASE IT', 640, 694);
  // Fans: a dot each, jumping when excitement is high.
  for (const fan of crowd.fans) {
    const bounce = crowd.excitement * Math.abs(Math.sin(time * 7 + fan.phase)) * 12 * fan.jump;
    const wave = crowd.excitement * Math.sin(time * 3 + fan.x * 0.02) * 2;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x + wave, fan.y - bounce, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }
}
