# MMALIFE

MMA sim with player-authored movesets, live momentum, and player-run federations.

**Status: V0, baseline fight sim.** Pick two fighters from a fictional roster and watch the fight play out exchange by exchange: a live momentum meter, health and stamina, position in the cage, and play-by-play. Fights end by KO/TKO, submission, or scorecards. Players can't choose moves yet. This is the tested baseline that move choice will be layered onto.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests (node:test, no framework)
npm run calibrate  # aggregate outcome report for tuning the engine
```

## How it's built

| Path | What it is |
| --- | --- |
| `src/engine/fight.js` | The fight engine. Pure and seeded: `simulateFight(a, b, { seed, rounds })` returns the same result every time for the same inputs. No React, no `Math.random`. |
| `src/engine/rng.js` | Seeded RNG (mulberry32) and fight codes, which are the seed in base 36. |
| `src/engine/commentary.js` | Play-by-play text. Reads finished events and never feeds back into the engine. |
| `src/ui/playback.js` | Turns a finished result into a timed playback script. |
| `src/components/` | Matchup setup, live viewer, octagon, result card. |
| `src/data/fighters.js` | Fictional starter roster. |
| `scripts/calibrate.mjs` | Runs thousands of fights and prints finish rate, KO:sub split, upset rate, etc. |

### Rule: the engine decides, the UI reveals

The whole fight is simulated the moment FIGHT is pressed. The viewer only animates toward a result that already exists. It never re-rolls or re-derives anything. The same rule will let fights resolve on a server later, so both players can trust the result.

### Fight model

A fight is made of rounds, and each round has 8 exchanges. An exchange is a strike exchange, a takedown attempt, a ground exchange (escape, ground and pound, or a submission attempt), or a submission attempt from the bottom. Damage, fatigue, and momentum carry over across the whole fight. Momentum is a -1..1 tug of war that gives whoever holds it a small edge, so it snowballs. That gives the future "Rage" or finisher system something to hook into.

The math started from cagelab's round-based sim (output by phase, POWER against CHIN for damage, fatigue driven by CARDIO), rebuilt at exchange granularity. Current calibration for evenly matched 3-rounders: about 40% finishes, KO:sub about 70:30, under 1% draws.

## Roadmap

1. ~~Baseline sim you watch, with live viewer and tests~~ (this)
2. Moveset and finisher data model. Each fighter builds a set of moves, and an exchange resolves the moves each side committed to.
3. Momentum the player can spend, such as unlocking a finisher once momentum is high enough.
4. Accounts and federations on Supabase: auth, rosters, booking, standings, with fights resolved server-side from a seed.
