# Valley Kickoff — Ember Foxes vs Harbor Gulls

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/memelljk/best-soccer-game-20261207-1600-repo/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/memelljk/best-soccer-game-20261207-1600-repo/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

A complete 5v5 arcade soccer game that runs offline in a desktop browser from
static files — no build step, no network request, no library. Two original
teams, the Ember Foxes (orange) and the Harbor Gulls (teal), play a 90-minute
match compressed into 90 seconds on a marked pitch with two goals, a live
scoreboard and clock, a reacting crowd, and a full-time result screen.

## How to play

- **Move:** WASD or arrow keys (hold **Shift** to sprint — sprinting drains stamina)
- **Pass:** **Space** or **X** — the ball goes to the best-placed teammate
- **Shoot:** **C** — a rising shot at the far goal
- **Mouse:** click to pass toward that spot (click near the far goal to shoot)
- **Restart:** **R** after full time

Passing builds the move: teammates make runs into space, opponents press the
ball carrier and hunt in pairs, the goalkeeper dives at shots, and every
player has stamina that shapes how fast they can run late in the match.
Score, and the crowd erupts and the teams reset for kickoff.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand the entry in (writes `game/`, `screenshots/` and `dossier.json` to the
output directory):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; loads the game modules
- `game/pitch.js` — pitch geometry and markings
- `game/players.js` — players, formations, AI, stamina
- `game/ball.js` — ball physics, loft and bounce
- `game/scoreboard.js` — scoreboard, clock and HUD
- `game/crowd.js` — the stands and goal celebrations
- `game/input.js` — keyboard and mouse
- `game/audio.js` — WebAudio synth whistles, kicks and cheers
- `game/main.js` — match state machine, passing, shooting, kickoff, full time
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes
  `dossier.json` with the vendored `vendor/makefun-game.ts` library
- `screenshots/` — real renders of the game in desktop Chrome
