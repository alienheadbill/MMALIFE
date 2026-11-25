# MMALIFE

MMA sim with player-authored movesets, live momentum, and player-run federations.

**Status: V0.2, game plans and signature moves.** Pick two fighters from a fictional roster, set each one's game plan and 4 signature techniques, then watch the fight play out exchange by exchange: a live momentum meter, health and stamina, position in the cage, and play-by-play. Fights end by KO/TKO, submission, or scorecards.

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
| `src/engine/moves.js` | Signature-move techniques, game plans, momentum gates, and loadout validation. |
| `src/engine/rng.js` | Seeded RNG (mulberry32) and fight codes, which are the seed in base 36. |
| `src/engine/commentary.js` | Play-by-play text. Reads finished events and never feeds back into the engine. |
| `src/ui/playback.js` | Turns a finished result into a timed playback script. |
| `src/components/` | Matchup setup, loadout editor, live viewer, octagon, result card. |
| `src/ui/loadouts.js` | Player edits to loadouts, saved per browser until accounts exist. |
| `src/data/fighters.js` | Fictional starter roster. |
| `scripts/calibrate.mjs` | Runs thousands of fights and prints finish rate, KO:sub split, upset rate, etc. |

### Rule: the engine decides, the UI reveals

The whole fight is simulated the moment FIGHT is pressed. The viewer only animates toward a result that already exists. It never re-rolls or re-derives anything. The same rule will let fights resolve on a server later, so both players can trust the result.

### Game plans and signature moves

Players don't pick moves during a fight. They set them up beforehand, and the engine plays the fight out. That way fights can resolve server-side, with no one online, once federations exist.

- **Game plan:** three 0-100 sliders.
  - **Pace:** wins more exchanges, but burns stamina.
  - **Where:** stand and strike, or take it down.
  - **Risk:** throws more bombs and signature moves, but gets caught more.
- **4 signature moves:** a fighter's go-to techniques, picked from a list of real MMA techniques in five categories (strike, takedown, ground strike, top submission, guard submission). Each technique can only be picked once, and moves are always called by their real names. Power and speed (1-5 each) come from a shared 20-point budget.
- **Momentum gates:** a fighter can only attempt a signature move once their momentum reaches its gate, and bigger moves need more. Every attempt spends momentum, so a miss hands the fight back. Guard submissions are comeback moves with a much lower gate.

Roster round-robin calibration with default loadouts: about 58% of fights end in a finish, signature moves cause about a third of finishes, strike signatures land about half the time, and draws are under 1%.

### Fight model

A fight is made of rounds, and each round has 8 exchanges. An exchange is a strike exchange, a takedown attempt, a ground exchange (escape, ground and pound, or a submission attempt), or a submission attempt from the bottom. Damage, fatigue, and momentum carry over across the whole fight. Momentum is a -1..1 tug of war that gives whoever holds it a small edge, so it snowballs. That gives the future "Rage" or finisher system something to hook into.

The math started from cagelab's round-based sim (output by phase, POWER against CHIN for damage, fatigue driven by CARDIO), rebuilt at exchange granularity. Current calibration for evenly matched 3-rounders: about 40% finishes, KO:sub about 70:30, under 1% draws.

## Roadmap

1. ~~Baseline sim you watch, with live viewer and tests~~
2. ~~Game plans and 4 signature moves per fighter, unlocked and spent through momentum~~ (this)
3. Create-a-fighter: build your own fighter (attributes from a budget), not just edit roster loadouts.
4. Accounts and federations on Supabase: auth, rosters, booking, standings, with fights resolved server-side from a seed.
