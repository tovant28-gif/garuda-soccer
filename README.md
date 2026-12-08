# Garuda FC vs Komodo FC — 5-a-side Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/tovant28-gif/garuda-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/tovant28-gif/garuda-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original soccer game built for the make.fun bounty
**“Make the best soccer game”**
(https://make.fun/bounty/best-soccer-game-20261207-1600).

**Reward:** $100 total (1st $20, down to 50th $1) · **Ends:** Tue 8 Dec 2026,
16:00 UTC (23:00 WIB).

Original 2D top-down 5-a-side soccer game: Garuda FC (red) vs Komodo FC
(blue), vanilla canvas + JavaScript, no libraries, no assets, no network
requests. Every sound is synthesised with WebAudio. A 3-minute match, a
goal celebration, and a full-time screen with match stats and your best
Garuda goal tally for this browser.

What makes it play like soccer, not pinball: teammates make forward runs
and show for passes, passes lead the receiver into space, defenders cut
off the dribble instead of chasing heels, the keeper rushes out to cut
the angle when a carrier bears down, and a charged shot is a commitment —
once you start winding up, you finish it. The keeper wears yellow so he
reads at a glance; a hard shot leaves a trail, a kick puffs dust, a goal
rains confetti and shakes the frame.

## Controls

| Key / mouse | Action |
| --- | --- |
| WASD or arrow keys | Move the controlled player (yellow ring) |
| Space | Pass to the best teammate in the direction you face |
| X, or hold left mouse button | Shoot toward the opponent goal — hold to charge power |
| Shift | Sprint (drains the stamina bar under your player) |
| P or Esc | Pause |
| M | Mute |
| Enter, Space or click | Start from the title, play again after full time |

Control auto-switches to the teammate nearest the ball. A charged shot
lifts off the grass — watch the ball grow while its shadow stays behind.
Below 25 stamina a player is tired and slower until it recovers (faster
while standing still). The conceding team kicks off again after every
goal, and the clock only runs while the ball is live.

## How to run locally

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser. No build step,
no dependencies. Requires Node 22+ for the tooling (`main.ts`,
`serve.ts`); the game itself is plain static files.

To build the submission dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshot scenes

Four deterministic scenes, reached as `?shot=<name>&seed=1`:

| File | Scene |
| --- | --- |
| `1-start.jpg` | Title screen over the kickoff formation |
| `2-play.jpg` | Mid-match action about 60 seconds in, ball in play |
| `3-goal.jpg` | A goal moment: GOAL! banner, celebrating crowd, updated scoreboard |
| `4-end.jpg` | Full-time screen after the clock runs out |

## Files

| File | What it is |
| --- | --- |
| `game/index.html` | Page, canvas, one module script |
| `game/src/config.js` | Every tuning number, pitch geometry, colours, teams, formation |
| `game/src/random.js` | Seeded RNG for repeatable scenes |
| `game/src/world.js` | Rules and state only: players, ball, AI, stamina, goals, clock |
| `game/src/effects.js` | Kick dust, goal confetti, save sparkles, floating calls, screen shake |
| `game/src/input.js` | Keyboard plus mouse, mapped to logical pitch coordinates |
| `game/src/audio.js` | WebAudio synth sounds and mute |
| `game/src/render.js` | All canvas drawing: pitch, goals, crowd, players, ball, HUD, screens |
| `game/src/shots.js` | The four staged screenshot scenes with the autopilot |
| `game/src/main.js` | Boot, fixed-step loop, screen flow, shot mode |
| `main.ts` | Copies `game/` + `screenshots/` to the output dir, writes `dossier.json` |
| `serve.ts` | Tiny static server for local testing |
| `shots.json` | The four screenshot scenes and their query strings |
| `vendor/makefun-game.ts` | Vendored make.fun dossier library |

## License

MIT — see `LICENSE`.
